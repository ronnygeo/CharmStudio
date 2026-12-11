import XCTest
@testable import Charm_Studio

final class TarTests: XCTestCase {
    func testExtractsUstarGnuAndPax() throws {
        for kind in ["ustar", "gnu", "pax"] {
            let out = T.temp("tar-\(kind)")
            try TarBz2.extract(T.fixture("\(kind).tar.bz2"), to: out, strip: 1)
            XCTAssertEqual(try String(contentsOf: out.appendingPathComponent("a.txt"), encoding: .utf8), "hello charm\n", kind)
            let big = try Data(contentsOf: out.appendingPathComponent("sub/big.bin"))
            XCTAssertEqual(big, Data((0..<10240).map { UInt8($0 % 256) }), kind)
            let long = out.appendingPathComponent("sub/" + String(repeating: "x", count: 60) + "/" + String(repeating: "y", count: 60) + "/long-name.txt")
            XCTAssertEqual(try String(contentsOf: long, encoding: .utf8), "long name ok", kind)
            XCTAssertEqual(try Data(contentsOf: out.appendingPathComponent("empty.txt")).count, 0, kind)
        }
    }

    func testRefusesPathEscape() {
        let out = T.temp("tar-evil")
        XCTAssertThrowsError(try TarBz2.extract(T.fixture("evil.tar.bz2"), to: out, strip: 1))
        XCTAssertFalse(FileManager.default.fileExists(atPath: out.deletingLastPathComponent().appendingPathComponent("evil.txt").path))
    }

    func testDamagedArchiveFails() throws {
        var d = try Data(contentsOf: T.fixture("gnu.tar.bz2")); d[40] ^= 0xFF
        let f = T.temp("bad").appendingPathComponent("x.tar.bz2"); try d.write(to: f)
        XCTAssertThrowsError(try TarBz2.extract(f, to: T.temp("tar-bad")))
    }
}

/// Needs `Scripts/range_server.py` (run-tests.sh phase 2 starts it and passes its address).
final class DownloaderTests: XCTestCase {
    var blob: URL { URL(string: T.env("CHARM_TEST_BLOB_URL") ?? "http://127.0.0.1:8081/blob")! }

    override func setUpWithError() throws { try XCTSkipIf(T.env("CHARM_TEST_BLOB_SHA") == nil, "no range server") }

    func testDownloadVerifiesChecksumAndResumes() async throws {
        let sha = T.env("CHARM_TEST_BLOB_SHA")!, size = Int64(T.env("CHARM_TEST_BLOB_SIZE")!)!
        let dest = T.temp("dl").appendingPathComponent("blob.bin")
        // Leave half a download behind, as an interrupted one would.
        let src = try Data(contentsOf: URL(fileURLWithPath: T.env("CHARM_TEST_BLOB_PATH")!))
        try src.prefix(Int(size) / 3).write(to: dest.appendingPathExtension("part"))
        var last: Int64 = 0
        try await ModelDownloader().download(from: blob, to: dest, sha256: sha, expectedBytes: size) { d, _ in last = d }
        XCTAssertEqual(last, size)
        XCTAssertEqual(try ModelDownloader.sha256(of: dest), sha)
        XCTAssertFalse(FileManager.default.fileExists(atPath: dest.appendingPathExtension("part").path))
        let log = try String(contentsOfFile: T.env("CHARM_TEST_RANGE_LOG")!, encoding: .utf8)
        XCTAssertTrue(log.contains("range: bytes=\(size / 3)-"), "the download resumed with a Range header: \(log)")
    }

    func testWrongChecksumIsRefusedAndDiscarded() async throws {
        let size = Int64(T.env("CHARM_TEST_BLOB_SIZE")!)!
        let dest = T.temp("dl").appendingPathComponent("blob.bin")
        do {
            try await ModelDownloader().download(from: blob, to: dest, sha256: String(repeating: "0", count: 64), expectedBytes: size) { _, _ in }
            XCTFail()
        } catch { XCTAssertEqual(error as? DownloadError, .checksum) }
        XCTAssertFalse(FileManager.default.fileExists(atPath: dest.path))
        XCTAssertFalse(FileManager.default.fileExists(atPath: dest.appendingPathExtension("part").path))
    }
}

/// Needs the Kokoro int8 tarball: `TEST_RUNNER_CHARM_TEST_MODEL_TAR=/path/to/kokoro-int8-en-v0_19.tar.bz2`.
@MainActor
final class SynthesisTests: XCTestCase {
    static var modelDir: URL?

