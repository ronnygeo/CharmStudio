package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.charm.StoryIndex
import dev.storycharm.charmstudio.story.ImportException
import dev.storycharm.charmstudio.story.StoryStore
import dev.storycharm.charmstudio.story.StoryText
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.nio.file.Files

class StoryTest {
    private val sample = File("src/test/resources/sample-story.md").readText()

    @Test fun headReadsTitleAndNarrator() {
        val h = StoryText.head("﻿---\ncharm: 1\ntitle: \"The Winter Hunt\"   # shown\nnarrator: bm_george\n---\nbody")
        assertEquals("The Winter Hunt", h.title); assertEquals("1", h.charm); assertEquals("bm_george", h.narrator)
        assertNull(StoryText.head("no front matter").title)
    }

    @Test fun requireStoryAcceptsStoriesAndExplainsRefusals() {
        assertEquals("The Dinosaur Egg", StoryText.head(StoryText.requireStory(sample.replace("\n", "\r\n"), "file").text).title)
        for ((text, part) in listOf("" to "empty", "<!doctype html><p>hi" to "web page", "just words" to "front matter"))
            try { StoryText.requireStory(text, "x"); fail(text) } catch (e: ImportException) { assertTrue(e.message!!, e.message!!.contains(part)) }
    }

    @Test fun linksAreRecognisedAndOnlyHttpsIsFetched() {
        assertEquals("https://example.com/a.md", StoryText.asUrl("  https://example.com/a.md\n"))
        assertNull(StoryText.asUrl("see https://example.com")); assertNull(StoryText.asUrl(sample))
        assertEquals("example.com", StoryText.hostOf("https://example.com/x/y.md")); assertNull(StoryText.hostOf("not a url"))
        try { StoryText.fetch("http://example.com/a.md"); fail() } catch (e: ImportException) { assertTrue(e.message!!.contains("https")) }
    }

    @Test fun oversizedFilesAreRefused() {
        try { StoryText.readLimited(java.io.ByteArrayInputStream(ByteArray(StoryText.MAX_BYTES + 10))); fail() } catch (e: ImportException) {}
    }

    @Test fun storeAddsListsAndRemoves() {
        val root = Files.createTempDirectory("store").toFile()
        val s = StoryStore(root)
        val a = s.add(sample, "file", 1); val b = s.add(sample.replace("Dinosaur Egg", "Moon"), "example.com", 2)
        assertEquals(listOf("The Moon", "The Dinosaur Egg"), s.list().map { it.title })
        assertEquals(sample, s.text(a.id)); assertEquals("example.com", s.list().first().source)
        File(s.buildDir(a.id), "story.json").apply { parentFile!!.mkdirs() }.writeText("{}")
        s.remove(a.id)
        assertEquals(listOf(b.id), s.list().map { it.id }); assertFalse(s.buildDir(a.id).exists()); assertNull(s.text(a.id))
        root.deleteRecursively()
    }

    @Test fun liveButtonsComeFromStoryJson() {
        val i = StoryIndex.parse("""{"charm":1,"title":"T","chapters":[{"id":"c01","title":"A","when":{"date":"2026-12-01"}},
            {"id":"c02","title":"B","when":{"event":"letter-day"}},{"id":"c03","title":"C","when":{"after":"c01"}}],
            "places":[{"id":"home"},{"id":"den","walk":"/pl/to_den.spv","sound":"/pl/friend.wav"}],"fx":{"dragon":{"sound":null},"fireworks":{"sound":"/fx/fireworks.wav"}}}""")
        assertEquals(listOf("den" to "/pl/friend.wav", "fireworks" to "/fx/fireworks.wav"), i.sounds)
        assertEquals(listOf("c01", "c02", "c03"), i.chapters.map { it.first }); assertEquals(listOf("letter-day"), i.events)
        assertEquals(listOf("home", "den"), i.places); assertEquals(setOf("dragon", "fireworks"), i.fx.toSet())
        assertEquals(StoryIndex.EMPTY, StoryIndex.parse("nope"))
    }
}
