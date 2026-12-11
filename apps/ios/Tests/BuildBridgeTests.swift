import XCTest
@testable import Charm_Studio

/// Build a story through the core and check the bridge: file messages land in the story's build folder.
@MainActor
final class BuildBridgeTests: XCTestCase {
    func makeRig(modelRoot: URL? = nil) -> (StoryStore, ModelManager, BuildRunner, StoryMeta) {
        let store = StoryStore(root: T.temp("stories"))
        let models = ModelManager(root: modelRoot ?? T.temp("voice"))
        let runner = BuildRunner(core: CoreHost(), store: store, models: models)
        return (store, models, runner, store.add(text: T.story, source: "test"))
    }

    func testBuildWithoutVoiceWritesFiles() async throws {
        let (store, _, runner, story) = makeRig()
        await runner.build(story, voice: false)
        guard case .finished(let files, _, _) = runner.state else { return XCTFail("state \(runner.state)") }
        XCTAssertGreaterThan(files, 1)
        let dir = store.buildDir(story)
        XCTAssertTrue(FileManager.default.fileExists(atPath: dir.appendingPathComponent("story.json").path))
        let json = try JSONSerialization.jsonObject(with: Data(contentsOf: dir.appendingPathComponent("story.json"))) as? [String: Any]
        XCTAssertEqual(json?["charm"] as? Int, 1)
        XCTAssertNotNil(store.pack(story), "pack.json is kept next to the build")
        XCTAssertNotNil(store.stories.first?.lastBuilt)
        XCTAssertFalse(FileManager.default.fileExists(atPath: store.dir(story).appendingPathComponent("build-new").path), "staging folder is gone")
        // Every file the pack lists is on disk.
        for f in store.pack(story)!.files {
            XCTAssertTrue(FileManager.default.fileExists(atPath: BuildRunner.destination(for: f.path, in: dir)!.path), f.path)
        }
    }

    func testBuildOfBrokenStoryFailsAndKeepsNothing() async throws {
        let store = StoryStore(root: T.temp("stories"))
        let runner = BuildRunner(core: CoreHost(), store: store, models: ModelManager(root: T.temp("voice")))
        let m = store.add(text: "no front matter\n", source: "test")
        await runner.build(m, voice: false)
        guard case .failed = runner.state else { return XCTFail("state \(runner.state)") }
        XCTAssertFalse(store.hasBuild(m))
    }

    func testStoryStoreRoundTrip() {
        let store = StoryStore(root: T.temp("stories"))
        let m = store.add(text: T.story, source: "Pasted")
        XCTAssertEqual(m.title, "The Dinosaur Egg")
        let again = StoryStore(root: store.root)
        XCTAssertEqual(again.stories.map(\.id), [m.id])
        XCTAssertEqual(again.text(m), T.story)
        again.delete(m)
        XCTAssertTrue(again.stories.isEmpty)
    }

    /// A voice that cannot speak must not stop the build: lines stay silent (contract 4, voiceResult with error).
    func testVoiceFailureLeavesLinesSilentAndBuildContinues() async throws {
        let root = T.temp("voice"); let dir = root.appendingPathComponent(ModelManager.Spec.int8.folder)
        try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        FileManager.default.createFile(atPath: dir.appendingPathComponent(".ok").path, contents: Data())   // ready, but empty
        let (store, models, runner, story) = makeRig(modelRoot: root)
        XCTAssertTrue(models.isReady)
        await runner.build(story, voice: true)
        guard case .finished(let files, _, let silent) = runner.state else { return XCTFail("state \(runner.state)") }
        XCTAssertGreaterThan(silent, 0); XCTAssertGreaterThan(files, 1)
        XCTAssertTrue(store.hasBuild(story))
    }
}
