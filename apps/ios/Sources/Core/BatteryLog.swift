import Foundation

/// The charm's battery over time, recorded on this phone whenever a status arrives (one sample per 5 minutes, or on
/// a change of level or charging). Kept for 7 days in UserDefaults; nothing leaves the phone.
@MainActor final class BatteryLog: ObservableObject {
    static let shared = BatteryLog()
    struct Sample: Codable, Equatable { var t: Date; var bat: Int; var usb: Bool; var mv: Int? }

    @Published private(set) var samples: [Sample] = []
    @Published private(set) var last: CharmStatus?
    @Published private(set) var lastSeen: Date?
    private let defaults: UserDefaults
    private let key = "charm.batteryLog"

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        if let d = defaults.data(forKey: key), let s = try? JSONDecoder().decode([Sample].self, from: d) { samples = s }
    }

    func record(_ s: CharmStatus, at now: Date = Date()) {
        last = s; lastSeen = now
        let prev = samples.last
        let changed = prev == nil || prev!.bat != s.bat || prev!.usb != s.usb
        guard changed || now.timeIntervalSince(prev!.t) >= 300 else { return }
        samples.append(Sample(t: now, bat: s.bat, usb: s.usb, mv: s.mv))
        samples.removeAll { now.timeIntervalSince($0.t) > 7 * 86400 }
        if let d = try? JSONEncoder().encode(samples) { defaults.set(d, forKey: key) }
        #if DEBUG
        print("CharmStudio: [BatteryLog] bat=\(s.bat) usb=\(s.usb) mv=\(s.mv ?? -1) samples=\(samples.count)")
        #endif
    }

    /// Percent per hour over the last stretch on battery (no USB), negative while draining; nil if too little data.
    func drainPerHour(now: Date = Date()) -> Double? {
        let run = samples.reversed().prefix { !$0.usb }
        guard let newest = run.first, let oldest = run.last, newest.t.timeIntervalSince(oldest.t) >= 1800 else { return nil }
        return Double(newest.bat - oldest.bat) / (newest.t.timeIntervalSince(oldest.t) / 3600)
    }
}
