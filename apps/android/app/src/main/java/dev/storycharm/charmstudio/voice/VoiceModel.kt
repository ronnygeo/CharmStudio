package dev.storycharm.charmstudio.voice

import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/** The two Kokoro en v0_19 packages sherpa-onnx publishes. The int8 one is a quarter of the size; fp32 matches the Mac studio's voice.
 *  Checksums: checksum.txt in the same sherpa-onnx release. */
enum class VoiceVariant(val id: String, val label: String, val url: String, val bytes: Long, val sha256: String) {
    FULL("kokoro-en-v0_19", "Full quality", "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-en-v0_19.tar.bz2",
        319_625_534, "912804855a04745fa77a30be545b3f9a5d15c4d66db00b88cbcd4921df605ac7"),
    COMPACT("kokoro-int8-en-v0_19", "Compact (int8)", "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/kokoro-int8-en-v0_19.tar.bz2",
        103_248_205, "c9f0dd393615805b0bab050c340834d5e684e732aec91c0e860cd30e982c08bd");

    val megabytes get() = bytes / 1_000_000
}

class DownloadException(message: String) : Exception(message)

/** Kokoro voice names -> speaker ids in the en v0_19 voices file. bm_george is 9. */
object Speakers {
    private val ids = listOf("af", "af_bella", "af_nicole", "af_sarah", "af_sky", "am_adam", "am_michael",
        "bf_emma", "bf_isabella", "bm_george", "bm_lewis")
    const val DEFAULT = 9
    fun id(voice: String) = ids.indexOf(voice).takeIf { it >= 0 } ?: DEFAULT
}

/** Resumable, checksummed download of a model archive. Blocking; the caller supplies cancel and network policy. */
object ModelDownloader {
    fun sha256(f: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        f.inputStream().use { s -> val b = ByteArray(1 shl 16); while (true) { val n = s.read(b); if (n < 0) break; md.update(b, 0, n) } }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    /** Appends to [part] from where it stopped. [onBytes] gets (have, total). Returns when the file is complete. */
    fun download(url: String, part: File, expectedBytes: Long, cancelled: () -> Boolean, onBytes: (Long, Long) -> Unit) {
        var u = URL(url)
        var conn: HttpURLConnection? = null
        if (part.exists() && part.length() > expectedBytes) part.delete()
        val start = if (part.exists()) part.length() else 0L
        if (start == expectedBytes) { onBytes(start, expectedBytes); return }
        for (hop in 0..5) {
            val c = u.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false; c.connectTimeout = 15_000; c.readTimeout = 30_000
            c.setRequestProperty("User-Agent", "CharmStudio")
            if (start > 0) c.setRequestProperty("Range", "bytes=$start-")
            if (c.responseCode in 300..399) {
                u = URL(u, c.getHeaderField("Location")); c.disconnect()
                if (u.protocol != "https") throw DownloadException("Redirected off https.")
                continue
            }
            conn = c; break
        }
        val c = conn ?: throw DownloadException("Too many redirects.")
        try {
            val append = c.responseCode == 206
            if (c.responseCode != 200 && c.responseCode != 206) throw DownloadException("The download server answered ${c.responseCode}.")
            var have = if (append) start else 0L
            java.io.FileOutputStream(part, append).use { out -> copy(c.inputStream, out, cancelled) { have += it; onBytes(have, expectedBytes) } }
        } finally { c.disconnect() }
    }

    private fun copy(i: InputStream, o: java.io.OutputStream, cancelled: () -> Boolean, step: (Int) -> Unit) {
        val buf = ByteArray(1 shl 16)
        while (true) {
            if (cancelled()) throw java.util.concurrent.CancellationException("cancelled")
            val n = i.read(buf); if (n < 0) return
            o.write(buf, 0, n); step(n)
        }
    }
}
