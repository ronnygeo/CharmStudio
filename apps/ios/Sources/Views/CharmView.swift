import SwiftUI

struct CharmView: View {
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var ble: CharmBLE
    @State private var finding = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    connection
                    StatsCard()
                    ScreenCard()
                    SendCard()
                    HomeWifiCard()
                    FirmwareCard()
                    advancedCard
                }.padding(16)
            }
            .background(Theme.page)
            .navigationTitle("Charm")
            .sheet(isPresented: $finding) { NearbySheet() }
        }
    }

    private var connection: some View {
        Card(title: "Your charm", icon: "sparkle") {
            if ble.isConnected, let s = ble.status {
                Text(s.story.isEmpty ? "StoryCharm" : s.story).font(.system(.title2, design: .rounded).bold())
                HStack(spacing: 8) {
                    Chip(text: "Connected", icon: "checkmark.circle.fill", tint: Theme.good)
                    Chip(text: "\(s.bat)%", icon: s.usb ? "battery.100.bolt" : "battery.50")
                    if s.hasHomeWifi { Chip(text: "Home Wi-Fi set", icon: "house", tint: Theme.accent) }
                }
                Text("Nothing to type: the phone and the charm sort out the Wi-Fi by themselves.").font(.footnote).foregroundStyle(.secondary)
            } else {
                Text("Stand near the charm. Bluetooth finds it, and sending needs no address or PIN.").foregroundStyle(.secondary)
                Button { ble.start(); finding = true } label: { Label("Find my charm", systemImage: "dot.radiowaves.left.and.right") }.buttonStyle(BigButton())
            }
        }
    }

    private var advancedCard: some View {
        DisclosureGroup("Advanced") {
            VStack(alignment: .leading, spacing: 12) {
                Toggle("Type the address and PIN myself", isOn: $model.advanced).tint(Theme.accent)
                if model.advanced {
                    field("Address", text: $model.host, placeholder: "storypin.local", keyboard: .URL)
                    field("PIN on the charm", text: $model.pin, placeholder: "6 digits", keyboard: .numberPad)
                }
            }.padding(.top, 8)
        }
        .padding(20).background(Theme.card, in: RoundedRectangle(cornerRadius: 24, style: .continuous))
    }

    private func field(_ label: String, text: Binding<String>, placeholder: String, keyboard: UIKeyboardType) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.footnote).foregroundStyle(.secondary)
            TextField(placeholder, text: text)
                .keyboardType(keyboard).textInputAutocapitalization(.never).autocorrectionDisabled()
                .font(.system(.title3, design: .rounded))
                .padding(14).background(Color(.tertiarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 14))
        }
    }
}

/// Charms in range, nearest first, like AirDrop. The first time, the charm shows a passkey to type.
struct NearbySheet: View {
    @EnvironmentObject var ble: CharmBLE
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 12) {
                    if case .unavailable(let why) = ble.link {
                        Label(why, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Theme.gold)
                    } else if ble.nearby.isEmpty {
                        VStack(spacing: 14) {
                            ProgressView()
                            Text("Looking for charms nearby…").foregroundStyle(.secondary)
                            Text("Wake the charm by touching its screen.").font(.footnote).foregroundStyle(.secondary)
                        }.padding(.vertical, 40)
                    }
                    ForEach(ble.nearby) { c in
                        Button { ble.connect(c.id) } label: { row(c) }.buttonStyle(.plain)
                    }
                    if ble.link == .pairing {
                        Card(title: "Pairing", icon: "key") {
                            Text("Type the 6-digit code shown on the charm when the phone asks. This happens once.")
                        }
                    }
                    if let m = ble.message { Text(m).font(.footnote).foregroundStyle(Theme.bad) }
                }.padding(16)
            }
            .background(Theme.page)
            .navigationTitle("Nearby charms").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .onChange(of: ble.isConnected) { _, on in if on { dismiss() } }
        }
        .presentationDetents([.medium, .large])
    }

    private func row(_ c: NearbyCharm) -> some View {
        HStack(spacing: 14) {
            Image(systemName: "sparkles").font(.title2).foregroundStyle(Theme.gold)
            VStack(alignment: .leading, spacing: 4) {
                Text(c.name).font(.system(.title3, design: .rounded).bold()).foregroundStyle(.primary)
                Text(c.bonded ? "Paired with this phone" : "Not paired yet").font(.footnote).foregroundStyle(.secondary)
            }
            Spacer()
            HStack(alignment: .bottom, spacing: 3) {
                ForEach(1...4, id: \.self) { i in
                    RoundedRectangle(cornerRadius: 2).fill(i <= c.bars ? Theme.accent : Theme.accent.opacity(0.2)).frame(width: 5, height: CGFloat(6 + i * 5))
                }
            }.accessibilityLabel("Signal \(c.bars) of 4")
        }
        .padding(18).frame(maxWidth: .infinity)
        .background(Theme.card, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
}
