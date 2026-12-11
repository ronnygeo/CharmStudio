package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.ble.CharmStatus
import dev.storycharm.charmstudio.charm.CharmActions
import dev.storycharm.charmstudio.charm.CharmLink
import dev.storycharm.charmstudio.charm.CharmShortcuts
import dev.storycharm.charmstudio.charm.StoryIndex
import dev.storycharm.charmstudio.story.StoryText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Actions from outside the app: charmstudio:// links, the shortcut pick, the status sentence, shared replies. */
class CharmLinkTest {
    @Test fun linksParseToCommands() {
        assertEquals("fx dragon", CharmLink.parse("charmstudio://fx/dragon")?.command)
        assertEquals("place fossils", CharmLink.parse("charmstudio://place/fossils/")?.command)
        assertEquals("chapter c02", CharmLink.parse("charmstudio://chapter/c02")?.command)
        assertEquals("unlock hatch-night", CharmLink.parse("charmstudio://unlock/hatch-night")?.command)
        assertEquals("door open", CharmLink.parse("charmstudio://door/open")?.command)
        assertEquals("pin c03", CharmLink.parse("charmstudio://pin/c03")?.command)
        assertEquals("pin off", CharmLink.parse("charmstudio://pin/off")?.command)
        assertEquals("sound bark", CharmLink.parse("charmstudio://bark")?.command)
        assertEquals(CharmLink.Status, CharmLink.parse("charmstudio://status"))
        assertNull(CharmLink.Status.command)
    }

    @Test fun onlyLiveCommandsAndSafeIds() {
        for (bad in listOf(null, "", "https://fx/dragon", "charmstudio://update/on", "charmstudio://wifi/forget", "charmstudio://link/on",
                           "charmstudio://fx", "charmstudio://fx/a b", "charmstudio://fx/dragon%0Aupdate%20on", "charmstudio://fx/a/b",
                           "charmstudio://door/close", "charmstudio://status/x", "charmstudio://fx/" + "x".repeat(41)))
            assertNull(bad, CharmLink.parse(bad))
    }

    @Test fun roundTripAndConfirmation() {
        val all = listOf(CharmLink.Status, CharmLink.Bark, CharmLink.Surprise("shooting-star"), CharmLink.Place("home"), CharmLink.Chapter("c01"),
                         CharmLink.Unlock("hatch-night"), CharmLink.DoorOpen, CharmLink.Pin("c02"), CharmLink.PinOff)
        for (l in all) assertEquals(l, CharmLink.parse(CharmLink.uri(l)))
        assertEquals(listOf(CharmLink.Unlock("hatch-night"), CharmLink.DoorOpen, CharmLink.Pin("c02")), all.filter { it.asksFirst })
    }

    private val index = StoryIndex("The Dinosaur Egg", listOf("dragon", "shooting-star"), listOf("home", "fossils"),
                                   listOf("c01" to "A Rumble", "c02" to "The Egg Hatches"), listOf("hatch-night", "roar-day"))

    @Test fun shortcutsPutAMissionFirst() {
        val p = CharmShortcuts.pick(index, 3)
        assertEquals(listOf(CharmLink.Unlock("hatch-night"), CharmLink.Surprise("dragon"), CharmLink.Surprise("shooting-star")), p.map { it.first })
        assertEquals("Unlock Hatch night", p[0].second)
        assertTrue(CharmShortcuts.pick(index, 0).isEmpty())
        assertTrue(CharmShortcuts.pick(StoryIndex.EMPTY, 3).isEmpty())
    }

    @Test fun staleIdsAreCaughtBeforeSending() {
        CharmActions.check(CharmLink.Surprise("dragon"), index)
        CharmActions.check(CharmLink.Surprise("anything"), StoryIndex.EMPTY)   // no build here: the charm decides
        try { CharmActions.check(CharmLink.Surprise("kraken"), index); throw AssertionError("kraken") } catch (e: CharmActions.Failure) {}
        try { CharmActions.check(CharmLink.Unlock("c02"), index); throw AssertionError("c02") } catch (e: CharmActions.Failure) {}
    }

    @Test fun statusSentence() {
        val s = CharmStatus("2611182318", "The Dinosaur Egg", "c02", "hunt", 15, false, 0, 0, null, null, found = 3)
        val t = CharmActions.statusSentence(s)
        assertTrue(t, "The Dinosaur Egg, chapter c02" in t); assertTrue(t, "Battery 15%, low" in t); assertTrue(t, "3 found" in t)
        assertFalse(t, "USB" in t)
    }

    @Test fun storyFromAnAssistantsSharedReply() {
        val file = "---\ncharm: 1\ntitle: The Dinosaur Egg\n---\n## Place: P\nscene: |\n  ```svg\n  <svg viewBox=\"0 0 240 146\"></svg>\n  ```\nwords: Hi"
        assertEquals(file, StoryText.fromReply("Here you go!\n\n```markdown\n$file\n```\nHave fun."))
        assertEquals(file, StoryText.requireStory("Sure:\n```md\n$file\n```", "shared").text)
        assertEquals("no fence here", StoryText.fromReply("no fence here"))
    }
}
