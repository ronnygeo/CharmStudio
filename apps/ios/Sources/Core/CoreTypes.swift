import Foundation

/// One line of feedback from the core's validator.
struct StoryIssue: Hashable, Identifiable {
    var line: Int?
    var msg: String
    var id: String { "\(line ?? 0):\(msg)" }
}

struct BuildPlan: Equatable {
    var chapters = 0, places = 0, fx = 0, lines = 0, frames = 0, bytes = 0
}

struct ValidationResult: Equatable {
    var ok: Bool
    var errors: [StoryIssue]
    var warnings: [StoryIssue]
    var plan: BuildPlan?
    /// The morning door (§2j): whether it is on, and each dated chapter with its magic word ("" if none).
    var door = false
    var days: [StoryDay] = []

    init(ok: Bool, errors: [StoryIssue] = [], warnings: [StoryIssue] = [], plan: BuildPlan? = nil) {
        self.ok = ok; self.errors = errors; self.warnings = warnings; self.plan = plan
    }

    /// Reads the core's `validate` answer (contract section 4), tolerating missing keys.
    init(json: [String: Any]) {
        func issues(_ k: String) -> [StoryIssue] {
            (json[k] as? [[String: Any]] ?? []).map {
                StoryIssue(line: ($0["line"] as? NSNumber)?.intValue, msg: ($0["msg"] as? String) ?? "")
            }
        }
        errors = issues("errors"); warnings = issues("warnings")
        ok = (json["ok"] as? Bool) ?? errors.isEmpty
        if let p = json["plan"] as? [String: Any] {
            func n(_ k: String) -> Int { (p[k] as? NSNumber)?.intValue ?? 0 }
            plan = BuildPlan(chapters: n("chapters"), places: n("places"), fx: n("fx"),
                             lines: n("lines"), frames: n("frames"), bytes: n("bytes"))
        }
        door = (json["door"] as? Bool) ?? false
        days = (json["days"] as? [[String: Any]] ?? []).compactMap { d in
            guard let date = d["date"] as? String else { return nil }
            return StoryDay(id: d["id"] as? String ?? date, title: d["title"] as? String ?? "", date: date, word: d["word"] as? String ?? "")
        }
    }
}

struct PackFile: Codable, Hashable {
    var path: String
    var sha1: String?
    var size: Int?
}

struct PackInfo: Codable, Equatable {
    var format: Int
    var name: String
    var full: Bool
    var files: [PackFile]
}

/// A message from the core to the shell (contract section 4).
enum CoreMessage: Equatable {
    case progress(phase: String, done: Int, total: Int)
    case voice(id: String, text: String, voice: String, speed: Float = 1.0)
    case file(path: String, data: Data)
    case done(PackInfo, silent: [String])
    case error(String)

    static func parse(_ s: String) -> CoreMessage? {
        guard let d = s.data(using: .utf8),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any],
              let type = o["type"] as? String else { return nil }
        switch type {
        case "progress":
            return .progress(phase: o["phase"] as? String ?? "",
                             done: (o["done"] as? NSNumber)?.intValue ?? 0,
                             total: (o["total"] as? NSNumber)?.intValue ?? 0)
        case "voice":
            guard let id = o["id"] as? String, let text = o["text"] as? String else { return nil }
            return .voice(id: id, text: text, voice: o["voice"] as? String ?? "bm_george",
                          speed: (o["speed"] as? NSNumber)?.floatValue ?? 1.0)   // a cast voice may set its own speed
        case "file":
            guard let p = o["path"] as? String, let b = o["b64"] as? String,
                  let data = Data(base64Encoded: b) else { return nil }
            return .file(path: p, data: data)
        case "done":
            guard let pk = o["pack"], let pd = try? JSONSerialization.data(withJSONObject: pk),
                  let pack = try? JSONDecoder().decode(PackInfo.self, from: pd) else { return nil }
            let silent = (o["silent"] as? [String]) ?? ((o["pack"] as? [String: Any])?["silent"] as? [String]) ?? []
            return .done(pack, silent: silent)
        case "error":
            return .error(o["message"] as? String ?? "The core reported an error.")
        default: return nil
        }
    }
}
