package dev.storycharm.charmstudio.story

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Rect
import org.json.JSONObject
import java.io.File
import java.util.zip.Inflater

/** Reads a built story for the preview: build/story.json's chapters and one picture from each clip. Clips are SPV
 *  ("SPV1", u16 w, h, fps, u32 n, then n+1 offsets and baseline JPEGs; "SPV2" frames may be tiles, see compose), packed or not (contract 2f: "EQZ1", u32
 *  length, raw deflate). Nothing here writes; a file that can't be read gives no picture. */
object StoryFrames {
    data class Day(val id: String, val title: String, val date: String?, val letter: String, val pages: List<String>,
                   val found: String, val after: String, val clip: String)

    fun days(buildDir: File): List<Day> = try {
        val a = JSONObject(File(buildDir, "story.json").readText()).getJSONArray("chapters")
        (0 until a.length()).mapNotNull { i ->
            val c = a.getJSONObject(i); val dir = c.optString("dir").ifEmpty { return@mapNotNull null }
            val pages = c.optJSONArray("pages"); val when_ = c.optJSONObject("when")
            Day(c.getString("id"), c.optString("title"), when_?.optString("date")?.ifEmpty { null }, c.optString("letter"),
                (0 until (pages?.length() ?: 0)).map { pages!!.getString(it) }, c.optString("found"), c.optString("after"), "$dir/scene.spv")
        }
    } catch (e: Exception) { emptyList() }

    /** The bytes as the charm sees them: unpacked if packed, null if the packing is broken. */
    fun unpacked(b: ByteArray): ByteArray? {
        if (b.size <= 8 || String(b, 0, 4, Charsets.US_ASCII) != "EQZ1") return b
        val n = (b[4].toInt() and 255) or ((b[5].toInt() and 255) shl 8) or ((b[6].toInt() and 255) shl 16) or ((b[7].toInt() and 255) shl 24)
        if (n <= 0 || n > 64 shl 20) return null
        val inf = Inflater(true); inf.setInput(b, 8, b.size - 8)
        val out = ByteArray(n); val got = try { inf.inflate(out) } catch (e: Exception) { -1 } finally { inf.end() }
        return if (got == n) out else null
    }

    /** One JPEG frame of an SPV clip (at: 0..1 of the way through), or null. */
    fun frame(data: ByteArray, at: Double = 0.5): ByteArray? {
        val b = unpacked(data) ?: return null
        if (b.size <= 20 || String(b, 0, 4, Charsets.US_ASCII) != "SPV1") return null
        fun u32(i: Int) = (b[i].toInt() and 255) or ((b[i + 1].toInt() and 255) shl 8) or ((b[i + 2].toInt() and 255) shl 16) or ((b[i + 3].toInt() and 255) shl 24)
        val n = u32(12); if (n <= 0 || b.size < 16 + 4 * (n + 1)) return null
        val k = minOf(n - 1, maxOf(0, (n * at).toInt())); val a = u32(16 + 4 * k); val z = u32(20 + 4 * k)
        return if (a < z && z <= b.size) b.copyOfRange(a, z) else null
    }

    /** A whole clip held unpacked for the live mirror: frame count, rate and each JPEG's place. */
    class Clip(val bytes: ByteArray, val n: Int, val fps: Int) {
        fun bitmap(k: Int): Bitmap? = compose(bytes, k)
    }
    fun clip(buildDir: File, path: String): Clip? = try {
        val b = unpacked(File(buildDir, path.trimStart('/')).readBytes())
        if (b == null || !isSpv(b)) null
        else { val n = (b[12].toInt() and 255) or ((b[13].toInt() and 255) shl 8); Clip(b, n, maxOf(1, (b[8].toInt() and 255) or ((b[9].toInt() and 255) shl 8))) }
    } catch (e: Exception) { null }

    fun bitmap(buildDir: File, clip: String): Bitmap? = try {
        unpacked(File(buildDir, clip.trimStart('/')).readBytes())?.takeIf { isSpv(it) }?.let { compose(it, ((it[12].toInt() and 255) or ((it[13].toInt() and 255) shl 8)) / 2) }
    } catch (e: Exception) { null }

    private fun isSpv(b: ByteArray) = b.size > 20 && String(b, 0, 3, Charsets.US_ASCII) == "SPV" && (b[3] == '1'.code.toByte() || b[3] == '2'.code.toByte())

    /** Frame k of an unpacked clip. SPV2 (contract v1.22): a frame is a JPEG, or frame 0 (the key) with its own
     *  16-px tiles laid over it: "T" u8 cols u16 count, u16 tiles[count], then a JPEG atlas of those tiles. */
    fun compose(b: ByteArray, k: Int): Bitmap? {
        fun u16(i: Int) = (b[i].toInt() and 255) or ((b[i + 1].toInt() and 255) shl 8)
        fun span(j: Int): IntArray? { val a = u16(16 + 4 * j) or (u16(18 + 4 * j) shl 16); val z = u16(20 + 4 * j) or (u16(22 + 4 * j) shl 16)
            return if (j >= 0 && 24 + 4 * j <= b.size && a < z && z <= b.size) intArrayOf(a, z) else null }
        val f = span(k) ?: return null
        if (b[3] != '2'.code.toByte() || (b[f[0]].toInt() and 255) == 0xFF) return BitmapFactory.decodeByteArray(b, f[0], f[1] - f[0])
        val k0 = span(0) ?: return null
        val key = BitmapFactory.decodeByteArray(b, k0[0], k0[1] - k0[0]) ?: return null
        val s = f[0]; if (f[1] - s < 4 || b[s] != 'T'.code.toByte()) return null
        val cols = b[s + 1].toInt() and 255; val n = u16(s + 2); if (n == 0) return key
        if (cols == 0 || f[1] - s < 4 + 2 * n) return null
        val atlas = BitmapFactory.decodeByteArray(b, s + 4 + 2 * n, f[1] - s - 4 - 2 * n) ?: return null
        val out = key.copy(Bitmap.Config.ARGB_8888, true); val c = Canvas(out); val tw = (u16(4) + 15) / 16
        for (j in 0 until n) { val t = u16(s + 4 + 2 * j); val ax = j % cols * 16; val ay = j / cols * 16; val x = t % tw * 16; val y = t / tw * 16
            c.drawBitmap(atlas, Rect(ax, ay, ax + 16, ay + 16), Rect(x, y, x + 16, y + 16), null) }
        return out
    }
}
