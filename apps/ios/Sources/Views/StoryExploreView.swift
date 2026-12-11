import SwiftUI
import WebKit

/// The story, playable before it is built or sent: the core's own live preview (the same drawing code the build
/// uses) on the charm's round screen. Tap around the home world, do the farm jobs, play any day or mission.
struct StoryExploreView: View {
    let text: String
    @State private var failed = false

    var body: some View {
        Group {
            if failed { ContentUnavailableView("The preview is missing from the app", systemImage: "eye.slash") }
            else { ExploreWeb(text: text, failed: $failed) }
        }
        .background(Theme.page)
        .navigationTitle("Explore the story").navigationBarTitleDisplayMode(.inline)
    }
}

private struct ExploreWeb: UIViewRepresentable {
    let text: String
    @Binding var failed: Bool

    func makeCoordinator() -> Coordinator { Coordinator(text: text) }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()          // bundled files only; nothing kept, nothing fetched
        let web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = context.coordinator
        web.isOpaque = false
        web.backgroundColor = .clear
        let dir = Bundle.main.resourceURL!.appendingPathComponent("core", isDirectory: true)
        let page = dir.appendingPathComponent("preview.html")
        guard FileManager.default.fileExists(atPath: page.path),
              var parts = URLComponents(url: page, resolvingAgainstBaseURL: false) else {
            DispatchQueue.main.async { failed = true }
            return web
        }
        parts.query = "embed=1"
        #if DEBUG
        print("StoryExplore: [load] page=\(page.lastPathComponent) chars=\(text.count)")
        #endif
        web.loadFileURL(parts.url!, allowingReadAccessTo: dir)
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        let text: String
        init(text: String) { self.text = text }

        func webView(_ web: WKWebView, didFinish navigation: WKNavigation!) {
            // The story goes in as a JSON string, so no character in it can end the script early.
            guard let data = try? JSONEncoder().encode(text), let json = String(data: data, encoding: .utf8) else { return }
            web.evaluateJavaScript("charmPreview.load(\(json))") { _, error in
                #if DEBUG
                print("StoryExplore: [loaded] ok=\(error == nil)")
                #endif
            }
        }
    }
}
