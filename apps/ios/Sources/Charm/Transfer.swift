import Foundation
import NetworkExtension

/// Gets to the charm without the parent typing an address: Bluetooth asks the charm to open a door (its home
/// Wi-Fi, or its own direct link), the phone joins it, the work runs, and the door is closed again.
@MainActor
final class Transfer: ObservableObject {
    enum Phase: Equatable {
        case idle
        case preparing(String)
        case manualJoin(LinkInfo)        // joining by itself failed: show the SSID and a Copy-password button
    }
    @Published private(set) var phase: Phase = .idle
    @Published private(set) var error: String?
    private var joined: String?
    private var opened: CharmCommand?    // the command that closes what we opened
    private var manual: CheckedContinuation<Bool, Never>?

    var isBusy: Bool { phase != .idle }

    /// Opens a way to the charm, runs `body` with a client for it, then closes the way again.
    func withCharm(advanced: CharmClient?, ble: CharmBLE, _ body: @escaping (CharmClient) async -> Void) {
        guard !isBusy else { return }
        error = nil
        let path = TransferPath.choose(advanced: advanced != nil, bluetoothConnected: ble.isConnected, status: ble.status)
        Task {
            defer { phase = .idle }
            switch path {
            case .needsBluetooth: error = "Connect to the charm first. Tap Find my charm."
            case .manual: await body(advanced!)
            case .home, .direct:
                if let c = await open(path, ble) { await body(c) }
                await close(ble)
            }
        }
    }

    /// The parent joined the charm's network in Settings (true) or gave up (false).
    func manualJoinDone(_ ok: Bool) { manual?.resume(returning: ok); manual = nil }

    private func open(_ path: TransferPath, _ ble: CharmBLE) async -> CharmClient? {
        if path == .home {
            phase = .preparing("Asking the charm to join your home Wi-Fi…")
            opened = .update(false)
            let reply = try? await ble.request(.update(true))
            if TransferPath.fallback(after: reply) == nil, let s = await ble.waitForAddress(), let ip = s.ip, let pin = s.pin {
                let c = CharmClient(host: ip, pin: pin)
                if (try? await c.info()) != nil { return c }
            }
            ble.send(.update(false)); opened = nil     // not on that network, or it failed: the direct link works anywhere
        }
        phase = .preparing("Opening the charm's own Wi-Fi…")
        do {
            opened = .link(false)
            let reply = try await ble.request(.link(true))
            guard let info = LinkInfo(reply: reply) else { error = reply.text; return nil }
            phase = .preparing("Joining \(info.ssid)…")
            do { try await Self.join(info); joined = info.ssid }
            catch {
                phase = .manualJoin(info)
                let ok = await withCheckedContinuation { manual = $0 }
                if !ok { return nil }
            }
            let c = CharmClient(host: info.ip, pin: info.pin)
            phase = .preparing("Waiting for the charm…")
            for _ in 0..<12 { if (try? await c.info()) != nil { break }; try? await Task.sleep(nanoseconds: 800_000_000) }
            return c
        } catch { self.error = error.localizedDescription; return nil }
    }

    /// `link off` / `update off`, and forget the temporary network.
    private func close(_ ble: CharmBLE) async {
        if ble.isConnected, let c = opened { ble.send(c) }
        if let s = joined { NEHotspotConfigurationManager.shared.removeConfiguration(forSSID: s); joined = nil }
        opened = nil
    }

    static func join(_ info: LinkInfo) async throws {
        let cfg = NEHotspotConfiguration(ssid: info.ssid, passphrase: info.pass, isWEP: false)
        cfg.joinOnce = true
        do { try await NEHotspotConfigurationManager.shared.apply(cfg) }
        catch let e as NSError where e.domain == NEHotspotConfigurationErrorDomain && e.code == NEHotspotConfigurationError.alreadyAssociated.rawValue {}
    }
}
