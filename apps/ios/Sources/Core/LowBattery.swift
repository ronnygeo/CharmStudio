import Foundation
import UserNotifications

/// When to warn about a low charm battery (contract section 3b): once per discharge, and again only after the charm
/// has been on USB power or back at 25% or more.
struct LowBatteryRule: Equatable {
    var armed = true
    /// True when this status should raise the warning now.
    mutating func shouldWarn(_ s: CharmStatus) -> Bool {
        if s.usb || s.chg == 1 || s.bat >= 25 { armed = true; return false }
        guard s.isLow, armed else { return false }
        armed = false
        return true
    }
}

/// Posts the phone's notification. The phone learns the level only while connected, so it can be late.
@MainActor final class LowBatteryAlert {
    static let shared = LowBatteryAlert()
    private var rule = LowBatteryRule()
    private let defaults = UserDefaults.standard
    private let key = "charm.lowBattery.armed"
    private var asked = false

    init() { if defaults.object(forKey: key) != nil { rule.armed = defaults.bool(forKey: key) } }

    func seen(_ s: CharmStatus) {
        if !asked { asked = true; UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in } }
        let warn = rule.shouldWarn(s)
        defaults.set(rule.armed, forKey: key)
        guard warn else { return }
        #if DEBUG
        print("CharmStudio: [LowBattery] warn bat=\(s.bat)")
        #endif
        let c = UNMutableNotificationContent()
        c.title = "The charm's battery is low"
        c.body = "It is at \(s.bat)%. Plug it in tonight."
        c.sound = .default
        UNUserNotificationCenter.current().add(UNNotificationRequest(identifier: "charm.lowBattery", content: c, trigger: nil))
    }
}
