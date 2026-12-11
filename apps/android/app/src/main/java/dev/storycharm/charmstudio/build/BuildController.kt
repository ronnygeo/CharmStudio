package dev.storycharm.charmstudio.build

import android.content.Context
import android.util.Base64
import android.util.Log
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import dev.storycharm.charmstudio.charm.Manifest
import dev.storycharm.charmstudio.core.CoreHost
import dev.storycharm.charmstudio.core.CoreMessage
import dev.storycharm.charmstudio.core.Pack
import dev.storycharm.charmstudio.story.StoryStore
import dev.storycharm.charmstudio.voice.Kokoro
import dev.storycharm.charmstudio.voice.ModelStore
import java.io.File

sealed interface BuildState {
    data object Idle : BuildState
    data class Running(val storyId: String, val phase: String, val done: Int, val total: Int, val voice: Boolean) : BuildState
    data class Done(val storyId: String, val meta: PackMeta) : BuildState
    data class Failed(val storyId: String, val why: String) : BuildState
}

/** The core's phase as the parent reads it. */
fun phaseName(phase: String) = when (phase) {
    "validate" -> "Checking the story"; "render" -> "Drawing the pictures"; "music" -> "Making the music"
    "voice" -> "Reading it aloud"; "pack" -> "Packing"; else -> phase.replaceFirstChar { it.uppercase() }
}

/** Runs the core build (contract 4): collects its files, answers `voice` with Kokoro, and finishes into the story's build folder. */
class BuildController(private val app: Context, private val scope: CoroutineScope, private val store: StoryStore,
                      private val core: CoreHost, private val models: ModelStore) {
    private val _state = MutableStateFlow<BuildState>(BuildState.Idle)
    val state: StateFlow<BuildState> = _state.asStateFlow()
    @Volatile private var finish: CompletableDeferred<Pack>? = null
    @Volatile private var cancelled = false

    fun running() = _state.value is BuildState.Running

    fun meta(id: String): PackMeta? = PackMeta.read(store.packFile(id))

    fun cancel() { cancelled = true; core.cancel(); finish?.completeExceptionally(java.util.concurrent.CancellationException("cancelled")) }

    fun build(id: String, voice: Boolean) {
        if (running()) return
        val story = store.text(id) ?: return
        val variantDir = models.installed()?.let { models.dirOf(it) }
        if (voice && variantDir == null) { _state.value = BuildState.Failed(id, "The voice model is not installed."); return }
        cancelled = false
        _state.value = BuildState.Running(id, "Starting", 0, 0, voice)
        Jobs.begin(app, "Building your story")
        scope.launch(Dispatchers.Default) { run(id, story, voice, variantDir) }
    }

    private suspend fun run(id: String, story: String, voice: Boolean, modelDir: File?) {
        val staging = store.stagingDir(id).apply { deleteRecursively(); mkdirs() }
        val done = CompletableDeferred<Pack>().also { finish = it }
        val voices = Channel<CoreMessage.Voice>(Channel.UNLIMITED)
        val kokoro = if (voice && modelDir != null) Kokoro(modelDir) else null
        val worker = scope.launch(Dispatchers.Default) {
            for (v in voices) {
                try {
                    val (rate, b64) = kokoro!!.speak(v.text, v.voice, v.speed)
                    core.voiceResult(v.id, rate, b64)
                } catch (e: Throwable) { Log.e(TAG, "voice failed: ${v.id}", e); core.voiceFailed(v.id, e.message ?: "voice failed") }
            }
        }
        core.listener = { m -> handle(id, m, staging, voices, done, voice) }
        try {
            core.build(story, voice)
            val pack = done.await()
            update(id, "pack", 0, 0, voice, "Checking files")
            val meta = withContext(Dispatchers.IO) { finalize(id, staging, pack) }
            _state.value = BuildState.Done(id, meta)
            Jobs.end(app, "Story built", "${meta.files} files, ${meta.bytes / 1024} KB. Ready to send.")
        } catch (e: java.util.concurrent.CancellationException) {
            _state.value = BuildState.Idle; staging.deleteRecursively(); Jobs.end(app, "Build stopped", "Nothing was changed.")
        } catch (e: Throwable) {
            Log.e(TAG, "build failed", e)
            core.cancel(); staging.deleteRecursively()
            _state.value = BuildState.Failed(id, e.message ?: "The build failed.")
            Jobs.end(app, "Build failed", e.message ?: "")
        } finally {
            core.listener = null; voices.close(); worker.cancel(); kokoro?.close(); finish = null
        }
    }

    private fun update(id: String, phase: String, d: Int, t: Int, voice: Boolean, text: String? = null) {
        _state.value = BuildState.Running(id, phase, d, t, voice)
        Jobs.update(text ?: "${phaseName(phase)}, $d of $t", d, t)
    }

    private fun handle(id: String, m: CoreMessage, staging: File, voices: Channel<CoreMessage.Voice>, done: CompletableDeferred<Pack>, voice: Boolean) {
        when (m) {
            is CoreMessage.Progress -> update(id, m.phase, m.done, m.total, voice)
            is CoreMessage.Voice -> voices.trySend(m)
            is CoreMessage.File -> try {
                val out = File(staging, m.path.removePrefix("/"))
                require(out.canonicalPath.startsWith(staging.canonicalPath + File.separator)) { "Unsafe path ${m.path}" }
                out.parentFile?.mkdirs(); out.writeBytes(Base64.decode(m.b64, Base64.DEFAULT))
            } catch (e: Exception) { done.completeExceptionally(e) }
            is CoreMessage.Done -> done.complete(m.pack)
            is CoreMessage.Error -> done.completeExceptionally(IllegalStateException(m.message))
            else -> Log.d(TAG, "ignored $m")
        }
    }

    /** Checks every file the core listed, then swaps the staging folder in (full pack) or merges it (partial). */
    private fun finalize(id: String, staging: File, pack: Pack): PackMeta {
        for (f in pack.files) {
            val file = File(staging, f.path.removePrefix("/"))
            if (!file.isFile || (f.size > 0 && file.length() != f.size) || (f.sha1.isNotEmpty() && Manifest.sha1(file) != f.sha1))
                throw IllegalStateException("A built file is missing or damaged: ${f.path}")
        }
        val dest = store.buildDir(id)
        if (pack.full) { dest.deleteRecursively(); dest.parentFile?.mkdirs(); if (!staging.renameTo(dest)) throw IllegalStateException("Could not save the build.") }
        else { staging.copyRecursively(dest, overwrite = true); staging.deleteRecursively() }
        return PackMeta.of(pack).also { it.write(store.packFile(id)) }
    }

    companion object { private const val TAG = "CharmBuild" }
}
