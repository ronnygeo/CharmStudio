import Foundation

/// Launch arguments for screenshots and tests: `-demo` seeds a story, `-tab live|charm`. Debug builds only.
enum Demo {
    @MainActor static func applyLaunchArguments(_ model: AppModel) {
        #if DEBUG
        let args = ProcessInfo.processInfo.arguments
        if args.contains("-demo"), model.store.stories.isEmpty {
            let text = (Bundle.main.url(forResource: "demo-story", withExtension: "md")).flatMap { try? String(contentsOf: $0, encoding: .utf8) } ?? ""
            if !text.isEmpty { model.importText(text, source: "claude.ai") }
        }
        if args.contains("-bledemo") { model.ble.loadDemo() }
        if let i = args.firstIndex(of: "-tab"), i + 1 < args.count {
            model.tab = ["charm": .charm, "live": .live][args[i + 1]] ?? .stories
        }
        if let i = args.firstIndex(of: "-open"), i + 1 < args.count, let s = model.store.stories.first, args[i + 1] == "first" { model.path.append(s) }
        #endif
    }
}
