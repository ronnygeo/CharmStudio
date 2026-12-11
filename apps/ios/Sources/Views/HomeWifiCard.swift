import SwiftUI

struct FirmwareCard: View {
    @EnvironmentObject var model: AppModel
    @EnvironmentObject var ble: CharmBLE
    @EnvironmentObject var transfer: Transfer
    @State private var picking = false
    @State private var staged: URL?
    @State private var name = ""
    @State private var problem: String?
    @State private var override = false
    @State private var busy = false
    @State private var result: String?
    @State private var failed = false

    private var power: UpdatePower { UpdatePower(status: ble.status) }
    private var allowed: Bool { power == .usb || (power == .unknown && override) }

    var body: some View {
        Card(title: "Firmware", icon: "cpu") {
            Text("Only with the charm on USB power. It keeps the old firmware and goes back to it if the new one fails.").font(.footnote).foregroundStyle(.secondary)
            Button { picking = true } label: { Label(staged == nil ? "Choose a .bin file" : name, systemImage: "doc.badge.gearshape") }.buttonStyle(BigButton(prominent: false))
            if let problem { Label(problem, systemImage: "xmark.octagon.fill").foregroundStyle(Theme.bad) }
            if staged != nil, problem == nil {
                switch power {
                case .usb: Chip(text: "Charm reports USB power", icon: "powerplug.fill", tint: Theme.good)
                case .battery: Label("The charm says it is on battery. Plug it in over USB first.", systemImage: "battery.50").foregroundStyle(Theme.bad)
                case .unknown:
                    Label("Bluetooth is not connected, so USB power cannot be checked.", systemImage: "exclamationmark.triangle.fill").foregroundStyle(Theme.gold)
                    Toggle("The charm is plugged in over USB", isOn: $override).tint(Theme.accent)
                }
                Button { send() } label: { busy ? AnyView(ProgressView()) : AnyView(Label("Send firmware", systemImage: "arrow.up.circle.fill")) }
                    .buttonStyle(BigButton(tint: Theme.gold)).disabled(busy || !allowed || (!model.advanced && !ble.isConnected))
            }
            if let result { Text(result).foregroundStyle(failed ? Theme.bad : Theme.good) }
        }
        .fileImporter(isPresented: $picking, allowedContentTypes: [.data]) { r in
            guard case .success(let u) = r else { return }
            result = nil
            problem = Firmware.check(file: u)?.errorDescription
            name = u.lastPathComponent
            staged = problem == nil ? (try? Firmware.stage(u)) : nil
            if problem == nil && staged == nil { problem = FirmwareProblem.unreadable.errorDescription }
        }
    }

    private func send() {
        guard let f = staged else { return }
        busy = true; result = nil
        transfer.withCharm(advanced: model.advancedClient, ble: ble) { client in
            do { try await client.upload("/firmware", file: f); result = "Firmware sent. The charm restarts into it."; failed = false }
            catch { result = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription; failed = true }
            busy = false
        }
        if transfer.error != nil { busy = false; result = transfer.error; failed = true }
    }
}

/// Optional: store the home Wi-Fi on the charm so sending at home is faster. The password goes over the encrypted
/// Bluetooth link and is never kept on the phone.
struct HomeWifiCard: View {
    @EnvironmentObject var ble: CharmBLE
    @State private var ssid = ""
    @State private var password = ""
    @State private var note: String?
    @State private var busy = false

    var body: some View {
        Card(title: "Home Wi-Fi (optional)", icon: "house") {
            if !ble.isConnected {
                Text("Find your charm first. Then it can learn your home Wi-Fi, and sending at home gets faster.").font(.footnote).foregroundStyle(.secondary)
            } else if ble.status?.hasHomeWifi == true {
                Chip(text: "Set on the charm", icon: "checkmark.circle.fill", tint: Theme.good)
                Text("At home the charm joins it by itself. Anywhere else the app uses the charm's own Wi-Fi.").font(.footnote).foregroundStyle(.secondary)
                Button(role: .destructive) { run(.wifiForget, ok: "Forgotten.") } label: { Text("Forget home Wi-Fi") }.buttonStyle(BigButton(tint: Theme.bad, prominent: false))
            } else {
                TextField("Network name", text: $ssid).textInputAutocapitalization(.never).autocorrectionDisabled()
                    .padding(14).background(Color(.tertiarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 14))
                SecureField("Password", text: $password)
                    .padding(14).background(Color(.tertiarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 14))
                Button { run(.wifiSet(ssid: ssid, password: password), ok: "Saved. The charm checked it.") } label: {
                    busy ? AnyView(ProgressView()) : AnyView(Label("Save on the charm", systemImage: "house.fill"))
                }.buttonStyle(BigButton()).disabled(ssid.isEmpty || busy)
            }
            if let note { Text(note).font(.footnote).foregroundStyle(.secondary) }
        }
    }

    private func run(_ c: CharmCommand, ok: String) {
        busy = true; note = nil
        Task {
            do {
                let r = try await ble.request(c, timeout: 25)
                if case .err(_, let why) = r { note = why == "join" ? "The charm could not join that network. Check the name and password." : r.text }
                else { note = ok; password = "" }
            } catch { note = error.localizedDescription }
            busy = false
        }
    }
}
