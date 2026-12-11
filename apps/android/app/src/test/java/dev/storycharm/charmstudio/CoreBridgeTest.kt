package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.charm.Manifest
import dev.storycharm.charmstudio.core.CoreMessage
import dev.storycharm.charmstudio.core.Js
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.security.MessageDigest
import java.util.Base64

/** The wire format (contract 4), and the debug stub core driven through the same message shapes under node. */
class CoreBridgeTest {
    @Test fun messagesParse() {
        assertEquals(CoreMessage.Progress("voice", 12, 340), CoreMessage.parse("""{"type":"progress","phase":"voice","done":12,"total":340}"""))
        assertEquals(CoreMessage.Voice("c/c01/v0", "Hello", "bm_george"), CoreMessage.parse("""{"type":"voice","id":"c/c01/v0","text":"Hello","voice":"bm_george"}"""))
        assertEquals(CoreMessage.Voice("c/c04/a1-v3~0", "Mmm.", "af_bella", 0.65f),
            CoreMessage.parse("""{"type":"voice","id":"c/c04/a1-v3~0","text":"Mmm.","voice":"af_bella","speed":0.65}"""))   // a cast voice's own speed
        assertEquals(CoreMessage.File("/c/c01/scene.spv", "AAAA"), CoreMessage.parse("""{"type":"file","path":"/c/c01/scene.spv","b64":"AAAA"}"""))
        assertEquals(CoreMessage.Error("boom"), CoreMessage.parse("""{"type":"error","message":"boom"}"""))
        val d = CoreMessage.parse("""{"type":"done","pack":{"format":1,"name":"S","full":false,"files":[{"path":"/a","sha1":"x","size":3}]}}""") as CoreMessage.Done
        assertFalse(d.pack.full); assertEquals(3L, d.pack.bytes); assertEquals("/a", d.pack.files[0].path)
        assertTrue(CoreMessage.parse("garbage") is CoreMessage.Unknown)
    }

    @Test fun validationParsesErrorsByLine() {
        val m = CoreMessage.parse("""{"type":"validated","id":3,"result":{"ok":false,"errors":[{"line":14,"msg":"too long"}],"warnings":["odd key"],
            "plan":{"chapters":2,"places":1,"fx":0,"lines":9,"frames":400,"bytes":123456}}}""") as CoreMessage.Validated
        val v = m.result!!
        assertEquals(3, m.reqId); assertFalse(v.ok); assertEquals(14, v.errors[0].line); assertEquals("odd key", v.warnings[0].msg); assertEquals(123456L, v.plan!!.bytes)
    }

    @Test fun javascriptCallsAreWellFormed() {
        val j = Js.validate(7, "a \"quoted\"\nstory ")
        assertTrue(j.contains("window.charmCore.validate(") && j.contains("id:7") && !j.contains(" "))
        assertTrue(Js.build("s", true).contains("\"voice\":true"))
        assertTrue(Js.voiceResult("c/c01/v0", 24000, "AAA=").contains("\"sampleRate\":24000"))
        assertEquals("window.charmCore.cancel()", Js.CANCEL)
        assertEquals("charmPreview.load({\"story\":\"a \\\"b\\\"\\n\\u2028\"}.story)", Js.explore("a \"b\"\n\u2028"))
    }

    private fun nodeRun(voice: Boolean): List<CoreMessage> {
        val here = File("src/test/resources")
        val p = ProcessBuilder("node", File(here, "core_harness.js").path, File("src/debug/assets/core-stub/charm-core.js").path,
            File(here, "sample-story.md").path, if (voice) "1" else "0").redirectErrorStream(true).start()
        val out = p.inputStream.bufferedReader().readLines()
        assertTrue(p.waitFor(30, java.util.concurrent.TimeUnit.SECONDS)); assertEquals(0, p.exitValue())
        return out.filter { it.startsWith("{") }.map(CoreMessage::parse)
    }

    @Test fun stubCoreObeysTheContractWithVoice() {
        val msgs = nodeRun(true)
        val v = msgs.filterIsInstance<CoreMessage.Validated>().single().result!!
        assertTrue(v.ok); assertEquals(2, v.plan!!.chapters)
        val voices = msgs.filterIsInstance<CoreMessage.Voice>()
        assertEquals(3, voices.size); assertEquals("bm_george", voices[0].voice)
        val files = msgs.filterIsInstance<CoreMessage.File>().associate { it.path to Base64.getDecoder().decode(it.b64) }
        val done = msgs.filterIsInstance<CoreMessage.Done>().single().pack
        assertTrue(done.full); assertEquals(files.keys, done.files.map { it.path }.toSet())
        for (f in done.files) {
            val b = files[f.path]!!
            assertEquals(f.size, b.size.toLong())
            assertEquals(f.sha1, MessageDigest.getInstance("SHA-1").digest(b).joinToString("") { "%02x".format(it) })
        }
        assertNotNull(files["/story.json"]); assertTrue(files.keys.any { it.endsWith(".spa") })
        assertTrue(msgs.indexOfLast { it is CoreMessage.Progress } < msgs.indexOfFirst { it is CoreMessage.Done })
    }

    @Test fun stubCoreWithoutVoiceMakesNoVoiceRequests() {
        val msgs = nodeRun(false)
        assertTrue(msgs.none { it is CoreMessage.Voice }); assertTrue(msgs.any { it is CoreMessage.Done })
    }

    @Test fun manifestRoundTrips() {
        val m = Manifest.parse("/a b1\n/c/d  e2 \nbroken\n")
        assertEquals(mapOf("/a" to "b1", "/c/d" to "e2"), m); assertEquals("/a b1\n/c/d e2\n", Manifest.render(m))
    }
}
