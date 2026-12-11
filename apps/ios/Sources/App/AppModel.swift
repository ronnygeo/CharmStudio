import Foundation
import SwiftUI

/// The app's one root object. Everything stays on the phone.
@MainActor
final class AppModel: ObservableObject {
    /// The one the app shows; App Intents (Siri, Shortcuts) use the same, so they share its Bluetooth link.
    static let shared = AppModel()

    enum Tab: Int { case stories, charm, live, guide }

    let store: StoryStore
    let models: ModelManager
    let core: CoreHost
    let builder: BuildRunner
    let sender = SendRunner()
    let ble = CharmBLE()
    let transfer = Transfer()

    @Published var tab: Tab = .stories
    @Published var selected: String?              // story id picked for sending and Live
    @Published var host: String { didSet { UserDefaults.standard.set(host, forKey: "charm.host") } }
    @Published var advanced: Bool { didSet { UserDefaults.standard.set(advanced, forKey: "charm.advanced") } }
    @Published var pin = ""                       // never stored
    @Published var path = NavigationPath()
    @Published var importError: String?

    init(store: StoryStore? = nil, models: ModelManager? = nil) {
        let s = store ?? StoryStore(); let m = models ?? ModelManager()
        self.store = s; self.models = m
        core = CoreHost()
        builder = BuildRunner(core: core, store: s, models: m)
        host = UserDefaults.standard.string(forKey: "charm.host") ?? "storypin.local"
        advanced = UserDefaults.standard.bool(forKey: "charm.advanced")
    }

    var selectedStory: StoryMeta? { store.stories.first { $0.id == selected } ?? store.stories.first }

    /// Set only when the parent chose to type an address and PIN.
    var advancedClient: CharmClient? { advanced ? client : nil }

    var client: CharmClient { CharmClient(host: host.trimmingCharacters(in: .whitespaces), pin: pin.trimmingCharacters(in: .whitespaces)) }

    /// Fills address and PIN from the charm's status once the parent opened update mode over Bluetooth.
    func adoptStatus() {
        if let s = ble.status, let ip = s.ip, !ip.isEmpty { host = ip; if let p = s.pin { pin = p } }
    }

    func liveEvents() -> LiveEvents {
        guard let s = selectedStory, let d = try? Data(contentsOf: store.buildDir(s).appendingPathComponent("story.json")) else { return LiveEvents() }
        return LiveEvents(storyJSON: d)
    }

    // MARK: import

    @discardableResult
    func importText(_ text: String, source: String) -> StoryMeta {
        let m = store.add(text: text, source: source)
        selected = m.id
        return m
    }

    func importFile(_ url: URL) {
        do {
            let t = try StoryImporter.text(fromFile: url)
            path.append(importText(t, source: "Files"))
            tab = .stories
        } catch { importError = error.localizedDescription }
    }

    func importLink(_ link: String) async throws {
        let r = try await StoryImporter.fetch(link)
        path.append(importText(r.text, source: r.host))
    }
}
