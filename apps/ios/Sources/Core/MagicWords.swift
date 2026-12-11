import Foundation

/// One dated chapter and its magic word, from the core's `validate` (contract §2j).
struct StoryDay: Equatable, Identifiable, Hashable {
    var id: String
    var title: String
    var date: String      // YYYY-MM-DD
    var word: String
}

/// Which days the word was given: one small record per story, kept on this phone only (UserDefaults, no iCloud).
@MainActor final class MagicLog: ObservableObject {
    @Published private(set) var given: [String: Bool] = [:]   // date -> given
    private let key: String
    private let defaults: UserDefaults

    init(storyID: String, defaults: UserDefaults = .standard) {
        key = "magicWords.given." + storyID
        self.defaults = defaults
        given = (defaults.dictionary(forKey: key) as? [String: Bool]) ?? [:]
    }

    func isGiven(_ date: String) -> Bool { given[date] != nil }
    func toggle(_ date: String) {
        if given[date] != nil { given[date] = nil } else { given[date] = true }
        defaults.set(given, forKey: key)
        #if DEBUG
        print("CharmStudio: [MagicLog] date=\(date) given=\(given[date] != nil) total=\(given.count)")
        #endif
    }

    /// Today's date as the charm counts it (local calendar day).
    static func today(_ now: Date = Date(), calendar: Calendar = .current) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: now)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
}
