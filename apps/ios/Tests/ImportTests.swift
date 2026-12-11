import XCTest
@testable import Charm_Studio

final class StubProtocol: URLProtocol {
    nonisolated(unsafe) static var type = "text/markdown"
    nonisolated(unsafe) static var status = 200
    nonisolated(unsafe) static var body = Data("---\ncharm: 1\ntitle: Linked\n---\n".utf8)
    override class func canInit(with r: URLRequest) -> Bool { true }
    override class func canonicalRequest(for r: URLRequest) -> URLRequest { r }
    override func startLoading() {
        let r = HTTPURLResponse(url: request.url!, statusCode: Self.status, httpVersion: nil, headerFields: ["Content-Type": Self.type + "; charset=utf-8"])!
        client?.urlProtocol(self, didReceive: r, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: Self.body)
        client?.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}

final class ImportTests: XCTestCase {
    var session: URLSession {
        let c = URLSessionConfiguration.ephemeral; c.protocolClasses = [StubProtocol.self]
        return URLSession(configuration: c)
    }

    func testLinkFetchAcceptsMarkdownAndPlain() async throws {
        for t in ["text/markdown", "text/plain"] {
            StubProtocol.type = t; StubProtocol.status = 200
            let r = try await StoryImporter.fetch("gist.githubusercontent.com/x/raw/story.md", session: session)
            XCTAssertEqual(r.host, "gist.githubusercontent.com")
            XCTAssertTrue(r.text.contains("title: Linked"))
        }
    }

    func testLinkFetchRejectsHTMLAndErrors() async {
        StubProtocol.type = "text/html"; StubProtocol.status = 200
        do { _ = try await StoryImporter.fetch("https://example.com/s", session: session); XCTFail() }
        catch { XCTAssertEqual(error as? ImportError, .notText("text/html")) }
        StubProtocol.type = "text/plain"; StubProtocol.status = 404
        do { _ = try await StoryImporter.fetch("https://example.com/s", session: session); XCTFail() }
        catch { XCTAssertEqual(error as? ImportError, .http(404)) }
    }

    func testNormalizeAndDecode() throws {
        XCTAssertNil(StoryImporter.normalize("ftp://x.y/z"))
        XCTAssertNil(StoryImporter.normalize("  "))
        XCTAssertEqual(StoryImporter.normalize(" example.com/a.md ")?.absoluteString, "https://example.com/a.md")
        XCTAssertEqual(try StoryImporter.decode(Data("\u{FEFF}a\r\nb".utf8)), "a\nb")
        XCTAssertThrowsError(try StoryImporter.decode(Data()))
        XCTAssertThrowsError(try StoryImporter.decode(Data([0xFF, 0xFE, 0x00])))
    }

    func testFileImport() throws {
        let f = T.temp("imp").appendingPathComponent("s.md")
        try T.story.write(to: f, atomically: true, encoding: .utf8)
        XCTAssertEqual(try StoryImporter.text(fromFile: f), T.story)
    }
}