    func prepare() throws -> URL {
        if let d = Self.modelDir { return d }
        let tar = try XCTUnwrap(T.env("CHARM_TEST_MODEL_TAR").map { URL(fileURLWithPath: $0) }, "no model tarball")
        let spec = ModelManager.Spec.int8
        XCTAssertEqual(try ModelDownloader.sha256(of: tar), spec.sha256, "the pinned checksum matches the real file")
        let dir = T.temp("model").appendingPathComponent(spec.folder)
        let t0 = Date()
        try TarBz2.extract(tar, to: dir, strip: 1)
        print("SynthesisTests: extracted model in \(Date().timeIntervalSince(t0))s")
        Self.modelDir = dir
        return dir
    }

    func testExtractedModelHasItsFiles() throws {
        try XCTSkipIf(T.env("CHARM_TEST_MODEL_TAR") == nil, "no model tarball")
        let d = try prepare()
        for f in ["model.int8.onnx", "voices.bin", "tokens.txt", "espeak-ng-data/en_dict"] {
            XCTAssertTrue(FileManager.default.fileExists(atPath: d.appendingPathComponent(f).path), f)
        }
    }

    func testGeorgeSaysOneSentence() async throws {
        try XCTSkipIf(T.env("CHARM_TEST_MODEL_TAR") == nil, "no model tarball")
        let engine = VoiceEngine(modelDir: try prepare())
        XCTAssertEqual(VoiceEngine.speakerID("bm_george"), 9)
        let t0 = Date()
        let line = try await engine.speak("Something is rumbling under the hill.", voice: "bm_george")
        let took = Date().timeIntervalSince(t0)
        print("SynthesisTests: \(String(format: "%.2f", line.seconds))s of audio in \(String(format: "%.2f", took))s at \(line.sampleRate) Hz")
        XCTAssertEqual(line.sampleRate, 24000)
        XCTAssertGreaterThan(line.seconds, 1.5); XCTAssertLessThan(line.seconds, 8)
        let samples = line.pcm16.withUnsafeBytes { Array($0.bindMemory(to: Int16.self)) }
        XCTAssertGreaterThan(samples.map { abs(Int($0)) }.max() ?? 0, 1000, "not silence")
        if let out = T.env("CHARM_TEST_WAV_OUT") { try Self.wav(line).write(to: URL(fileURLWithPath: out)) }
    }

    func testBuildWithVoiceThroughTheBridge() async throws {
        try XCTSkipIf(T.env("CHARM_TEST_MODEL_TAR") == nil, "no model tarball")
        let dir = try prepare()
        let root = dir.deletingLastPathComponent()
        FileManager.default.createFile(atPath: dir.appendingPathComponent(".ok").path, contents: Data())
        let models = ModelManager(root: root)
        XCTAssertTrue(models.isReady)
        let store = StoryStore(root: T.temp("stories"))
        let runner = BuildRunner(core: CoreHost(), store: store, models: models)
        let small = "---\ncharm: 1\ntitle: Tiny\n---\n\n## Chapter: One\nwhen: 2026-12-01\nscene: cave\nletter: A letter.\npages:\n- Pip sniffs the air.\nfound: Found it!\n"
        let m = store.add(text: small, source: "test")
        await runner.build(m, voice: true)
        guard case .finished(_, _, let silent) = runner.state else { return XCTFail("state \(runner.state)") }
        let spa = store.buildDir(m).appendingPathComponent("c/c01/v1.spa")
        XCTAssertEqual(silent, 0)
        XCTAssertTrue(FileManager.default.fileExists(atPath: spa.path), "a voice request was answered and its audio written")
    }

    static func wav(_ l: SpokenLine) -> Data {
        var d = Data("RIFF".utf8)
        func le<T: FixedWidthInteger>(_ v: T) -> Data { withUnsafeBytes(of: v.littleEndian) { Data($0) } }
        d += le(UInt32(36 + l.pcm16.count)) + Data("WAVEfmt ".utf8) + le(UInt32(16)) + le(UInt16(1)) + le(UInt16(1))
        d += le(UInt32(l.sampleRate)) + le(UInt32(l.sampleRate * 2)) + le(UInt16(2)) + le(UInt16(16)) + Data("data".utf8) + le(UInt32(l.pcm16.count)) + l.pcm16
        return d
    }
}
