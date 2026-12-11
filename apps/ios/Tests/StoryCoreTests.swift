import XCTest
import Compression
@testable import Charm_Studio

/// The story round trip through the real WKWebView hosting whichever core is bundled (stub or apps/core/dist).
@MainActor
final class StoryCoreTests: XCTestCase {
    func testValidStoryValidates() async throws {
        let core = CoreHost()
        let r = try await core.validate(T.story)
        XCTAssertTrue(r.ok, "errors: \(r.errors)")
        XCTAssertGreaterThanOrEqual(r.plan?.chapters ?? 0, 3)
    }

    func testBrokenStoryReportsLines() async throws {
        let core = CoreHost()
        let long = String(repeating: "word ", count: 20)
        let bad = T.story.replacingOccurrences(of: "- Pip sniffs. Pip wants to go and look.", with: "- " + long)
        let r = try await core.validate(bad)
        XCTAssertFalse(r.ok)
        let line = (bad.components(separatedBy: "\n").firstIndex { $0.contains(long) } ?? -1) + 1
        XCTAssertTrue(r.errors.contains { $0.line == line }, "wanted line \(line) in \(r.errors)")
    }

    func testNoFrontMatterIsAnError() async throws {
        let r = try await CoreHost().validate("## Chapter: Lonely\nwhen: 2026-12-01\n")
        XCTAssertFalse(r.ok)
        XCTAssertFalse(r.errors.isEmpty)
    }

