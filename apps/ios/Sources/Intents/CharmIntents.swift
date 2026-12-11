import AppIntents
import Foundation

// App Intents: Siri, Shortcuts, Spotlight and the Action button can make the charm react, and a Shortcut can pass a
// story written by Claude or ChatGPT ("Ask Claude") straight into the app. The menu of things to pick comes from the
// story on the charm (its built story.json). Changes to the story's progress ask the parent to confirm first.

// MARK: entities: the current story's surprises, places, chapters and missions

struct SurpriseEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Surprise"
    static let defaultQuery = SurpriseQuery()
    var id: String
    var title: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)") }
}

struct SurpriseQuery: EntityStringQuery {
    @MainActor func all() -> [SurpriseEntity] { CharmActions.menu().surprises.map { SurpriseEntity(id: $0.id, title: $0.title) } }
    @MainActor func entities(for ids: [String]) async throws -> [SurpriseEntity] { all().filter { ids.contains($0.id) } }
    @MainActor func entities(matching s: String) async throws -> [SurpriseEntity] { all().filter { $0.title.localizedCaseInsensitiveContains(s) || $0.id.localizedCaseInsensitiveContains(s) } }
    @MainActor func suggestedEntities() async throws -> [SurpriseEntity] { all() }
}

struct PlaceEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Place"
    static let defaultQuery = PlaceQuery()
    var id: String
    var title: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)") }
}

struct PlaceQuery: EntityStringQuery {
    @MainActor func all() -> [PlaceEntity] { CharmActions.menu().places.map { PlaceEntity(id: $0.id, title: $0.title) } }
    @MainActor func entities(for ids: [String]) async throws -> [PlaceEntity] { all().filter { ids.contains($0.id) } }
    @MainActor func entities(matching s: String) async throws -> [PlaceEntity] { all().filter { $0.title.localizedCaseInsensitiveContains(s) || $0.id.localizedCaseInsensitiveContains(s) } }
    @MainActor func suggestedEntities() async throws -> [PlaceEntity] { all() }
}

struct ChapterEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Chapter"
    static let defaultQuery = ChapterQuery()
    var id: String
    var title: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)", subtitle: "\(id)") }
}

struct ChapterQuery: EntityStringQuery {
    @MainActor func all() -> [ChapterEntity] { CharmActions.menu().chapters.map { ChapterEntity(id: $0.id, title: $0.title) } }
    @MainActor func entities(for ids: [String]) async throws -> [ChapterEntity] { all().filter { ids.contains($0.id) } }
    @MainActor func entities(matching s: String) async throws -> [ChapterEntity] { all().filter { $0.title.localizedCaseInsensitiveContains(s) || $0.id.localizedCaseInsensitiveContains(s) } }
    @MainActor func suggestedEntities() async throws -> [ChapterEntity] { all() }
}

/// A chapter that opens on an event the parent sends (`when: event: <name>`).
struct MissionEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Mission"
    static let defaultQuery = MissionQuery()
    var id: String
    var title: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)") }
}

struct MissionQuery: EntityStringQuery {
    @MainActor func all() -> [MissionEntity] { CharmActions.menu().missions.map { MissionEntity(id: $0.id, title: $0.title) } }
    @MainActor func entities(for ids: [String]) async throws -> [MissionEntity] { all().filter { ids.contains($0.id) } }
    @MainActor func entities(matching s: String) async throws -> [MissionEntity] { all().filter { $0.title.localizedCaseInsensitiveContains(s) || $0.id.localizedCaseInsensitiveContains(s) } }
    @MainActor func suggestedEntities() async throws -> [MissionEntity] { all() }
}

// MARK: reading

struct CharmStatusIntent: AppIntent {
    static let title: LocalizedStringResource = "Check the Charm"
    static let description = IntentDescription("Says what the story charm is showing, its battery and how many things have been found.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        let s = try await CharmActions.status()
        return .result(value: s, dialog: "\(s)")
    }
}

