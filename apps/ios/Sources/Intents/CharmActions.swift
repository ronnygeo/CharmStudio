import Foundation

/// What Siri, Shortcuts and Spotlight (App Intents) may ask the charm to do, in one place.
/// Live commands only: nothing here opens Wi-Fi, changes the charm's network, firmware or clock.
/// Nothing leaves the phone; the charm is reached over the bonded Bluetooth link, as on the Live tab.
@MainActor
enum CharmActions {
    enum Failure: LocalizedError {
        case bluetooth(String), notPaired, notNearby, noStory, unknown(String)
        var errorDescription: String? {
            switch self {
            case .bluetooth(let why): return why
            case .notPaired: return "Charm Studio isn't paired with the charm yet. Open the Live tab once, near the charm."
            case .notNearby: return "The charm isn't nearby or is asleep. Press its button and try again."
            case .noStory: return "No story has been built yet. Build one in Charm Studio first."
            case .unknown(let what): return "This story has no \(what)."
            }
        }
    }

    /// One thing a story offers: a surprise, a place, a chapter or an unlock event.
    struct Item: Equatable, Hashable {
        var id: String
        var title: String
    }

    /// The pickable things in a build's story.json, from the same reading the Live tab uses.
    struct Menu: Equatable {
        var title = ""
        var surprises: [Item] = [], places: [Item] = [], chapters: [Item] = [], missions: [Item] = []

        init() {}
        init(storyJSON data: Data) {
            let ev = LiveEvents(storyJSON: data)
            title = ((try? JSONSerialization.jsonObject(with: data)) as? [String: Any])?["title"] as? String ?? ""
            for i in ev.fx { if case .fx(let id) = i.command { surprises.append(Item(id: id, title: i.title)) } }
            for i in ev.places { if case .place(let id) = i.command { places.append(Item(id: id, title: i.title)) } }
            for i in ev.chapters { if case .chapter(let id) = i.command { chapters.append(Item(id: id, title: i.title)) } }
            for i in ev.unlocks {
                if case .unlock(let e) = i.command {
                    let t = i.title.hasPrefix("Unlock: ") ? String(i.title.dropFirst(8)) : i.title
                    missions.append(Item(id: e, title: t))
                }
            }
        }
    }

    // MARK: which story

    /// The story on the charm when its status names one we built, else the one sent last, else the one picked.
    static func currentStoryJSON(_ model: AppModel = .shared) -> Data? {
        let store = model.store
        func json(_ m: StoryMeta) -> Data? { try? Data(contentsOf: store.buildDir(m).appendingPathComponent("story.json")) }
        let built = store.stories.filter { store.hasBuild($0) }
        if let on = model.ble.status?.story, !on.isEmpty {
            let named = built.filter { m in
                guard let d = json(m), let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] else { return false }
                return (o["title"] as? String) == on
            }
            if let m = named.max(by: { ($0.lastBuilt ?? .distantPast) < ($1.lastBuilt ?? .distantPast) }), let d = json(m) { return d }
        }
        if let m = built.max(by: { ($0.lastSent ?? .distantPast) < ($1.lastSent ?? .distantPast) }), m.lastSent != nil, let d = json(m) { return d }
        if let m = model.selectedStory, let d = json(m) { return d }
        return built.first.flatMap(json)
    }

    static func menu(_ model: AppModel = .shared) -> Menu { currentStoryJSON(model).map(Menu.init(storyJSON:)) ?? Menu() }

    // MARK: talking to the charm

    /// Connects to the bonded charm if needed. Returns true when this call made the connection, so the caller
    /// can let it go afterwards: a linked phone keeps the charm from its deep sleep (contract 3c).
    static func connect(_ ble: CharmBLE, timeout: TimeInterval = 12) async throws -> Bool {
        if ble.isConnected { return false }
        guard ble.hasKnownCharm else { throw Failure.notPaired }
        ble.start()
        let end = Date().addingTimeInterval(timeout)
        while Date() < end {
            switch ble.link {
            case .connected: return true
            case .unavailable(let why): throw Failure.bluetooth(why)
            default: try await Task.sleep(nanoseconds: 200_000_000)
            }
        }
        ble.disconnect()
        throw Failure.notNearby
    }

    /// Sends one command and answers in a sentence for Siri.
    static func run(_ cmd: CharmCommand, done: String, model: AppModel = .shared) async throws -> String {
        let ble = model.ble
        let ours = try await connect(ble)
        defer { if ours { ble.disconnect() } }
        let reply = try await ble.request(cmd)
        switch reply {
        case .ok: return done
        case .err(_, let why): return "The charm said no\(why.isEmpty ? "" : ": \(why)")."
        }
    }

    /// The charm's status in one or two sentences.
    static func statusSentence(_ s: CharmStatus) -> String {
        var parts: [String] = []
        parts.append(s.story.isEmpty ? "The charm has no story yet." : "The charm is showing \(s.story)\(s.ch.isEmpty ? "" : ", chapter \(s.ch)").")
        parts.append("It is on: \(s.modeTitle.lowercased()).")
        if s.bat > 0 { parts.append("Battery \(s.bat)%\(s.usb ? ", on USB power" : "")\(s.isLow ? ", low: plug it in tonight" : "").") }
        if let f = s.found { parts.append("\(f) found so far.") }
        return parts.joined(separator: " ")
    }

    static func status(model: AppModel = .shared) async throws -> String {
        let ble = model.ble
        let ours = try await connect(ble)
        defer { if ours { ble.disconnect() } }
        let end = Date().addingTimeInterval(4)
        while ble.status == nil, Date() < end { try await Task.sleep(nanoseconds: 150_000_000) }
        guard let s = ble.status else { throw Failure.notNearby }
        return statusSentence(s)
    }

    /// The format an assistant should write, so a Shortcut can hand it to Claude or ChatGPT with an idea.
    static func storyFormat() -> String {
        guard let url = Bundle.main.url(forResource: "STORY-PROMPT", withExtension: "md"),
              let text = try? String(contentsOf: url, encoding: .utf8) else { return "" }
        return text
    }
}