    func testCoreMessagesParse() {
        XCTAssertEqual(CoreMessage.parse(#"{"type":"progress","phase":"render","done":3,"total":9}"#), .progress(phase: "render", done: 3, total: 9))
        XCTAssertEqual(CoreMessage.parse(#"{"type":"voice","id":"c/c01/v0","text":"Hi","voice":"bm_george"}"#), .voice(id: "c/c01/v0", text: "Hi", voice: "bm_george"))
        XCTAssertEqual(CoreMessage.parse(#"{"type":"voice","id":"c/c04/a1-v3~0","text":"Mmm.","voice":"af_bella","speed":0.65}"#),
                       .voice(id: "c/c04/a1-v3~0", text: "Mmm.", voice: "af_bella", speed: 0.65))   // a cast voice's own speed
        XCTAssertEqual(CoreMessage.parse(#"{"type":"file","path":"/a.txt","b64":"aGk="}"#), .file(path: "/a.txt", data: Data("hi".utf8)))
        XCTAssertEqual(CoreMessage.parse(#"{"type":"error","message":"nope"}"#), .error("nope"))
        if case .done(let p, let silent)? = CoreMessage.parse(#"{"type":"done","pack":{"format":1,"name":"n","full":false,"files":[{"path":"/a","sha1":"x","size":2}]},"silent":["c/c01/v1"]}"#) {
            XCTAssertEqual(silent, ["c/c01/v1"]); XCTAssertFalse(p.full); XCTAssertEqual(p.files.first?.path, "/a")
        } else { XCTFail("done did not parse") }
        XCTAssertNil(CoreMessage.parse("not json"))
    }

    func testBridgeRefusesPathsOutsideTheFolder() {
        let d = URL(fileURLWithPath: "/tmp/x")
        XCTAssertNotNil(BuildRunner.destination(for: "/c/c01/scene.spv", in: d))
        XCTAssertNil(BuildRunner.destination(for: "/c/../../etc/passwd", in: d))
        XCTAssertNil(BuildRunner.destination(for: "relative/path", in: d))
    }

    // §2j: the morning door. the Magic words card reads `door` and `days`; "Open the door" is `door open`.
    func testValidationReadsTheMagicWordDays() {
        let r = ValidationResult(json: ["ok": true, "door": true, "days": [
            ["id": "c08", "title": "The Lost Mitten", "date": "2026-12-05", "word": "red mitten"],
            ["id": "c01", "title": "No word", "date": "2026-11-28"]]])
        XCTAssertTrue(r.door)
        XCTAssertEqual(r.days, [StoryDay(id: "c08", title: "The Lost Mitten", date: "2026-12-05", word: "red mitten"),
                                StoryDay(id: "c01", title: "No word", date: "2026-11-28", word: "")])
        XCTAssertFalse(ValidationResult(json: ["ok": true]).door)
    }

    func testDoorOpenCommandLine() {
        XCTAssertEqual(CharmCommand.doorOpen.line, "door open")
        XCTAssertEqual(CharmCommand.doorOpen.name, "door")
    }

    @MainActor func testMagicLogKeepsGivenDaysPerStory() {
        let d = UserDefaults(suiteName: "magic-log-test")!; d.removePersistentDomain(forName: "magic-log-test")
        let a = MagicLog(storyID: "winter-hunt", defaults: d)
        a.toggle("2026-12-05")
        XCTAssertTrue(MagicLog(storyID: "winter-hunt", defaults: d).isGiven("2026-12-05"))
        XCTAssertFalse(MagicLog(storyID: "other", defaults: d).isGiven("2026-12-05"))
        a.toggle("2026-12-05"); XCTAssertFalse(a.isGiven("2026-12-05"))
        var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "America/New_York")!
        XCTAssertEqual(MagicLog.today(Date(timeIntervalSince1970: 1_796_000_000), calendar: c), "2026-11-29")   // 19:53 New York time
    }

    // Contract section 3: the stats for the card, read leniently (all optional).
    func testStatusReadsTheStats() {
        let s = CharmStatus(json: Data(#"{"bat":81,"usb":1,"mv":4158,"chg":1,"tc":34,"found":12,"up":42}"#.utf8))!
        XCTAssertEqual([s.mv, s.chg, s.tc, s.found, s.up], [4158, 1, 34, 12, 42])
        let compact = CharmStatus(json: Data(#"{"bat":81,"uk":27000,"tk":28544}"#.utf8))!   // storage in KB
        XCTAssertEqual([compact.used, compact.total], [27000 * 1024, 28544 * 1024])
        let old = CharmStatus(json: Data(#"{"bat":81}"#.utf8))!
        XCTAssertNil(old.mv); XCTAssertNil(old.chg)
    }

    @MainActor func testBatteryLogSamplesAndDrain() {
        let d = UserDefaults(suiteName: "battery-log-test")!; d.removePersistentDomain(forName: "battery-log-test")
        let log = BatteryLog(defaults: d), t0 = Date(timeIntervalSince1970: 1_800_000_000)
        func st(_ b: Int, _ usb: Bool) -> CharmStatus { CharmStatus(json: Data("{\"bat\":\(b),\"usb\":\(usb ? 1 : 0)}".utf8))! }
        log.record(st(90, false), at: t0)
        log.record(st(90, false), at: t0.addingTimeInterval(60))        // same level within 5 min: not kept
        log.record(st(85, false), at: t0.addingTimeInterval(3600))      // a change: kept
        XCTAssertEqual(log.samples.map(\.bat), [90, 85])
        XCTAssertEqual(log.drainPerHour(now: t0.addingTimeInterval(3600))!, -5, accuracy: 0.01)
        XCTAssertEqual(BatteryLog(defaults: d).samples.count, 2)        // kept on the phone
    }

    // The story preview: pin commands, and frames read from SPV clips, plain or packed (contract 2f).
    func testPinCommandLines() {
        XCTAssertEqual(CharmCommand.pin("c05").line, "pin c05")
        XCTAssertEqual(CharmCommand.pinOff.line, "pin off")
        XCTAssertEqual(CharmCommand.pinQuery.line, "pin ?")
        XCTAssertEqual(CharmReply("ok pin c05"), .ok("pin", payload: "c05"))
    }

    private func spv(_ frames: [Data]) -> Data {
        var d = Data("SPV1".utf8); func u16(_ v: Int) { d.append(UInt8(v & 255)); d.append(UInt8(v >> 8)) }
        func u32(_ v: Int) { for k in 0..<4 { d.append(UInt8((v >> (8 * k)) & 255)) } }
        u16(466); u16(284); u16(10); u16(0); u32(frames.count)
        var off = 16 + 4 * (frames.count + 1)
        for f in frames { u32(off); off += f.count }; u32(off)
        frames.forEach { d.append($0) }; return d
    }
    private func packed(_ raw: Data) -> Data {
        var out = Data(count: raw.count + 1024)
        let n = out.withUnsafeMutableBytes { dst in raw.withUnsafeBytes { src in
            compression_encode_buffer(dst.bindMemory(to: UInt8.self).baseAddress!, raw.count + 1024, src.bindMemory(to: UInt8.self).baseAddress!, raw.count, nil, COMPRESSION_ZLIB) } }
        var p = Data("EQZ1".utf8); for k in 0..<4 { p.append(UInt8((raw.count >> (8 * k)) & 255)) }
        return p + out.prefix(n)
    }

    func testFramesFromPlainAndPackedClips() {
        let frames = (0..<5).map { Data(repeating: UInt8($0 + 1), count: 100 + $0) }
        let clip = spv(frames)
        XCTAssertEqual(StoryFrames.frame(clip, at: 0.5), frames[2])
        XCTAssertEqual(StoryFrames.frame(clip, at: 0), frames[0])
        XCTAssertEqual(StoryFrames.frame(packed(clip), at: 0.5), frames[2])
        XCTAssertNil(StoryFrames.frame(Data("nope".utf8)))
    }

    func testDaysFromABuiltStory() throws {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        try Data(#"{"chapters":[{"id":"c05","title":"The Warm Egg","when":{"date":"2026-12-02"},"dir":"/c/c05","letter":"Door 2: The Warm Egg.","pages":["A"],"found":"F","after":"Shard 2 of 24"}]}"#.utf8)
            .write(to: dir.appendingPathComponent("story.json"))
        let d = StoryFrames.days(buildDir: dir)
        XCTAssertEqual(d.map(\.id), ["c05"]); XCTAssertEqual(d.first?.clip, "/c/c05/scene.spv"); XCTAssertEqual(d.first?.date, "2026-12-02")
    }

    // Contract section 3, "Now playing": the line the live mirror follows.
    func testNowPlayingLine() {
        let t0 = Date(timeIntervalSince1970: 1_800_000_000)
        let n = NowPlaying(json: Data(#"{"clip":"/c/c05/a1.spv","t":1712,"loop":1,"pg":2,"of":4,"words":"Tap the fire!","door":0}"#.utf8), at: t0)!
        XCTAssertEqual([n.clip, n.words], ["/c/c05/a1.spv", "Tap the fire!"]); XCTAssertEqual([n.t, n.page, n.pages], [1712, 2, 4])
        XCTAssertTrue(n.loop); XCTAssertNil(n.sign); XCTAssertEqual(n.at, t0)
        let still = NowPlaying(json: Data(#"{"clip":"/wait/v09.spv","t":0,"loop":0,"sign":"/wait/s09.jpg"}"#.utf8))!
        XCTAssertEqual(still.sign, "/wait/s09.jpg"); XCTAssertFalse(still.loop)
        XCTAssertNil(NowPlaying(json: Data("{}".utf8)))
    }
}
