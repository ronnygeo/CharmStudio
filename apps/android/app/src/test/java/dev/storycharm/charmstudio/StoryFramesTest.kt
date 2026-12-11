package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.story.StoryFrames
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.file.Files
import java.util.zip.Deflater

/** The story preview: pin commands, and frames read from SPV clips, plain or packed (contract 2f). */
class StoryFramesTest {
    private fun spv(frames: List<ByteArray>): ByteArray {
        val o = ByteArrayOutputStream()
        fun u16(v: Int) { o.write(v and 255); o.write(v shr 8) }
        fun u32(v: Int) { for (k in 0 until 4) o.write((v shr (8 * k)) and 255) }
        o.write("SPV1".toByteArray()); u16(466); u16(284); u16(10); u16(0); u32(frames.size)
        var off = 16 + 4 * (frames.size + 1); frames.forEach { u32(off); off += it.size }; u32(off)
        frames.forEach { o.write(it) }; return o.toByteArray()
    }
    private fun packed(raw: ByteArray): ByteArray {
        val d = Deflater(9, true); d.setInput(raw); d.finish(); val buf = ByteArray(raw.size + 1024); val n = d.deflate(buf); d.end()
        val o = ByteArrayOutputStream(); o.write("EQZ1".toByteArray()); for (k in 0 until 4) o.write((raw.size shr (8 * k)) and 255); o.write(buf, 0, n)
        return o.toByteArray()
    }

    @Test fun pinCommandLines() {
        assertEquals("pin c05", BleProtocol.pin("c05")); assertEquals("pin off", BleProtocol.PIN_OFF); assertEquals("pin ?", BleProtocol.PIN_QUERY)
        assertEquals(BleProtocol.Reply.Ok("pin", "c05"), BleProtocol.parseReply("ok pin c05".toByteArray()))
    }

    @Test fun framesFromPlainAndPackedClips() {
        val frames = (0 until 5).map { i -> ByteArray(100 + i) { (i + 1).toByte() } }
        val clip = spv(frames)
        assertArrayEquals(frames[2], StoryFrames.frame(clip, 0.5)); assertArrayEquals(frames[0], StoryFrames.frame(clip, 0.0))
        assertArrayEquals(frames[2], StoryFrames.frame(packed(clip), 0.5)); assertNull(StoryFrames.frame("nope".toByteArray()))
    }

    @Test fun daysFromABuiltStory() {
        val dir = Files.createTempDirectory("build").toFile()
        File(dir, "story.json").writeText("""{"chapters":[{"id":"c05","title":"The Warm Egg","when":{"date":"2026-12-02"},"dir":"/c/c05","letter":"Door 2","pages":["A"],"found":"F","after":"Shard 2 of 24"}]}""")
        val d = StoryFrames.days(dir)
        assertEquals(listOf("c05"), d.map { it.id }); assertEquals("/c/c05/scene.spv", d[0].clip); assertEquals("2026-12-02", d[0].date)
    }

    /** Contract 3, "Now playing": the line the live mirror follows. */
    @Test fun nowPlayingLine() {
        val n = dev.storycharm.charmstudio.ble.NowPlaying.parse("""{"clip":"/c/c05/a1.spv","t":1712,"loop":1,"pg":2,"of":4,"words":"Tap the fire!","door":0}""".toByteArray(), at = 99)!!
        assertEquals(listOf("/c/c05/a1.spv", "Tap the fire!"), listOf(n.clip, n.words))
        assertEquals(listOf(1712L, 99L), listOf(n.t, n.at)); assertEquals(true, n.loop); assertEquals(2, n.page); assertEquals(null, n.sign)
        val still = dev.storycharm.charmstudio.ble.NowPlaying.parse("""{"clip":"/wait/v09.spv","t":0,"loop":0,"sign":"/wait/s09.jpg"}""".toByteArray())!!
        assertEquals("/wait/s09.jpg", still.sign); assertEquals(false, still.loop)
    }
}
