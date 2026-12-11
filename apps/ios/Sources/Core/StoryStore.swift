import Foundation

struct StoryMeta: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var source: String?          // host the text came from, or "Files", "Pasted"
    var imported: Date
    var lastBuilt: Date?
    var lastSent: Date?
}

/// Stories on disk: Application Support/Stories/<id>/{story.md, meta.json, pack.json, build/...}. Nothing else leaves the phone.
@MainActor
final class StoryStore: ObservableObject {
    @Published private(set) var stories: [StoryMeta] = []
    let root: URL

    init(root: URL? = nil) {
        self.root = root ?? URL.applicationSupportDirectory.appendingPathComponent("Stories", isDirectory: true)
        try? FileManager.default.createDirectory(at: self.root, withIntermediateDirectories: true)
        reload()
    }

    func reload() {
        let dirs = (try? FileManager.default.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)) ?? []
        stories = dirs.compactMap { d in
            guard let data = try? Data(contentsOf: d.appendingPathComponent("meta.json")) else { return nil }
            let dec = JSONDecoder(); dec.dateDecodingStrategy = .iso8601
            return try? dec.decode(StoryMeta.self, from: data)
        }.sorted { $0.imported > $1.imported }
    }

    static func title(of text: String) -> String {
        for raw in text.split(separator: "\n", maxSplits: 40, omittingEmptySubsequences: false).prefix(40) {
            let t = raw.trimmingCharacters(in: .whitespaces)
            if t.lowercased().hasPrefix("title:") {
                return t.dropFirst(6).trimmingCharacters(in: CharacterSet(charactersIn: " \"'"))
            }
        }
        return "Untitled story"
    }

    @discardableResult
    func add(text: String, source: String?) -> StoryMeta {
        let meta = StoryMeta(id: UUID().uuidString, title: Self.title(of: text), source: source, imported: Date())
        try? FileManager.default.createDirectory(at: dir(meta), withIntermediateDirectories: true)
        try? text.write(to: dir(meta).appendingPathComponent("story.md"), atomically: true, encoding: .utf8)
        save(meta)
        reload()
        return meta
    }

    func dir(_ m: StoryMeta) -> URL { root.appendingPathComponent(m.id, isDirectory: true) }
    func buildDir(_ m: StoryMeta) -> URL { dir(m).appendingPathComponent("build", isDirectory: true) }
    func text(_ m: StoryMeta) -> String { (try? String(contentsOf: dir(m).appendingPathComponent("story.md"), encoding: .utf8)) ?? "" }
    func hasBuild(_ m: StoryMeta) -> Bool { FileManager.default.fileExists(atPath: buildDir(m).appendingPathComponent("story.json").path) }

    func pack(_ m: StoryMeta) -> PackInfo? {
        guard let d = try? Data(contentsOf: dir(m).appendingPathComponent("pack.json")) else { return nil }
        return try? JSONDecoder().decode(PackInfo.self, from: d)
    }

    func savePack(_ m: StoryMeta, _ p: PackInfo) {
        if let d = try? JSONEncoder().encode(p) { try? d.write(to: dir(m).appendingPathComponent("pack.json")) }
    }

    func update(_ id: String, _ change: (inout StoryMeta) -> Void) {
        guard var m = stories.first(where: { $0.id == id }) else { return }
        change(&m); save(m); reload()
    }

    func setText(_ m: StoryMeta, _ text: String) {
        try? text.write(to: dir(m).appendingPathComponent("story.md"), atomically: true, encoding: .utf8)
        update(m.id) { $0.title = Self.title(of: text) }
    }

    func delete(_ m: StoryMeta) {
        try? FileManager.default.removeItem(at: dir(m)); reload()
    }

    private func save(_ m: StoryMeta) {
        let enc = JSONEncoder(); enc.dateEncodingStrategy = .iso8601
        if let d = try? enc.encode(m) { try? d.write(to: dir(m).appendingPathComponent("meta.json")) }
    }
}
