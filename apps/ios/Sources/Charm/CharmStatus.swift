import Foundation

/// The status characteristic's JSON (CONTRACTS section 3), read leniently.
struct CharmStatus: Equatable {
    var fw = "", story = "", ch = "", mode = ""
    var bat = 0
    var usb = false
    var used = 0, total = 0
    var ip: String?
    var pin: String?
    var wifi = "none"       // "none" | "set": a home Wi-Fi is stored on the charm
    /// Stats for the card (contract section 3), each optional: battery mV, 0/1/2 not charging/charging/full,
    /// the power chip's °C, chapters found, minutes awake.
    var mv: Int?, chg: Int?, tc: Int?, found: Int?, up: Int?
    /// Section 3b: the always-on face (nil: this firmware has none), and the charm's own low-battery flag.
    var aod: Bool?
    var low = false

    var hasHomeWifi: Bool { wifi == "set" }
    var free: Int { max(0, total - used) }
    /// Below 20% and not on USB power (section 3b); the charm's own flag wins when it sends one.
    var isLow: Bool { low || (bat > 0 && bat < 20 && !usb && chg != 1) }

    init() {}

    init?(json data: Data) {
        guard let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
        func s(_ k: String) -> String { (o[k] as? String) ?? (o[k] as? NSNumber)?.stringValue ?? "" }
        func i(_ k: String) -> Int { (o[k] as? NSNumber)?.intValue ?? 0 }
        fw = s("fw"); story = s("story"); ch = s("ch"); mode = s("mode")
        bat = i("bat"); used = i("used"); total = i("total")
        if used == 0, let k = (o["uk"] as? NSNumber)?.intValue { used = k * 1024 }      // compact form, KB (contract section 3)
        if total == 0, let k = (o["tk"] as? NSNumber)?.intValue { total = k * 1024 }
        if let b = o["usb"] as? Bool { usb = b } else { usb = i("usb") != 0 }
        wifi = (o["wifi"] as? String) ?? "none"
        func opt(_ k: String) -> Int? { (o[k] as? NSNumber)?.intValue }
        mv = opt("mv"); chg = opt("chg"); tc = opt("tc"); found = opt("found"); up = opt("up")
        aod = opt("aod").map { $0 != 0 }; low = i("low") != 0
        ip = (o["ip"] as? String).flatMap { $0.isEmpty ? nil : $0 }
        pin = (o["pin"] as? String) ?? (o["pin"] as? NSNumber).map { String(format: "%06d", $0.intValue) }
    }

    var modeTitle: String {
        switch mode {
        case "home": return "Home world"
        case "hunt": return "Looking for the hidden thing"
        case "found": return "Found it"
        case "done": return "Chapter done"
        case "place": return "Visiting a place"
        case "banner": return "Banner"
        case "settings": return "Settings"
        case "update": return "Update mode (Wi-Fi open)"
        default: return mode.isEmpty ? "Awake" : mode
        }
    }
}

/// One command line for the command characteristic.
enum CharmCommand: Hashable {
    case fx(String), place(String), chapter(String), unlock(String)
    case sound(String), wake, update(Bool), time(utc: Int, offset: Int), volume(Int), ping
    case link(Bool), wifiSet(ssid: String, password: String), wifiForget
    case doorOpen   // §2j: the grown-up's "Open the door"
    case pin(String), pinOff, pinQuery   // section 3: make a chapter today's story, back to the calendar, ask
    case aod(Bool), aodQuery             // section 3b: the always-on face

    /// One UTF-8 line, no newline.
    var line: String {
        switch self {
        case .fx(let id): return "fx \(id)"
        case .place(let id): return "place \(id)"
        case .chapter(let id): return "chapter \(id)"
        case .unlock(let e): return "unlock \(e)"
        case .sound(let s): return "sound \(s)"
        case .wake: return "wake"
        case .update(let on): return "update \(on ? "on" : "off")"
        case .time(let utc, let off): return "time \(utc),\(off)"
        case .volume(let v): return "volume \(max(0, min(100, v)))"
        case .ping: return "ping"
        case .link(let on): return "link \(on ? "on" : "off")"
        case .wifiSet(let s, let p): return "wifi set \(Self.clean(s))\t\(Self.clean(p))"
        case .wifiForget: return "wifi forget"
        case .doorOpen: return "door open"
        case .pin(let id): return "pin \(id)"
        case .pinOff: return "pin off"
        case .pinQuery: return "pin ?"
        case .aod(let on): return "aod \(on ? "on" : "off")"
        case .aodQuery: return "aod ?"
        }
    }
    var data: Data { Data(line.utf8) }
    /// One command is one line: tabs and newlines inside a name or password would break the format.
    private static func clean(_ s: String) -> String { s.replacingOccurrences(of: "\t", with: " ").replacingOccurrences(of: "\n", with: " ") }
    /// First word, to match a reply to its command.
    var name: String { String(line.split(separator: " ").first ?? "") }

