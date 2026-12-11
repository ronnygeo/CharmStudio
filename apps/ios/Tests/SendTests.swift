import XCTest
@testable import Charm_Studio

/// Needs `mock_charm.py --port 8081 --pin 123456 --store <dir>` running (Scripts/run-tests.sh does that).
final class SendTests: XCTestCase {
    var store: URL { URL(fileURLWithPath: T.mockStore ?? "/nonexistent") }

    override func setUpWithError() throws {
        try XCTSkipIf(T.mockStore == nil, "no mock charm (run Scripts/run-tests.sh)")
        // Start each test from an empty charm.
        for f in (try? FileManager.default.contentsOfDirectory(at: store, includingPropertiesForKeys: nil)) ?? [] { try? FileManager.default.removeItem(at: f) }
    }

    func files(_ extra: [String: String] = [:]) -> [String: String] {
        ["story.json": "{\"charm\":1}", "c/c01/scene.spv": "SPV1....", "c/c01/v1.spa": "SPA1....", "pl/home.spv": "home"].merging(extra) { $1 }
    }

    func storeHas(_ p: String) -> Bool { FileManager.default.fileExists(atPath: store.appendingPathComponent(p).path) }

    func testInfoAndWrongPIN() async throws {
        let info = try await T.charm().info()
        XCTAssertGreaterThan(info.total, 1_000_000)
        do { _ = try await T.charm(pin: "000000").info(); XCTFail("wrong PIN accepted") }
        catch { XCTAssertEqual(error as? CharmError, .wrongPIN) }
        do { try await SendRunner.run(buildDir: T.buildDir(files()), full: true, client: T.charm(pin: "999999")); XCTFail() }
        catch { XCTAssertEqual(error as? CharmError, .wrongPIN) }
        XCTAssertFalse(storeHas("story.json"))
    }

    func testUnreachableCharm() async {
        let c = CharmClient(host: "127.0.0.1:1", pin: "123456")
        do { _ = try await c.info(); XCTFail() } catch { if case .unreachable? = error as? CharmError {} else { XCTFail("\(error)") } }
    }

    func testFullSendThenResendNothingThenOneChange() async throws {
        let dir = T.buildDir(files())
        let first = try await SendRunner.run(buildDir: dir, full: true, client: T.charm())
        XCTAssertEqual(first.send.count, 4)
        for p in ["story.json", "c/c01/scene.spv", "c/c01/v1.spa", "pl/home.spv", "manifest.txt"] { XCTAssertTrue(storeHas(p), p) }
        XCTAssertEqual(try Data(contentsOf: store.appendingPathComponent("c/c01/scene.spv")), Data("SPV1....".utf8))
        let manifest = try String(contentsOf: store.appendingPathComponent("manifest.txt"), encoding: .utf8)
        XCTAssertEqual(manifest.split(separator: "\n").count, 4)
        XCTAssertTrue(manifest.contains("/story.json "))

        // Resend with nothing changed: no file travels.
        let second = try await SendRunner.run(buildDir: dir, full: true, client: T.charm())
        XCTAssertEqual(second.send, []); XCTAssertEqual(second.same, 4); XCTAssertEqual(second.gone, [])

        // One file changes: only it travels.
        try "home changed".write(to: dir.appendingPathComponent("pl/home.spv"), atomically: true, encoding: .utf8)
        let third = try await SendRunner.run(buildDir: dir, full: true, client: T.charm())
        XCTAssertEqual(third.send, ["/pl/home.spv"])
        XCTAssertEqual(try String(contentsOf: store.appendingPathComponent("pl/home.spv"), encoding: .utf8), "home changed")
    }

    func testFullPackDeletesExtrasPartialDoesNot() async throws {
        _ = try await SendRunner.run(buildDir: T.buildDir(files(["old/gone.spv": "x"])), full: true, client: T.charm())
        XCTAssertTrue(storeHas("old/gone.spv"))
        // A partial pack with one file: nothing is removed, the manifest keeps the old entries.
        let part = try await SendRunner.run(buildDir: T.buildDir(["fx/dragon.spv": "d"]), full: false, client: T.charm())
        XCTAssertEqual(part.gone, [])
        XCTAssertTrue(storeHas("old/gone.spv")); XCTAssertTrue(storeHas("fx/dragon.spv"))
        let m = try String(contentsOf: store.appendingPathComponent("manifest.txt"), encoding: .utf8)
        XCTAssertTrue(m.contains("/old/gone.spv ") && m.contains("/fx/dragon.spv ") && m.contains("/story.json "))
        // A full pack without them removes both.
        let full = try await SendRunner.run(buildDir: T.buildDir(files()), full: true, client: T.charm())
        XCTAssertEqual(Set(full.gone), ["/old/gone.spv", "/fx/dragon.spv"])
        XCTAssertFalse(storeHas("old/gone.spv")); XCTAssertFalse(storeHas("fx/dragon.spv"))
    }

    func testClockAndCancel() async throws {
        try await T.charm().clock(now: Date(timeIntervalSince1970: 1_800_000_000), zone: TimeZone(secondsFromGMT: -18000)!)
        let task = Task { try await SendRunner.run(buildDir: T.buildDir(files()), full: true, client: T.charm()) }
        task.cancel()
        do { _ = try await task.value; XCTFail("cancelled send finished") } catch {}
        XCTAssertFalse(storeHas("manifest.txt"), "a cancelled send never writes the manifest")
    }

    func testFirmwareUploadAcceptedWithMagicOnly() async throws {
        let ok = T.temp("fw").appendingPathComponent("a.bin"); try Data([0xE9, 1, 2, 3]).write(to: ok)
        try await T.charm().upload("/firmware", file: ok)
        let bad = T.temp("fw").appendingPathComponent("b.bin"); try Data([0x7F, 1, 2, 3]).write(to: bad)
        do { try await T.charm().upload("/firmware", file: bad); XCTFail() } catch { XCTAssertEqual(error as? CharmError, .rejected("HTTP 500")) }
        do { try await T.charm(pin: "1").upload("/firmware", file: ok); XCTFail() } catch { XCTAssertEqual(error as? CharmError, .wrongPIN) }
    }

    func testSpaceCheckIsPureAndPlanIsRight() throws {
        let local = PackSender.localFiles(T.buildDir(["a": String(repeating: "x", count: 10_000), "b": "y"]))
        let plan = PackSender.plan(local: local, there: ["/b": local["/b"]!.sha1, "/z": "dead"], full: true)
        XCTAssertEqual(plan.send, ["/a"]); XCTAssertEqual(plan.gone, ["/z"]); XCTAssertEqual(plan.same, 1)
        XCTAssertEqual(plan.newBytes, 12_288)
        XCTAssertNoThrow(try PackSender.ensureSpace(plan, free: 1_000_000))
        XCTAssertThrowsError(try PackSender.ensureSpace(plan, free: 12_288)) { XCTAssertEqual($0 as? CharmError, .noSpace(need: 12_288 + 65_536, free: 12_288)) }
    }
}
