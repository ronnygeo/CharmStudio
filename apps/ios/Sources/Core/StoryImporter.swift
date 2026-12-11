import Foundation

enum ImportError: LocalizedError, Equatable {
    case badURL, http(Int), notText(String), unreadable, tooLarge, empty
    var errorDescription: String? {
        switch self {
        case .badURL: return "That is not a web address."
        case .http(let c): return "The link answered with error \(c)."
        case .notText(let t): return "The link gave \(t), not a Markdown or text story."
        case .unreadable: return "That file is not readable text."
        case .tooLarge: return "That is too large to be a story (over 16 MB)."
        case .empty: return "That is empty."
        }
    }
}

/// Reads a story from a file, pasted text, or a link. The only network use is the link the parent gave.
enum StoryImporter {
    /// A photo story carries its pictures inside the file (several MB), so the limit is far above plain text.
    static let maxBytes = 16 * 1024 * 1024
    static let textTypes = ["text/markdown", "text/plain", "text/x-markdown"]

    static func text(fromFile url: URL) throws -> String {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        let data = try Data(contentsOf: url)
        return try decode(data)
    }

    static func decode(_ data: Data) throws -> String {
        if data.isEmpty { throw ImportError.empty }
        if data.count > maxBytes { throw ImportError.tooLarge }
        guard let s = String(data: data, encoding: .utf8) else { throw ImportError.unreadable }
        let t = s.hasPrefix("\u{FEFF}") ? String(s.dropFirst()) : s
        return t.replacingOccurrences(of: "\r\n", with: "\n")
    }

    /// Accepts http(s) only; adds https when the parent typed a bare host.
    static func normalize(_ s: String) -> URL? {
        var t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        if !t.contains("://") { t = "https://" + t }
        guard let u = URL(string: t), let scheme = u.scheme?.lowercased(), ["http", "https"].contains(scheme),
              let host = u.host, !host.isEmpty else { return nil }
        return u
    }

    static func fetch(_ link: String, session: URLSession = .shared) async throws -> (text: String, host: String) {
        guard let url = normalize(link) else { throw ImportError.badURL }
        var req = URLRequest(url: url, timeoutInterval: 20)
        req.setValue("text/markdown, text/plain;q=0.9", forHTTPHeaderField: "Accept")
        let (data, resp) = try await session.data(for: req)
        if let h = resp as? HTTPURLResponse {
            guard (200..<300).contains(h.statusCode) else { throw ImportError.http(h.statusCode) }
            let ct = (h.value(forHTTPHeaderField: "Content-Type") ?? "").lowercased()
            let base = ct.split(separator: ";").first.map { String($0).trimmingCharacters(in: .whitespaces) } ?? ""
            if !base.isEmpty, !textTypes.contains(base) { throw ImportError.notText(base) }
        }
        return (try decode(data), url.host ?? "link")
    }
}
