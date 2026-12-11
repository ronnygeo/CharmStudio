package dev.storycharm.charmstudio.story

import android.content.ContentResolver
import android.content.Intent
import android.net.Uri
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

sealed interface ImportState {
    data object Idle : ImportState
    data class Working(val what: String) : ImportState
    data class Failed(val why: String) : ImportState
    /** A link arrived (shared or typed). Nothing is fetched until the parent confirms the host. */
    data class AskUrl(val url: String, val host: String) : ImportState
}

/** Every way a story gets in: file picker, share/open intents, paste, link. Each ends in one new [StoryEntry]. */
class Importer(private val cr: ContentResolver, private val scope: CoroutineScope, private val store: StoryStore,
               private val onAdded: (StoryEntry) -> Unit) {
    private val _state = MutableStateFlow<ImportState>(ImportState.Idle)
    val state: StateFlow<ImportState> = _state.asStateFlow()

    fun dismiss() { _state.value = ImportState.Idle }

    private fun add(i: Imported) { onAdded(store.add(i.text, i.source)); _state.value = ImportState.Idle }

    private fun run(what: String, body: () -> Imported) {
        _state.value = ImportState.Working(what)
        scope.launch(Dispatchers.IO) {
            try { add(body()) }
            catch (e: ImportException) { _state.value = ImportState.Failed(e.message ?: "That did not work.") }
            catch (e: Exception) { _state.value = ImportState.Failed("Could not read that: ${e.message ?: e.javaClass.simpleName}") }
        }
    }

    fun fromText(text: String, source: String = "pasted") {
        StoryText.asUrl(text)?.let { askUrl(it); return }
        run("Reading") { StoryText.requireStory(text, source) }
    }

    fun fromUri(uri: Uri) = run("Reading the file") {
        val s = cr.openInputStream(uri) ?: throw ImportException("Could not open that file.")
        StoryText.requireStory(s.use(StoryText::readLimited), "file")
    }

    fun askUrl(url: String) {
        val host = StoryText.hostOf(url)
        _state.value = if (host == null || !(url.startsWith("https://") || url.startsWith("http://")))
            ImportState.Failed("That is not a web link.") else ImportState.AskUrl(url.trim(), host)
    }

    fun fetch(url: String) = run("Fetching from ${StoryText.hostOf(url) ?: "the link"}") { StoryText.fetch(url) }

    /** Share (ACTION_SEND) and open-with (ACTION_VIEW) intents. */
    fun fromIntent(i: Intent): Boolean {
        when (i.action) {
            Intent.ACTION_SEND -> {
                @Suppress("DEPRECATION") val stream: Uri? = if (android.os.Build.VERSION.SDK_INT >= 33)
                    i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java) else i.getParcelableExtra(Intent.EXTRA_STREAM)
                val text = i.getStringExtra(Intent.EXTRA_TEXT)
                when { stream != null -> fromUri(stream); text != null -> fromText(text, "shared"); else -> return false }
            }
            Intent.ACTION_VIEW -> {
                val d = i.data ?: return false
                if (d.scheme == "https" || d.scheme == "http") askUrl(d.toString()) else fromUri(d)
            }
            else -> return false
        }
        return true
    }
}
