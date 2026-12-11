package dev.storycharm.charmstudio.voice

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream
import java.io.File

sealed interface ModelState {
    data object Missing : ModelState
    data class Downloading(val have: Long, val total: Long) : ModelState
    data object Checking : ModelState
    data object Unpacking : ModelState
    data class Ready(val variant: VoiceVariant) : ModelState
    data class Failed(val why: String) : ModelState
}

/** Where the Kokoro model lives and how it gets there. Only ever fetched after the parent says yes, on an unmetered network. */
class ModelStore(private val ctx: Context) {
    private val root = File(ctx.filesDir, "models").apply { mkdirs() }
    private val _state = MutableStateFlow<ModelState>(initial())
    val state: StateFlow<ModelState> = _state.asStateFlow()
    @Volatile private var cancel = false

    private fun initial(): ModelState =
        VoiceVariant.entries.firstOrNull { dirOf(it).resolve(".ready").exists() }?.let { ModelState.Ready(it) } ?: ModelState.Missing

    fun dirOf(v: VoiceVariant) = File(root, v.id)
    fun installed(): VoiceVariant? = (state.value as? ModelState.Ready)?.variant

    fun unmetered(): Boolean {
        val cm = ctx.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED) && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun cancelDownload() { cancel = true }

    fun delete() { VoiceVariant.entries.forEach { dirOf(it).deleteRecursively(); File(root, "${it.id}.part").delete() }; _state.value = ModelState.Missing }

    /** Blocking. Resumes a `.part` file; verifies SHA-256 before unpacking; leaves nothing half-installed. */
    fun install(v: VoiceVariant) {
        cancel = false
        if (!unmetered()) { _state.value = ModelState.Failed("Connect to Wi-Fi (an unmetered network) first. The model is ${v.megabytes} MB."); return }
        val part = File(root, "${v.id}.part")
        try {
            _state.value = ModelState.Downloading(part.takeIf { it.exists() }?.length() ?: 0, v.bytes)
            ModelDownloader.download(v.url, part, v.bytes, { cancel }) { h, t -> _state.value = ModelState.Downloading(h, t) }
            _state.value = ModelState.Checking
            if (part.length() != v.bytes || ModelDownloader.sha256(part) != v.sha256) {
                part.delete(); throw DownloadException("The download did not match its checksum and was discarded. Try again.")
            }
            _state.value = ModelState.Unpacking
            unpack(part, v)
            part.delete()
            _state.value = ModelState.Ready(v)
        } catch (e: java.util.concurrent.CancellationException) {
            _state.value = ModelState.Missing   // the .part file stays, so the next try resumes
        } catch (e: Exception) {
            _state.value = ModelState.Failed(e.message ?: "The download failed.")
        }
    }

    private fun unpack(archive: File, v: VoiceVariant) {
        val tmp = File(root, "${v.id}.tmp").apply { deleteRecursively(); mkdirs() }
        TarArchiveInputStream(BZip2CompressorInputStream(archive.inputStream().buffered())).use { tar ->
            while (true) {
                val e = tar.nextEntry ?: break
                if (e.isDirectory) continue
                val rel = e.name.substringAfter('/')          // drop the archive's top folder
                val out = File(tmp, rel)
                if (!out.canonicalPath.startsWith(tmp.canonicalPath + File.separator)) throw DownloadException("Unsafe path in archive.")
                out.parentFile?.mkdirs()
                out.outputStream().use { tar.copyTo(it) }
            }
        }
        if (!File(tmp, "voices.bin").exists() || !File(tmp, "tokens.txt").exists()) throw DownloadException("The model package is missing files.")
        File(tmp, ".ready").writeText("ok")
        dirOf(v).deleteRecursively()
        if (!tmp.renameTo(dirOf(v))) throw DownloadException("Could not place the model.")
    }
}
