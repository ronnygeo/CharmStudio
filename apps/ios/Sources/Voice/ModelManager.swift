import Foundation
import Network

/// The voice model: where it lives, whether it is there, and the one-time download (after the parent agrees).
@MainActor
final class ModelManager: ObservableObject {
    enum State: Equatable {
        case missing
        case downloading(done: Int64, total: Int64)
        case unpacking
        case ready
        case failed(String)
    }

    /// kokoro-int8-en-v0_19: 103 MB instead of 320 MB for the full-precision file.
    struct Spec {
        var url: URL
        var sha256: String
        var bytes: Int64
        var folder: String
        static let int8 = Spec(
            url: URL(string: "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-en-v0_19.tar.bz2")!,
            sha256: "c9f0dd393615805b0bab050c340834d5e684e732aec91c0e860cd30e982c08bd",
            bytes: 103_248_205, folder: "kokoro-int8-en-v0_19")
    }

    @Published private(set) var state: State = .missing
    @Published private(set) var onWiFi = true
    let spec: Spec
    let root: URL
    private let monitor = NWPathMonitor()
    private var job: Task<Void, Never>?
    private var engine: VoiceEngine?

    init(spec: Spec = .int8, root: URL? = nil) {
        self.spec = spec
        self.root = root ?? URL.applicationSupportDirectory.appendingPathComponent("Voice", isDirectory: true)
        if FileManager.default.fileExists(atPath: modelDir.appendingPathComponent(".ok").path) { state = .ready }
        monitor.pathUpdateHandler = { [weak self] p in
            let wifi = p.status == .satisfied && !p.isExpensive && !p.usesInterfaceType(.cellular)
            Task { @MainActor in self?.onWiFi = wifi }
        }
        monitor.start(queue: .main)
    }

    deinit { monitor.cancel() }

    var modelDir: URL { root.appendingPathComponent(spec.folder, isDirectory: true) }
    var archive: URL { root.appendingPathComponent(spec.folder + ".tar.bz2") }
    var isReady: Bool { state == .ready }

    func voice() -> VoiceEngine? {
        guard isReady else { return nil }
        if engine == nil { engine = VoiceEngine(modelDir: modelDir) }
        return engine
    }

    /// Call only after the parent said yes. Safe to call again to resume.
    func download() {
        guard job == nil, state != .ready else { return }
        guard onWiFi else { state = .failed(DownloadError.cellular.localizedDescription); return }
        let free = (try? root.deletingLastPathComponent()
            .resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage) ?? Int64.max
        if free < spec.bytes * 3 { state = .failed(DownloadError.noSpace.localizedDescription); return }
        state = .downloading(done: 0, total: spec.bytes)
        let spec = spec, archive = archive, modelDir = modelDir
        job = Task {
            do {
                try await ModelDownloader().download(from: spec.url, to: archive, sha256: spec.sha256, expectedBytes: spec.bytes) { d, t in
                    Task { @MainActor in if case .downloading = self.state { self.state = .downloading(done: d, total: t) } }
                }
                self.state = .unpacking
                try await Task.detached(priority: .utility) {
                    try? FileManager.default.removeItem(at: modelDir)
                    try TarBz2.extract(archive, to: modelDir, strip: 1)
                    FileManager.default.createFile(atPath: modelDir.appendingPathComponent(".ok").path, contents: Data())
                }.value
                try? FileManager.default.removeItem(at: archive)
                self.state = .ready
            } catch let e as DownloadError where e == .cancelled {
                self.state = .missing
            } catch {
                self.state = .failed(error.localizedDescription)
            }
            self.job = nil
        }
    }

    func cancel() { job?.cancel() }

    func remove() {
        cancel()
        try? FileManager.default.removeItem(at: modelDir)
        engine = nil; state = .missing
    }
}
