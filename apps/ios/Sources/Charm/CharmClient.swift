import Foundation

enum CharmError: LocalizedError, Equatable {
    case unreachable(String), wrongPIN, rejected(String), noSpace(need: Int, free: Int), cancelled, badInfo
    var errorDescription: String? {
        switch self {
        case .unreachable: return "Can't reach the charm. Is Update open on its screen, and are you on the same Wi-Fi?"
        case .wrongPIN: return "The charm did not accept that PIN."
        case .rejected(let r): return "The charm refused it (\(r))."
        case .noSpace(let need, let free):
            return "The charm has \(free / 1024) KB free and this needs \(need / 1024) KB. Remove an older story first."
        case .cancelled: return "Cancelled."
        case .badInfo: return "The charm answered, but not like a charm."
        }
    }
}

struct CharmInfo: Equatable {
    var built: String
    var used: Int
    var total: Int
    var free: Int { max(0, total - used) }
}

/// The charm's Wi-Fi update API (StoryPin/net.cpp): /info /manifest /file /delete /clock /firmware, all with ?pin=.
struct CharmClient {
    var host: String       // "storypin.local", "192.168.1.20", or "127.0.0.1:8081"
    var pin: String
    var session: URLSession = .shared

    func url(_ route: String, _ query: [String: String] = [:]) -> URL? {
        var c = URLComponents(string: "http://\(host)")
        c?.path = route
        c?.queryItems = (query.sorted { $0.key < $1.key } + [("pin", pin)]).map { URLQueryItem(name: $0.0, value: $0.1) }
        return c?.url
    }

    private func check(_ resp: URLResponse) throws {
        guard let h = resp as? HTTPURLResponse else { throw CharmError.badInfo }
        if h.statusCode == 403 { throw CharmError.wrongPIN }
        guard h.statusCode == 200 else { throw CharmError.rejected("HTTP \(h.statusCode)") }
    }

    private func run(_ req: URLRequest, upload: URL? = nil) async throws -> Data {
        do {
            let (data, resp): (Data, URLResponse)
            if let f = upload { (data, resp) = try await session.upload(for: req, fromFile: f) }
            else { (data, resp) = try await session.data(for: req) }
            try check(resp)
            return data
        } catch let e as CharmError { throw e }
        catch let e as URLError where e.code == .cancelled { throw CharmError.cancelled }
        catch { throw CharmError.unreachable(error.localizedDescription) }
    }

    private func get(_ route: String) async throws -> Data {
        guard let u = url(route) else { throw CharmError.unreachable("bad address") }
        var r = URLRequest(url: u); r.timeoutInterval = 15
        return try await run(r)
    }

    private func post(_ route: String, _ q: [String: String]) async throws {
        guard let u = url(route, q) else { throw CharmError.unreachable("bad address") }
        var r = URLRequest(url: u); r.httpMethod = "POST"; r.httpBody = Data(); r.timeoutInterval = 15
        _ = try await run(r)
    }

    func info() async throws -> CharmInfo {
        let d = try await get("/info")
        guard let o = try JSONSerialization.jsonObject(with: d) as? [String: Any],
              let used = (o["used"] as? NSNumber)?.intValue, let total = (o["total"] as? NSNumber)?.intValue
        else { throw CharmError.badInfo }
        return CharmInfo(built: o["built"] as? String ?? "", used: used, total: total)
    }

    /// path -> sha1, from /manifest ("<path> <sha1>" per line).
    func manifest() async throws -> [String: String] {
        let text = String(decoding: try await get("/manifest"), as: UTF8.self)
        var m: [String: String] = [:]
        for line in text.split(separator: "\n") {
            let p = line.split(separator: " ", maxSplits: 1).map(String.init)
            if p.count == 2 { m[p[0]] = p[1].trimmingCharacters(in: .whitespaces) }
        }
        return m
    }

    func delete(_ path: String) async throws { try await post("/delete", ["path": path]) }

    func clock(now: Date = Date(), zone: TimeZone = .current) async throws {
        try await post("/clock", ["t": String(Int(now.timeIntervalSince1970)), "off": String(zone.secondsFromGMT(for: now))])
    }

    /// multipart/form-data with one file field "f", as `curl -F f=@file` sends it.
    func upload(_ route: String, file: URL, query: [String: String] = [:]) async throws {
        guard let u = url(route, query) else { throw CharmError.unreachable("bad address") }
        let boundary = "charm-" + UUID().uuidString
        let body = FileManager.default.temporaryDirectory.appendingPathComponent("up-" + UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: body) }
        FileManager.default.createFile(atPath: body.path, contents: nil)
        let out = try FileHandle(forWritingTo: body)
        try out.write(contentsOf: Data("--\(boundary)\r\nContent-Disposition: form-data; name=\"f\"; filename=\"\(file.lastPathComponent)\"\r\nContent-Type: application/octet-stream\r\n\r\n".utf8))
        let src = try FileHandle(forReadingFrom: file)
        while let d = try src.read(upToCount: 1 << 20), !d.isEmpty { try out.write(contentsOf: d) }
        try src.close()
        try out.write(contentsOf: Data("\r\n--\(boundary)--\r\n".utf8))
        try out.close()
        var r = URLRequest(url: u); r.httpMethod = "POST"; r.timeoutInterval = 600
        r.setValue("multipart/form-data; boundary=\(boundary)", forHTTPHeaderField: "Content-Type")
        _ = try await run(r, upload: body)
    }
}