struct StoryFormatIntent: AppIntent {
    static let title: LocalizedStringResource = "Get the Charm Story Format"
    static let description = IntentDescription("The instructions an assistant needs to write a story for the charm. Pass it to Ask Claude or ChatGPT with an idea, then use Add Charm Story.")

    @MainActor
    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        .result(value: CharmActions.storyFormat())
    }
}

// MARK: making it react

struct PlaySurpriseIntent: AppIntent {
    static let title: LocalizedStringResource = "Play a Surprise on the Charm"
    static let description = IntentDescription("Plays one of the story's surprises on the charm now.")
    @Parameter(title: "Surprise") var surprise: SurpriseEntity
    static var parameterSummary: some ParameterSummary { Summary("Play \(\.$surprise) on the charm") }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let s = try await CharmActions.run(.fx(surprise.id), done: "\(surprise.title) is playing on the charm.")
        return .result(dialog: "\(s)")
    }
}

struct GoToPlaceIntent: AppIntent {
    static let title: LocalizedStringResource = "Go to a Place on the Charm"
    static let description = IntentDescription("Walks the charm to one of the story's places.")
    @Parameter(title: "Place") var place: PlaceEntity
    static var parameterSummary: some ParameterSummary { Summary("Go to \(\.$place) on the charm") }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let s = try await CharmActions.run(.place(place.id), done: "The charm went to \(place.title).")
        return .result(dialog: "\(s)")
    }
}

struct PetSoundIntent: AppIntent {
    static let title: LocalizedStringResource = "Elf Jingle"
    static let description = IntentDescription("Plays the elf's jingle on the charm.")

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let s = try await CharmActions.run(.sound("bark"), done: "The elf said hello.")
        return .result(dialog: "\(s)")
    }
}

struct ShowChapterIntent: AppIntent {
    static let title: LocalizedStringResource = "Preview a Chapter on the Charm"
    static let description = IntentDescription("Shows a chapter on the charm now, as a preview. It doesn't change which day it is.")
    @Parameter(title: "Chapter") var chapter: ChapterEntity
    static var parameterSummary: some ParameterSummary { Summary("Preview \(\.$chapter) on the charm") }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let s = try await CharmActions.run(.chapter(chapter.id), done: "The charm is showing \(chapter.title).")
        return .result(dialog: "\(s)")
    }
}

// MARK: changing the story's progress (each asks first)

struct UnlockMissionIntent: AppIntent {
    static let title: LocalizedStringResource = "Unlock a Mission on the Charm"
    static let description = IntentDescription("Opens a chapter that waits for you (an event chapter). The charm remembers it.")
    @Parameter(title: "Mission") var mission: MissionEntity
    static var parameterSummary: some ParameterSummary { Summary("Unlock \(\.$mission) on the charm") }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        try await requestConfirmation(result: .result(dialog: "Unlock \(mission.title) on the charm now?"))
        let s = try await CharmActions.run(.unlock(mission.id), done: "\(mission.title) is unlocked.")
        return .result(dialog: "\(s)")
    }
}

struct OpenDoorIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Today's Door on the Charm"
    static let description = IntentDescription("Opens the morning door for your child, as if the magic word was said.")

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        try await requestConfirmation(result: .result(dialog: "Open today's door on the charm?"))
        let ble = AppModel.shared.ble
        let ours = try await CharmActions.connect(ble)
        defer { if ours { ble.disconnect() } }
        let s: String
        switch try await ble.request(.doorOpen) {
        case .ok(_, let p) where p.contains("already"): s = "Today's door was already open."
        case .ok(_, let p) where p.contains("none"): s = "This story has no door today."
        case .ok: s = "The door is open."
        case .err(_, let why): s = "The charm said no\(why.isEmpty ? "" : ": \(why)")."
        }
        return .result(dialog: "\(s)")
    }
}

