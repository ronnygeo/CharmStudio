package dev.storycharm.charmstudio.voice

import android.util.Base64
import com.k2fsa.sherpa.onnx.OfflineTts
import com.k2fsa.sherpa.onnx.OfflineTtsConfig
import com.k2fsa.sherpa.onnx.OfflineTtsKokoroModelConfig
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** sherpa-onnx Kokoro (en v0_19). One instance, loaded on first use, freed when the build ends. */
class Kokoro(private val dir: File) : AutoCloseable {
    private var tts: OfflineTts? = null

    private fun engine(): OfflineTts = tts ?: run {
        val model = dir.listFiles { f -> f.name.startsWith("model") && f.name.endsWith(".onnx") }?.firstOrNull()
            ?: throw IllegalStateException("The voice model has no model file.")
        val k = OfflineTtsKokoroModelConfig(model = model.path, voices = File(dir, "voices.bin").path,
            tokens = File(dir, "tokens.txt").path, dataDir = File(dir, "espeak-ng-data").path)
        val cfg = OfflineTtsConfig(model = OfflineTtsModelConfig(kokoro = k, numThreads = 4, debug = false, provider = "cpu"))
        OfflineTts(config = cfg).also { tts = it }
    }

    /** Speak [text] as [voice]; returns (sampleRate, base64 little-endian PCM16 mono) as the core's `voiceResult` wants. */
    fun speak(text: String, voice: String, speed: Float = 1.0f): Pair<Int, String> {
        val a = engine().generate(text, Speakers.id(voice), speed)
        return a.sampleRate to Base64.encodeToString(pcm16(a.samples), Base64.NO_WRAP)
    }

    override fun close() { tts?.release(); tts = null }

    companion object {
        fun pcm16(f: FloatArray): ByteArray {
            val b = ByteBuffer.allocate(f.size * 2).order(ByteOrder.LITTLE_ENDIAN)
            for (x in f) b.putShort((x.coerceIn(-1f, 1f) * 32767f).toInt().toShort())
            return b.array()
        }
    }
}
