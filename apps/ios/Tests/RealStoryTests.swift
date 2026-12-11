import XCTest
@testable import Charm_Studio

/// Builds the sample stories in apps/core/stories with the bundled core. Skipped when the bundled core is the stub.
@MainActor
final class RealStoryTests: XCTestCase {
    var coreIsReal: Bool { (try? String(contentsOf: Bundle.main.resourceURL!.appendingPathComponent("core/SOURCE"), encoding: .utf8))?.hasPrefix("real") == true }
    var text: String? { T.env("CHARM_TEST_TOUR").flatMap { try? String(contentsOfFile: $0, encoding: .utf8) } }

    func testTourValidates() async throws {
        try XCTSkipUnless(coreIsReal && text != nil, "needs the real core and CHARM_TEST_TOUR")
        let r = try await CoreHost().validate(text!)
        XCTAssertTrue(r.ok, "\(r.errors)")
        print("RealStoryTests: plan \(String(describing: r.plan)) warnings \(r.warnings.count)")
    }

    func testKitchenBuilds() async throws {   // inline-SVG scenes: canvas must not taint, JPEGs must be baseline
        try XCTSkipUnless(coreIsReal, "needs the real core")
        let path = try XCTUnwrap(T.env("CHARM_TEST_KITCHEN"), "no path")
        let store = StoryStore(root: T.temp("stories"))
        let runner = BuildRunner(core: CoreHost(), store: store, models: ModelManager(root: T.temp("voice")))
        let m = store.add(text: try String(contentsOfFile: path, encoding: .utf8), source: "test")
        await runner.build(m, voice: false)
        guard case .finished(let files, _, _) = runner.state else { return XCTFail("state \(runner.state)") }
        XCTAssertGreaterThan(files, 5)
    }

    func testTourBuildsWithoutVoice() async throws {
        try XCTSkipUnless(coreIsReal && text != nil, "needs the real core and CHARM_TEST_TOUR")
        let store = StoryStore(root: T.temp("stories"))
        let runner = BuildRunner(core: CoreHost(), store: store, models: ModelManager(root: T.temp("voice")))
        let m = store.add(text: text!, source: "test")
        let t0 = Date()
        await runner.build(m, voice: false)
        guard case .finished(let files, let bytes, _) = runner.state else { return XCTFail("state \(runner.state)") }
        print("RealStoryTests: built \(files) files, \(bytes) bytes in \(Date().timeIntervalSince(t0))s")
        XCTAssertGreaterThan(files, 10)
        let pack = try XCTUnwrap(store.pack(m))
        XCTAssertTrue(pack.full)
        for f in pack.files {
            let u = BuildRunner.destination(for: f.path, in: store.buildDir(m))!
            let size = (try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? -1
            XCTAssertEqual(size, f.size, f.path)
        }
        // The phone's own SHA-1 of every file equals the one the core listed.
        let local = PackSender.localFiles(store.buildDir(m))
        for f in pack.files where f.sha1 != nil { XCTAssertEqual(local[f.path]?.sha1, f.sha1, f.path) }
        // Send it to the mock charm too when one is running.
        if T.mockStore != nil {
            let plan = try await SendRunner.run(buildDir: store.buildDir(m), full: true, client: T.charm())
            XCTAssertEqual(plan.send.count, pack.files.count)
            let again = try await SendRunner.run(buildDir: store.buildDir(m), full: true, client: T.charm())
            XCTAssertEqual(again.send.count, 0)
        }
        let events = LiveEvents(storyJSON: try Data(contentsOf: store.buildDir(m).appendingPathComponent("story.json")))
        XCTAssertFalse(events.isEmpty)
    }
}