struct PinChapterIntent: AppIntent {
    static let title: LocalizedStringResource = "Pin a Chapter on the Charm"
    static let description = IntentDescription("Makes one chapter today's story until you unpin it. Leave the chapter empty to go back to the calendar.")
    @Parameter(title: "Chapter") var chapter: ChapterEntity?
    static var parameterSummary: some ParameterSummary { Summary("Pin \(\.$chapter) on the charm") }

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let s: String
        if let c = chapter {
            try await requestConfirmation(result: .result(dialog: "Make \(c.title) today's story until you unpin it?"))
            s = try await CharmActions.run(.pin(c.id), done: "\(c.title) is today's story now.")
        } else {
            s = try await CharmActions.run(.pinOff, done: "The charm is back on the calendar.")
        }
        return .result(dialog: "\(s)")
    }
}

// MARK: a story from an assistant

struct AddStoryIntent: AppIntent {
    static let title: LocalizedStringResource = "Add Charm Story"
    static let description = IntentDescription("Adds a story in the Charm Story format (for example from Ask Claude) to Charm Studio and opens it, ready to build and send.")
    static let openAppWhenRun = true
    @Parameter(title: "Story", description: "The story text, or a reply that holds it in a ```markdown block.", inputOptions: String.IntentInputOptions(multiline: true))
    var story: String

    @MainActor
    func perform() async throws -> some IntentResult & ProvidesDialog {
        let text = Self.storyText(from: story)
        guard text.contains("charm:") else {
            throw $story.needsValueError("That doesn't look like a Charm Story. It should start with --- and charm: 1.")
        }
        let model = AppModel.shared
        let m = model.importText(text, source: "Shortcuts")
        model.tab = .stories
        model.path.append(m)
        return .result(dialog: "Added \(m.title). Build it, then send it to the charm.")
    }

    /// An assistant's reply often wraps the file in a ```markdown block with words around it: keep only the file.
    static func storyText(from reply: String) -> String {
        let t = reply.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let open = t.range(of: "```markdown") ?? t.range(of: "```md") else { return t }
        let rest = t[open.upperBound...].drop { $0 != "\n" }.dropFirst()
        guard let close = rest.range(of: "\n```", options: .backwards) else { return String(rest) }
        return String(rest[..<close.lowerBound])
    }
}

// MARK: Siri phrases and the Shortcuts app's tiles

struct CharmShortcuts: AppShortcutsProvider {
    static var shortcutTileColor: ShortcutTileColor { .purple }

    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: CharmStatusIntent(), phrases: ["Check the charm in \(.applicationName)", "How is the charm in \(.applicationName)"],
                    shortTitle: "Check the Charm", systemImageName: "sparkle")
        AppShortcut(intent: PlaySurpriseIntent(), phrases: ["Play \(\.$surprise) in \(.applicationName)", "Play a surprise in \(.applicationName)"],
                    shortTitle: "Play a Surprise", systemImageName: "sparkles")
        AppShortcut(intent: PetSoundIntent(), phrases: ["Play the elf jingle in \(.applicationName)"],
                    shortTitle: "Elf Jingle", systemImageName: "bell.fill")
        AppShortcut(intent: GoToPlaceIntent(), phrases: ["Go to \(\.$place) in \(.applicationName)"],
                    shortTitle: "Go to a Place", systemImageName: "map")
        AppShortcut(intent: UnlockMissionIntent(), phrases: ["Unlock \(\.$mission) in \(.applicationName)", "Unlock tonight's mission in \(.applicationName)"],
                    shortTitle: "Unlock a Mission", systemImageName: "lock.open")
        AppShortcut(intent: OpenDoorIntent(), phrases: ["Open today's door in \(.applicationName)"],
                    shortTitle: "Open the Door", systemImageName: "door.left.hand.open")
        AppShortcut(intent: PinChapterIntent(), phrases: ["Pin a chapter in \(.applicationName)"],
                    shortTitle: "Pin a Chapter", systemImageName: "pin")
        AppShortcut(intent: AddStoryIntent(), phrases: ["Add a story to \(.applicationName)"],
                    shortTitle: "Add Charm Story", systemImageName: "book")
    }
}
