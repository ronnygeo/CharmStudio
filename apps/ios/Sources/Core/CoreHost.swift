import Foundation
import UIKit
import WebKit

enum CoreError: LocalizedError {
    case notLoaded, missingBundle, badAnswer
    var errorDescription: String? {
        switch self {
        case .notLoaded: return "The studio core did not start."
        case .missingBundle: return "The studio core is missing from the app."
        case .badAnswer: return "The studio core gave an answer the app cannot read."
        }
    }
}

/// Hosts the studio core (JavaScript) in a hidden WKWebView, loaded from bundled files only. Contract section 4.
@MainActor
final class CoreHost: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    private let web: WKWebView
    private var loadWaiters: [CheckedContinuation<Void, Error>] = []
    private var loaded = false
    private var loadError: Error?
    /// Every message the core posts lands here.
    var onMessage: ((CoreMessage) -> Void)?
    /// Raw strings too, for tests.
    var onRaw: ((String) -> Void)?
    let directory: URL

    /// `directory` holds index.html + charm-core.js; defaults to the bundled copy.
    init(directory: URL? = nil) {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .nonPersistent()
        let ucc = WKUserContentController()
        // The core posts through window.charmNative.post; define it if the core did not.
        ucc.addUserScript(WKUserScript(source: """
            if (!window.charmNative) { window.charmNative = { post: function (s) { window.webkit.messageHandlers.charm.postMessage(s); } }; }
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        cfg.userContentController = ucc
        web = WKWebView(frame: CGRect(x: 0, y: 0, width: 2, height: 2), configuration: cfg)
        self.directory = directory ?? Bundle.main.resourceURL!.appendingPathComponent("core", isDirectory: true)
        super.init()
        ucc.add(WeakHandler(self), name: "charm")
        web.navigationDelegate = self
        web.alpha = 0.01   // not isHidden: WebKit would stop animation frames
        web.isUserInteractionEnabled = false
        web.isInspectable = true
    }

    /// Loads the page once; later calls return at once.
    func load() async throws {
        if loaded { return }
        if let e = loadError { throw e }
        let index = directory.appendingPathComponent("index.html")
        guard FileManager.default.fileExists(atPath: index.path) else { throw CoreError.missingBundle }
        if web.superview == nil, let win = UIApplication.shared.connectedScenes
            .compactMap({ ($0 as? UIWindowScene)?.windows.first }).first {
            win.addSubview(web)   // attached but hidden, so WebKit does not throttle it
        }
        #if DEBUG
        print("CoreHost: [load] dir=\(directory.path) attached=\(web.superview != nil)")
        #endif
        if web.url == nil { web.loadFileURL(index, allowingReadAccessTo: directory) }
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            if loaded { c.resume() } else if let e = loadError { c.resume(throwing: e) } else { loadWaiters.append(c) }
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = true
        #if DEBUG
        print("CoreHost: [didFinish] \(webView.url?.lastPathComponent ?? "?")")
        #endif
        loadWaiters.forEach { $0.resume() }; loadWaiters = []
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { fail(error) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { fail(error) }
    private func fail(_ e: Error) {
        loadError = e
        loadWaiters.forEach { $0.resume(throwing: e) }; loadWaiters = []
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard let s = m.body as? String else { return }
        onRaw?(s)
        #if DEBUG
        if !s.hasPrefix("{\"type\":\"file\"") { print("CoreHost: [message] \(s.prefix(160))") }
        #endif
        if let msg = CoreMessage.parse(s) { onMessage?(msg) }
    }

    // MARK: calls

    /// Calls window.charmCore.<method>(arg) and returns its JSON answer.
    private func call(_ method: String, _ arg: [String: Any]) async throws -> [String: Any] {
        try await load()
        let js = """
            const r = await window.charmCore.\(method)(arg);
            return JSON.stringify(r === undefined ? {} : (typeof r === 'object' && r !== null ? r : { value: r }));
            """
        let out = try await web.callAsyncJavaScript(js, arguments: ["arg": arg], contentWorld: .page)
        guard let s = out as? String, let d = s.data(using: .utf8),
              let o = try JSONSerialization.jsonObject(with: d) as? [String: Any] else { throw CoreError.badAnswer }
        return o
    }

    func validate(_ story: String) async throws -> ValidationResult {
        ValidationResult(json: try await call("validate", ["story": story]))
    }

    func build(_ story: String, voice: Bool) async throws {
        _ = try await call("build", ["story": story, "voice": voice])
    }

    func voiceResult(id: String, sampleRate: Int, pcm16: Data) async throws {
        _ = try await call("voiceResult", ["id": id, "sampleRate": sampleRate, "pcm16": pcm16.base64EncodedString()])
    }

    /// sherpa-onnx failed on a line: the core keeps that line silent and goes on.
    func voiceFailed(id: String, reason: String) async throws {
        _ = try await call("voiceResult", ["id": id, "error": reason])
    }

    func cancel() async { _ = try? await call("cancel", [:]) }
}

/// WKUserContentController retains its handlers; this keeps CoreHost from being retained by it.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: WKScriptMessageHandler?
    init(_ t: WKScriptMessageHandler) { target = t }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        target?.userContentController(c, didReceive: m)
    }
}
