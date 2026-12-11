import Foundation
import UIKit
import UserNotifications

/// Runs one build: core in the WebView, voice from sherpa-onnx, files into the story's build folder.
@MainActor
final class BuildRunner: ObservableObject {
    enum State: Equatable {
        case idle
        case running(phase: String, done: Int, total: Int)
        case finished(files: Int, bytes: Int, silent: Int)
        case failed(String)
    }

    @Published private(set) var state: State = .idle
    @Published private(set) var storyID: String?
    let core: CoreHost
    private let store: StoryStore
    private let models: ModelManager
    private var staging: URL?
    private var pendingVoices = 0
    private var bgTask = UIBackgroundTaskIdentifier.invalid
    private var voiceQueue: Task<Void, Never> = Task {}
    private var written = 0, writtenBytes = 0
    private var continuation: CheckedContinuation<Void, Never>?
    private var failed: String?
    private var failedLines = 0

    init(core: CoreHost, store: StoryStore, models: ModelManager) {
        self.core = core; self.store = store; self.models = models
        core.onMessage = { [weak self] m in self?.handle(m) }
    }

    var isRunning: Bool { if case .running = state { return true } else { return false } }

    /// Builds `story`. With `voice` the model must be ready; the caller asked the parent first.
    func build(_ story: StoryMeta, voice: Bool) async {
        guard !isRunning else { return }
        storyID = story.id; failed = nil; failedLines = 0; written = 0; writtenBytes = 0; pendingVoices = 0
        state = .running(phase: "validate", done: 0, total: 0)
        beginBackground()
        let tmp = store.dir(story).appendingPathComponent("build-new", isDirectory: true)
        try? FileManager.default.removeItem(at: tmp)
        try? FileManager.default.createDirectory(at: tmp, withIntermediateDirectories: true)
        staging = tmp
        #if DEBUG
        print("BuildRunner: [build] story=\(story.id) voice=\(voice)")
        #endif
        // GOT: never await this; an unanswered permission prompt stalled the build.
        Task { await requestNotificationsOnce() }
        do {
            try await core.load()
            try await core.build(store.text(story), voice: voice && models.isReady)
            if failed == nil { await finishWait() }   // the real core resolves when done; the stub returns at once
        } catch { if failed == nil { failed = error.localizedDescription } }   // the core also posts its own error message
        if let f = failed {
            state = .failed(f)
            try? FileManager.default.removeItem(at: tmp)
            notify(title: "Build stopped", body: f)
        }
        endBackground()
    }

    func cancel() {
        guard isRunning else { return }
        failed = "Cancelled."
        Task { await core.cancel() }
        continuation?.resume(); continuation = nil
    }

    private func finishWait() async {
        if case .running = state, failed == nil {
            await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in continuation = c }
        }
    }

    private func handle(_ m: CoreMessage) {
        guard let story = store.stories.first(where: { $0.id == storyID }) else { return }
        switch m {
        case .progress(let phase, let d, let t):
            if isRunning { state = .running(phase: phase, done: d, total: t) }
        case .file(let path, let data):
            guard let dir = staging, let u = Self.destination(for: path, in: dir) else {
                failed = "The core sent an unsafe path: \(path)"; resumeWait(); return
            }
            do {
                try FileManager.default.createDirectory(at: u.deletingLastPathComponent(), withIntermediateDirectories: true)
                try data.write(to: u)
                written += 1; writtenBytes += data.count
            } catch { failed = error.localizedDescription; resumeWait() }
        case .voice(let id, let text, let voice, let speed):
            pendingVoices += 1
            let previous = voiceQueue
            voiceQueue = Task { [weak self] in
                await previous.value
                await self?.say(id: id, text: text, voice: voice, speed: speed)
            }
        case .done(let pack, let silent):
            Task { await self.complete(story, pack, silent: silent.count) }
        case .error(let msg):
            failed = msg; resumeWait()
        }
    }

    private func say(id: String, text: String, voice: String, speed: Float) async {
        defer { pendingVoices -= 1 }
        guard failed == nil else { return }
        do {
            guard let engine = models.voice() else { throw VoiceError.notInstalled }
            let line = try await engine.speak(text, voice: voice, speed: speed)
            try await core.voiceResult(id: id, sampleRate: line.sampleRate, pcm16: line.pcm16)
        } catch {
            // Degrade, never stop: this line stays silent and the build goes on.
            failedLines += 1
            try? await core.voiceFailed(id: id, reason: error.localizedDescription)
        }
    }

    private func complete(_ story: StoryMeta, _ pack: PackInfo, silent: Int) async {
        await voiceQueue.value
        guard let tmp = staging, failed == nil else { resumeWait(); return }
        let fm = FileManager.default
        let final = store.buildDir(story)
        if pack.full { try? fm.removeItem(at: final) }
        try? fm.createDirectory(at: final, withIntermediateDirectories: true)
        let items = (fm.enumerator(at: tmp, includingPropertiesForKeys: [.isRegularFileKey])?.allObjects as? [URL]) ?? []
        for u in items where (try? u.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true {
            let rel = String(u.path.dropFirst(tmp.path.count))
            let to = final.appendingPathComponent(rel)
            try? fm.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
            try? fm.removeItem(at: to)
            do { try fm.moveItem(at: u, to: to) } catch { failed = error.localizedDescription }
        }
        try? fm.removeItem(at: tmp)
        store.savePack(story, pack)
        store.update(story.id) { $0.lastBuilt = Date() }
        if failed == nil {
            state = .finished(files: written, bytes: writtenBytes, silent: max(silent, failedLines))
            notify(title: "\(story.title) is ready", body: "Open Charm Studio to send it to the charm.")
        }
        resumeWait()
    }

    private func resumeWait() { continuation?.resume(); continuation = nil }

    /// Core paths look like "/c/c01/scene.spv". Anything that climbs out of the folder is refused.
    static func destination(for path: String, in dir: URL) -> URL? {
        guard path.hasPrefix("/") else { return nil }
        let parts = path.split(separator: "/").map(String.init)
        guard !parts.isEmpty, !parts.contains(".."), !parts.contains(".") else { return nil }
        return parts.reduce(dir) { $0.appendingPathComponent($1) }
    }

    // MARK: staying alive and telling the parent

    private func beginBackground() {
        UIApplication.shared.isIdleTimerDisabled = true   // no auto-lock while a build runs in front
        bgTask = UIApplication.shared.beginBackgroundTask(withName: "charm-build") { [weak self] in self?.endBackground() }
    }

    private func endBackground() {
        UIApplication.shared.isIdleTimerDisabled = false
        if bgTask != .invalid { UIApplication.shared.endBackgroundTask(bgTask); bgTask = .invalid }
    }

    private func requestNotificationsOnce() async {
        _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound])
    }

    private func notify(title: String, body: String) {
        let c = UNMutableNotificationContent(); c.title = title; c.body = body; c.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: UUID().uuidString, content: c, trigger: nil))
    }
}
