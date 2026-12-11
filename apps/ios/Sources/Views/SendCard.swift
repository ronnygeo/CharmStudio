import SwiftUI

struct SendCard: View {
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var store: StoryStore
    @EnvironmentObject var sender: SendRunner
    @EnvironmentObject var transfer: Transfer
    @EnvironmentObject var ble: CharmBLE

    var body: some View {
        Card(title: "Send a story", icon: "paperplane") {
            if let s = model.selectedStory, store.hasBuild(s) {
                Menu {
                    ForEach(store.stories.filter { store.hasBuild($0) }) { m in Button(m.title) { model.selected = m.id } }
                } label: {
                    HStack { Text(s.title).font(.system(.title3, design: .rounded).bold()); Image(systemName: "chevron.up.chevron.down").font(.footnote) }
                }
                if let p = store.pack(s) {
                    Text("\(p.files.count) files · \(p.full ? "full pack: files not in it are removed from the charm" : "partial pack: nothing is removed")")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                body(for: s)
            } else {
                Label("Build a story first.", systemImage: "hammer").foregroundStyle(.secondary)
                Button { model.tab = .stories } label: { Text("Go to Stories") }.buttonStyle(BigButton(prominent: false))
            }
        }
    }

    @ViewBuilder private func body(for s: StoryMeta) -> some View {
        switch transfer.phase {
        case .preparing(let what):
            HStack { ProgressView(); Text(what).foregroundStyle(.secondary) }
        case .manualJoin(let info):
            ManualJoin(info: info)
        case .idle:
            sending(s)
        }
        if let e = transfer.error { Label(e, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Theme.bad) }
    }

    @ViewBuilder private func sending(_ s: StoryMeta) -> some View {
        switch sender.state {
        case .idle, .failed:
            if case .failed(let m) = sender.state { Label(m, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Theme.bad) }
            Button { start(s) } label: { Label(sender.state == .idle ? "Send to the charm" : "Try again", systemImage: "paperplane.fill") }
                .buttonStyle(BigButton()).disabled(!model.advanced && !ble.isConnected)
            if !model.advanced && !ble.isConnected { Text("Find your charm first.").font(.footnote).foregroundStyle(.secondary) }
        case .checking:
            HStack { ProgressView(); Text("Asking the charm what it already has…").foregroundStyle(.secondary) }
            cancel
        case .sending(let d, let t, let path):
            VStack(alignment: .leading, spacing: 8) {
                ProgressBar(value: Double(d) / Double(max(1, t)))
                Text("\(d) of \(t) · \(path)").font(.footnote).foregroundStyle(.secondary).lineLimit(1)
            }
            cancel
        case .sent(let n, let same, let removed):
            Label(n == 0 ? "Nothing new to send: the charm is up to date." : "Sent \(n) file\(n == 1 ? "" : "s").", systemImage: "checkmark.circle.fill")
                .font(.system(.title3, design: .rounded).weight(.semibold)).foregroundStyle(Theme.good)
            Text("\(same) already there · \(removed) removed · clock set").font(.footnote).foregroundStyle(.secondary)
            Button { sender.reset() } label: { Text("Done") }.buttonStyle(BigButton(prominent: false))
        }
    }

    private var cancel: some View {
        Button(role: .cancel) { sender.cancel() } label: { Text("Cancel") }.buttonStyle(BigButton(tint: Theme.bad, prominent: false))
    }

    private func start(_ s: StoryMeta) {
        let full = store.pack(s)?.full ?? true
        let dir = store.buildDir(s), id = s.id
        transfer.withCharm(advanced: model.advancedClient, ble: ble) { client in
            await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
                sender.send(buildDir: dir, full: full, client: client, onSent: { store.update(id) { $0.lastSent = Date() } }, onFinish: { c.resume() })
            }
        }
    }
}

/// Joining the charm's network by itself failed or is not allowed: the parent joins in Settings.
struct ManualJoin: View {
    let info: LinkInfo
    @EnvironmentObject var transfer: Transfer
    @State private var copied = false
    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Join the charm's Wi-Fi").font(.system(.title3, design: .rounded).bold())
            Text("Open Settings > Wi-Fi, choose this network and paste the password. Then come back.").font(.footnote).foregroundStyle(.secondary)
            Text(info.ssid).font(.system(.title2, design: .monospaced).bold())
            Button { UIPasteboard.general.setItems([[UIPasteboard.typeAutomatic: info.pass]], options: [.expirationDate: Date().addingTimeInterval(120), .localOnly: true]); copied = true } label: {
                Label(copied ? "Password copied" : "Copy password", systemImage: copied ? "checkmark" : "doc.on.doc")
            }.buttonStyle(BigButton(prominent: false))
            Button { transfer.manualJoinDone(true) } label: { Label("I have joined: send", systemImage: "paperplane.fill") }.buttonStyle(BigButton())
            Button { transfer.manualJoinDone(false) } label: { Text("Cancel") }.buttonStyle(BigButton(tint: Theme.bad, prominent: false))
        }
    }
}
