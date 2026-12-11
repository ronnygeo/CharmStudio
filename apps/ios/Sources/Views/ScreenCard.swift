import SwiftUI

/// The always-on face (contract section 3b): a dim, mostly black screen the charm keeps showing where it would go dark.
struct ScreenCard: View {
    @EnvironmentObject var ble: CharmBLE
    @State private var wanted: Bool?

    var body: some View {
        Card(title: "Screen", icon: "sun.min") {
            if ble.isConnected, let s = ble.status {
                if let on = s.aod {
                    Toggle("Always-on screen", isOn: Binding(get: { wanted ?? on }, set: { v in wanted = v; _ = ble.send(.aod(v)) })).tint(Theme.accent)
                        .onChange(of: on) { _, _ in wanted = nil }
                    Text("When the charm would go dark, it keeps a dim face showing the sleeps left. It uses more battery than a dark screen, and switches itself off below 10%.")
                        .font(.footnote).foregroundStyle(.secondary)
                } else {
                    Text("This charm's software has no always-on screen yet. Update the charm to get it.").foregroundStyle(.secondary)
                }
            } else {
                Text("Connect to the charm to change its screen.").foregroundStyle(.secondary)
            }
        }
    }
}
