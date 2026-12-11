import XCTest
@testable import Charm_Studio

/// App Intents: the menu read from story.json, the story pulled out of an assistant's reply, the status sentence.
@MainActor
final class IntentTests: XCTestCase {
    private let storyJSON = #"""
    {"charm":1,"title":"The Dinosaur Egg",
     "chapters":[{"id":"c01","title":"A Rumble","when":{"date":"2026-12-05"}},
                 {"id":"c02","title":"The Egg Hatches","when":{"event":"hatch-night"}}],
     "places":[{"id":"home"},{"id":"fossils","sound":"/pl/fossils.wav"}],
     "fx":{"dragon":{"clip":"/fx/dragon.spv"},"shooting-star":{"clip":"/fx/shooting-star.spv"}}}
    """#

    func testMenuFromStoryJSON() {
        let m = CharmActions.Menu(storyJSON: Data(storyJSON.utf8))
        XCTAssertEqual(m.title, "The Dinosaur Egg")
        XCTAssertEqual(m.surprises.map(\.id), ["dragon", "shooting-star"])
        XCTAssertEqual(m.surprises.map(\.title), ["Dragon", "Shooting Star"])
        XCTAssertEqual(m.places.map(\.id), ["home", "fossils"])
        XCTAssertEqual(m.chapters.map(\.id), ["c01", "c02"])
        XCTAssertEqual(m.missions, [CharmActions.Item(id: "hatch-night", title: "The Egg Hatches")])
    }

    func testMenuFromNothing() {
        XCTAssertEqual(CharmActions.Menu(storyJSON: Data("not json".utf8)), CharmActions.Menu())
    }

    func testStoryTextFromAssistantReply() {
        let file = "---\ncharm: 1\ntitle: The Dinosaur Egg\n---\n\n## Chapter: A Rumble\nwhen: 2026-12-05"
        let reply = "Here is your story!\n\n```markdown\n\(file)\n```\n\nEnjoy."
        XCTAssertEqual(AddStoryIntent.storyText(from: reply), file)
        XCTAssertEqual(AddStoryIntent.storyText(from: "  \(file)\n"), file)
        // An inline ```svg block inside the story must not end it early.
        let svg = "---\ncharm: 1\ntitle: T\n---\n## Place: P\nscene: |\n  ```svg\n  <svg viewBox=\"0 0 240 146\"></svg>\n  ```\nwords: Hi"
        XCTAssertEqual(AddStoryIntent.storyText(from: "```markdown\n\(svg)\n```"), svg)
    }

    func testStatusSentence() throws {
        let s = try XCTUnwrap(CharmStatus(json: Data(#"{"story":"The Dinosaur Egg","ch":"c02","mode":"hunt","bat":15,"usb":0,"found":3}"#.utf8)))
        let t = CharmActions.statusSentence(s)
        XCTAssertTrue(t.contains("The Dinosaur Egg, chapter c02"), t)
        XCTAssertTrue(t.contains("looking for the hidden thing"), t)
        XCTAssertTrue(t.contains("Battery 15%, low"), t)
        XCTAssertTrue(t.contains("3 found"), t)
    }

    func testStoryFormatIsBundled() {
        XCTAssertTrue(CharmActions.storyFormat().contains("Charm Story"))
    }
}
