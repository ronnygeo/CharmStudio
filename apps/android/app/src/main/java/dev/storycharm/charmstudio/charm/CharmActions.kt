package dev.storycharm.charmstudio.charm

import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull
import dev.storycharm.charmstudio.AppGraph
import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.ble.BleState
import dev.storycharm.charmstudio.ble.CharmStatus
import org.json.JSONObject
import java.io.File

/** Runs a [CharmLink] over the bonded Bluetooth link, as the Live screen does, and answers in one sentence. */
object CharmActions {
    class Failure(message: String) : Exception(message)

    /** The build of the story on the charm when its status names one, else the story picked in the app. */
    fun currentIndex(g: AppGraph): StoryIndex {
        val builds = g.store.list().map { g.store.buildDir(it.id) }.filter { File(it, "story.json").isFile }
        val on = g.ble.status.value?.story.orEmpty()
        val named = if (on.isEmpty()) null else builds
            .filter { d -> try { JSONObject(File(d, "story.json").readText()).optString("title") == on } catch (e: Exception) { false } }
            .maxByOrNull { File(it, "story.json").lastModified() }
        val dir = named ?: g.currentStory?.let { g.store.buildDir(it) }?.takeIf { File(it, "story.json").isFile }
        return dir?.let { StoryIndex.parse(File(it, "story.json").readText()) } ?: StoryIndex.EMPTY
    }

    /** Connects to the bonded charm if needed. True when this call made the link, so the caller lets it go after:
     *  a linked phone keeps the charm from its deep sleep (contract 3c). */
    suspend fun connect(g: AppGraph, timeoutMs: Long = 12_000): Boolean {
        if (g.ble.state.value == BleState.Connected) return false
        if (!g.ble.autoConnect()) throw Failure("Charm Studio isn't paired with the charm yet. Open the Live screen once, near the charm.")
        when (val s = withTimeoutOrNull(timeoutMs) { g.ble.state.first { it == BleState.Connected || it is BleState.Failed } }) {
            null -> { g.ble.disconnect(); throw Failure("The charm isn't nearby or is asleep. Press its button and try again.") }
            is BleState.Failed -> throw Failure(s.why)
            else -> {}
        }
        return true
    }

    /** Checks an id against the story so a stale shortcut says so instead of sending something the charm refuses. */
    fun check(l: CharmLink, index: StoryIndex) {
        if (index == StoryIndex.EMPTY) return   // no build on this phone for the charm's story: let the charm judge
        val ok = when (l) {
            is CharmLink.Surprise -> l.id in index.fx
            is CharmLink.Place -> l.id in index.places
            is CharmLink.Chapter -> index.chapters.any { it.first == l.id }
            is CharmLink.Pin -> index.chapters.any { it.first == l.id }
            is CharmLink.Unlock -> l.event in index.events
            else -> true
        }
        if (!ok) throw Failure("The story on the charm has no ${what(l)} called that any more.")
    }

    private fun what(l: CharmLink) = when (l) { is CharmLink.Surprise -> "surprise"; is CharmLink.Place -> "place"; is CharmLink.Unlock -> "mission"; else -> "chapter" }

    suspend fun run(g: AppGraph, l: CharmLink): String {
        check(l, currentIndex(g))
        val ours = connect(g)
        try {
            val cmd = l.command
            if (cmd == null) {
                val s = withTimeoutOrNull(4_000) { while (g.ble.status.value == null) delay(150); g.ble.status.value }
                    ?: throw Failure("The charm didn't say how it is. Try again near it.")
                return statusSentence(s)
            }
            return when (val r = g.ble.call(cmd)) {
                is BleProtocol.Reply.Err -> "The charm said no${if (r.reason.isEmpty()) "" else ": ${r.reason}"}."
                is BleProtocol.Reply.Ok -> done(l, r.payload)
            }
        } finally {
            if (ours) g.ble.disconnect()
        }
    }

    fun done(l: CharmLink, payload: String = ""): String = when (l) {
        CharmLink.Status -> ""
        CharmLink.Bark -> "The elf said hello."
        is CharmLink.Surprise -> "${title(l.id)} is playing on the charm."
        is CharmLink.Place -> "The charm went to ${title(l.id)}."
        is CharmLink.Chapter -> "The charm is showing chapter ${l.id}."
        is CharmLink.Unlock -> "${title(l.event)} is unlocked."
        CharmLink.DoorOpen -> when { "already" in payload -> "Today's door was already open."; "none" in payload -> "This story has no door today."; else -> "The door is open." }
        is CharmLink.Pin -> "Chapter ${l.id} is today's story now."
        CharmLink.PinOff -> "The charm is back on the calendar."
    }

    fun title(id: String) = id.replace('-', ' ').replaceFirstChar { it.uppercase() }

    fun statusSentence(s: CharmStatus): String = buildString {
        append(if (s.story.isEmpty()) "The charm has no story yet." else "The charm is showing ${s.story}${if (s.chapter.isEmpty()) "" else ", chapter ${s.chapter}"}.")
        if (s.mode.isNotEmpty()) append(" It is on: ${s.mode}.")
        if (s.battery > 0) append(" Battery ${s.battery}%${if (s.usb) ", on USB power" else ""}${if (s.isLow) ", low: plug it in tonight" else ""}.")
        s.found?.let { append(" $it found so far.") }
    }
}
