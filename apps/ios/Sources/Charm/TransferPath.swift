import Foundation

/// How a build reaches the charm. Pure, so it can be tested.
enum TransferPath: Equatable {
    case manual        // the parent typed an address and PIN under Advanced
    case home          // the charm joins the home Wi-Fi (`update on`)
    case direct        // the charm's own access point (`link on`)
    case needsBluetooth

    static func choose(advanced: Bool, bluetoothConnected: Bool, status: CharmStatus?) -> TransferPath {
        if advanced { return .manual }
        guard bluetoothConnected else { return .needsBluetooth }
        return status?.hasHomeWifi == true ? .home : .direct
    }

    /// `update on` can fail (no Wi-Fi, not on that network); the direct link works anywhere.
    static func fallback(after reply: CharmReply?) -> TransferPath? {
        guard let r = reply else { return .direct }
        if case .err = r { return .direct }
        return nil
    }
}
