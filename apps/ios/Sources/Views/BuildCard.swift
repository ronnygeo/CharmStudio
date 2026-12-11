import SwiftUI

struct BuildCard: View {
    let story: StoryMeta
    let canBuild: Bool
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var store: StoryStore
    @EnvironmentObject var models: ModelManager
    @EnvironmentObject var builder: BuildRunner
    @State private var useVoice = true
    @State private var asking = false

    private var mine: Bool { builder.storyID == story.id }

    var body: some View {
        Card(title: "Build on this phone", icon: "hammer") {
            switch mine ? builder.state : .idle {
            case .running(let phase, let done, let total):
                running(phase, done, total)
            case .failed(let msg):
                Label(msg, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Theme.bad)
                controls
            case .finished(let files, let bytes, let silent):
                Label("\(files) files, \(formatBytes(bytes))", systemImage: "checkmark.circle.fill").foregroundStyle(Theme.good)
                    .font(.system(.title3, design: .rounded).weight(.semibold))
                if silent > 0 { Label("\(silent) line\(silent == 1 ? " has" : "s have") no narration", systemImage: "speaker.slash").foregroundStyle(Theme.gold) }
                sendButton
                controls
            case .idle:
                if store.hasBuild(story), let p = store.pack(story) {
                    Label("\(p.files.count) files ready", systemImage: "checkmark.circle.fill").foregroundStyle(Theme.good)
                    sendButton
                }
                controls
            }
        }
        .confirmationDialog("Download George's voice?", isPresented: $asking, titleVisibility: .visible) {
            Button("Download \(formatBytes(Int(models.spec.bytes))) on Wi-Fi") { models.download() }
            Button("Build without a voice") { useVoice = false }
            Button("Not now", role: .cancel) {}
        } message: {
            Text("The voice runs on this phone and is downloaded once. Nothing you write is sent anywhere.")
        }
    }

    @ViewBuilder private var controls: some View {
        Toggle(isOn: $useVoice) {
            VStack(alignment: .leading, spacing: 2) { Text("Narrate with George").font(.system(.body, design: .rounded).weight(.semibold)); Text(voiceNote).font(.caption).foregroundStyle(.secondary) }
        }.tint(Theme.accent)
        voiceState
        Button { start() } label: { Label(store.hasBuild(story) ? "Build again" : "Build", systemImage: "hammer.fill") }
            .buttonStyle(BigButton())
            .disabled(!canBuild || builder.isRunning || (useVoice && !models.isReady))
    }

    private var voiceNote: String {
        useVoice ? "About 5 to 10 minutes for a long story. Keep the phone awake." : "Pictures and words only; the charm will be silent."
    }

    @ViewBuilder private var voiceState: some View {
        if useVoice {
            switch models.state {
            case .ready: Chip(text: "Voice ready", icon: "waveform", tint: Theme.good)
            case .missing:
                Button { asking = true } label: { Label("Get the voice (\(formatBytes(Int(models.spec.bytes))))", systemImage: "arrow.down.circle") }
                    .buttonStyle(BigButton(prominent: false))
                if !models.onWiFi { Text("Connect to Wi-Fi first: the voice downloads on Wi-Fi only.").font(.footnote).foregroundStyle(Theme.gold) }
            case .downloading(let d, let t):
                VStack(alignment: .leading, spacing: 6) {
                    ProgressBar(value: t > 0 ? Double(d) / Double(t) : 0)
                    HStack { Text("\(formatBytes(Int(d))) of \(formatBytes(Int(t)))").font(.footnote).foregroundStyle(.secondary); Spacer(); Button("Pause") { models.cancel() }.font(.footnote) }
                }
            case .unpacking: HStack { ProgressView(); Text("Unpacking the voice…").foregroundStyle(.secondary) }
            case .failed(let m):
                Text(m).font(.footnote).foregroundStyle(Theme.bad)
                Button { asking = true } label: { Label("Try again", systemImage: "arrow.clockwise") }.buttonStyle(BigButton(prominent: false))
            }
        }
    }

    private func running(_ phase: String, _ done: Int, _ total: Int) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(label(phase)).font(.system(.title3, design: .rounded).weight(.semibold))
            ProgressBar(value: total > 0 ? Double(done) / Double(total) : 0)
            Text(total > 0 ? "\(done) of \(total)" : "Starting…").font(.footnote).foregroundStyle(.secondary)
            Text("You can lock the screen; you'll get a notice when it is done.").font(.footnote).foregroundStyle(.secondary)
            Button(role: .cancel) { builder.cancel() } label: { Text("Cancel") }.buttonStyle(BigButton(tint: Theme.bad, prominent: false))
        }
    }

    private func label(_ p: String) -> String {
        switch p { case "render": return "Drawing the pictures"; case "voice": return "George is reading"; case "pack": return "Packing the files"; default: return "Checking" }
    }

    private var sendButton: some View {
        Button { model.selected = story.id; model.tab = .charm } label: { Label("Send to the charm", systemImage: "paperplane.fill") }.buttonStyle(BigButton(tint: Theme.good))
    }

    private func start() {
        Task { await builder.build(story, voice: useVoice) }
    }
}
