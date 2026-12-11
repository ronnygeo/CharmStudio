import SwiftUI

struct LiveView: View {
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var ble: CharmBLE
    @State private var finding = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    linkCard
                    LiveMirror()
                    if let s = ble.status, ble.isConnected {
                        StatusCard(status: s)
                        updateCard(s)
                        EventsCard(events: model.liveEvents())
                        if let r = ble.lastReply { Text(r.text).font(.footnote).foregroundStyle(.secondary) }
                    }
                }.padding(16)
            }
            .background(Theme.page)
            .navigationTitle("Live")
            .sheet(isPresented: $finding) { NearbySheet() }
        }
    }

    private var linkCard: some View {
        Card(title: "Bluetooth", icon: "dot.radiowaves.left.and.right") {
            switch ble.link {
            case .unavailable(let why): Label(why, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Theme.gold)
            case .idle:
                Text("Stand near the charm. The first time, it shows a 6-digit code on its screen: type it when the phone asks.").foregroundStyle(.secondary)
                Button { ble.start(); finding = true } label: { Label("Find my charm", systemImage: "dot.radiowaves.left.and.right") }.buttonStyle(BigButton())
            case .scanning:
                HStack { ProgressView(); Text("Looking for StoryCharm…").foregroundStyle(.secondary) }
                Button { finding = true } label: { Label("Show charms nearby", systemImage: "list.bullet") }.buttonStyle(BigButton(prominent: false)); stop
            case .connecting: HStack { ProgressView(); Text("Connecting…").foregroundStyle(.secondary) }; stop
            case .pairing:
                HStack { ProgressView(); Text("Type the 6-digit code from the charm's screen.").foregroundStyle(.secondary) }; stop
            case .connected:
                Chip(text: "Connected", icon: "checkmark.circle.fill", tint: Theme.good)
                Button { ble.disconnect() } label: { Text("Disconnect") }.buttonStyle(BigButton(prominent: false))
            }
            if let m = ble.message { Text(m).font(.footnote).foregroundStyle(Theme.bad) }
        }
    }

    private var stop: some View { Button { ble.disconnect() } label: { Text("Stop") }.buttonStyle(BigButton(prominent: false)) }

    private func updateCard(_ s: CharmStatus) -> some View {
        Card(title: "Wi-Fi by hand", icon: "wifi") {
            if let ip = s.ip, let pin = s.pin {
                Text("Open").font(.footnote).foregroundStyle(.secondary)
                Text(ip).font(.system(.title2, design: .monospaced).bold())
                Text("PIN \(pin)").font(.system(.title2, design: .monospaced).bold()).foregroundStyle(Theme.accent)
                Button { model.adoptStatus(); model.tab = .charm } label: { Label("Use these on the Charm tab", systemImage: "arrow.right.circle") }.buttonStyle(BigButton())
                Button { ble.send(.update(false)) } label: { Text("Close update mode") }.buttonStyle(BigButton(prominent: false))
            } else {
                Text("Sending a story opens Wi-Fi for you. This is only for trying by hand: it needs a home Wi-Fi set on the charm.").font(.footnote).foregroundStyle(.secondary)
                Button { ble.send(.update(true)) } label: { Label("Open update mode", systemImage: "wifi") }.buttonStyle(BigButton())
            }
            Button { ble.send(.now()) } label: { Label("Set the charm's clock", systemImage: "clock") }.buttonStyle(BigButton(prominent: false))
        }
    }
}

struct StatusCard: View {
    let status: CharmStatus
    var body: some View {
        Card(title: "The charm now", icon: "sparkle") {
            VStack(alignment: .leading, spacing: 4) {
                Text(status.story.isEmpty ? "No story yet" : status.story).font(.system(.title, design: .rounded).bold())
                Text("\(status.ch.isEmpty ? "" : "Chapter \(status.ch) · ")\(status.modeTitle)").foregroundStyle(.secondary)
            }
            HStack(spacing: 10) {
                Chip(text: "\(status.bat)%", icon: batteryIcon, tint: status.bat < 20 && !status.usb ? Theme.bad : Theme.good)
                if status.usb { Chip(text: "USB power", icon: "bolt.fill", tint: Theme.gold) }
                if !status.fw.isEmpty { Chip(text: status.fw, icon: "cpu") }
            }
            if status.total > 0 {
                VStack(alignment: .leading, spacing: 6) {
                    ProgressBar(value: Double(status.used) / Double(status.total))
                    Text("\(formatBytes(status.used)) used, \(formatBytes(status.free)) free").font(.footnote).foregroundStyle(.secondary)
                }
            }
        }
    }
    private var batteryIcon: String {
        status.usb ? "battery.100.bolt" : (status.bat > 75 ? "battery.100" : status.bat > 50 ? "battery.75" : status.bat > 25 ? "battery.50" : "battery.25")
    }
}

struct EventsCard: View {
    let events: LiveEvents
    @EnvironmentObject var ble: CharmBLE
    private let cols = [GridItem(.adaptive(minimum: 140), spacing: 10)]

    var body: some View {
        Card(title: "Make it react", icon: "wand.and.stars") {
            if events.isEmpty {
                Text("Build a story to see its surprises, places and chapters here.").font(.footnote).foregroundStyle(.secondary)
                HStack { button(.init(command: .sound("bark"), title: "Elf jingle", icon: "bell.fill")); button(.init(command: .wake, title: "Wake it", icon: "sun.max")) }
            } else {
                section("Surprises", events.fx)
                section("Places", events.places)
                section("Show a chapter", events.chapters)
                section("Unlock tonight's", events.unlocks)
                section("Sounds", events.sounds)
                HStack { button(.init(command: .sound("bark"), title: "Elf jingle", icon: "bell.fill")); button(.init(command: .wake, title: "Wake it", icon: "sun.max")) }
            }
        }
    }

    @ViewBuilder private func section(_ title: String, _ items: [LiveEvents.Item]) -> some View {
        if !items.isEmpty {
            Text(title).font(.footnote).foregroundStyle(.secondary)
            LazyVGrid(columns: cols, spacing: 10) { ForEach(items) { button($0) } }
        }
    }

    private func button(_ i: LiveEvents.Item) -> some View {
        Button { ble.send(i.command) } label: { Label(i.title, systemImage: i.icon).lineLimit(1).minimumScaleFactor(0.8) }
            .buttonStyle(BigButton(prominent: false))
    }
}