    static func now(_ date: Date = Date(), zone: TimeZone = .current) -> CharmCommand {
        .time(utc: Int(date.timeIntervalSince1970), offset: zone.secondsFromGMT(for: date))
    }
}

/// The `now` characteristic (contract section 3, "Now playing"): the clip on screen, how far in (ms), the page and
/// words. `at` is when the phone received it, so the mirror can stay in step.
struct NowPlaying: Equatable {
    var clip = "", t = 0, loop = true, page = 0, pages = 0, words = "", door = false
    var sign: String?
    var at = Date()
    init?(json data: Data, at: Date = Date()) {
        guard let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], let c = o["clip"] as? String else { return nil }
        func i(_ k: String) -> Int { (o[k] as? NSNumber)?.intValue ?? 0 }
        clip = c; t = i("t"); loop = ((o["loop"] as? NSNumber)?.intValue ?? 1) == 1; page = i("pg"); pages = i("of")
        words = o["words"] as? String ?? ""; door = i("door") == 1; sign = (o["sign"] as? String).flatMap { $0.isEmpty ? nil : $0 }; self.at = at
    }
}

/// "ok <cmd> [payload]" or "err <cmd> <reason>".
enum CharmReply: Equatable {
    case ok(String, payload: String)
    case err(String, String)
    init?(_ s: String) {
        let p = s.trimmingCharacters(in: .whitespacesAndNewlines).split(separator: " ", maxSplits: 2).map(String.init)
        guard p.count >= 2 else { return nil }
        if p[0] == "ok" { self = .ok(p[1], payload: p.count > 2 ? p[2] : "") }
        else if p[0] == "err" { self = .err(p[1], p.count > 2 ? p[2] : "") }
        else { return nil }
    }
    var command: String { switch self { case .ok(let c, _), .err(let c, _): return c } }
    var text: String {
        switch self {
        case .ok(let c, _): return "Done: \(c)"
        case .err(let c, let r): return "The charm said no to \(c)\(r.isEmpty ? "" : ": " + r)"
        }
    }
}

/// The charm's own Wi-Fi, from the reply to `link on`: `ok link {"ssid":..,"pass":..,"ip":..,"pin":..}`.
struct LinkInfo: Equatable {
    var ssid: String, pass: String, ip: String, pin: String
    init?(reply: CharmReply) {
        guard case .ok("link", let payload) = reply, let d = payload.data(using: .utf8),
              let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any],
              let ssid = o["ssid"] as? String, let pass = o["pass"] as? String else { return nil }
        self.ssid = ssid; self.pass = pass
        ip = (o["ip"] as? String) ?? "192.168.4.1"
        pin = (o["pin"] as? String) ?? (o["pin"] as? NSNumber).map { String(format: "%06d", $0.intValue) } ?? ""
    }
}

/// Buttons for the Live screen, built from the build's story.json.
struct LiveEvents: Equatable {
    struct Item: Hashable, Identifiable { var command: CharmCommand; var title: String; var icon: String; var id: String { command.line } }
    var fx: [Item] = [], places: [Item] = [], chapters: [Item] = [], unlocks: [Item] = [], sounds: [Item] = []
    var isEmpty: Bool { fx.isEmpty && places.isEmpty && chapters.isEmpty && unlocks.isEmpty }

    init() {}

    init(storyJSON data: Data) {
        guard let o = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return }
        for (id, v) in (o["fx"] as? [String: Any] ?? [:]).sorted(by: { $0.key < $1.key }) {
            if let snd = (v as? [String: Any])?["sound"] as? String, !snd.isEmpty {   // contract 2a: sounds are paths
                sounds.append(Item(command: .sound(snd), title: "Sound: \(id.replacingOccurrences(of: "-", with: " "))", icon: "speaker.wave.2"))
            }
            fx.append(Item(command: .fx(id), title: id.replacingOccurrences(of: "-", with: " ").capitalized, icon: "sparkles"))
        }
        for p in o["places"] as? [[String: Any]] ?? [] {
            guard let id = p["id"] as? String else { continue }
            places.append(Item(command: .place(id), title: id.capitalized, icon: "map"))
            if let snd = p["sound"] as? String, !snd.isEmpty {   // contract 2a: a place may carry a sound (the companion's yip)
                sounds.append(Item(command: .sound(snd), title: "Sound: \(id)", icon: "speaker.wave.2"))
            }
        }
        for c in o["chapters"] as? [[String: Any]] ?? [] {
            guard let id = c["id"] as? String else { continue }
            let title = (c["title"] as? String) ?? id
            chapters.append(Item(command: .chapter(id), title: title, icon: "book"))
            if let ev = (c["when"] as? [String: Any])?["event"] as? String {
                unlocks.append(Item(command: .unlock(ev), title: "Unlock: \(title)", icon: "lock.open"))
            }
        }
    }
}
