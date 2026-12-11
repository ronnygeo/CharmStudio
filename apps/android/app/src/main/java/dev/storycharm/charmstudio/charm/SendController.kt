package dev.storycharm.charmstudio.charm

import android.util.Log
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import dev.storycharm.charmstudio.build.PackMeta
import dev.storycharm.charmstudio.story.StoryStore
import java.io.File

sealed interface LinkState {
    data object Idle : LinkState
    data class Working(val what: String) : LinkState
    data class Connected(val info: CharmInfo) : LinkState
    data class Planned(val plan: SendPlan) : LinkState
    data class Sending(val p: SendProgress) : LinkState
    data class Done(val sent: Int, val kept: Int, val removed: Int) : LinkState
    data class Flashing(val sentBytes: Long, val total: Long) : LinkState
    data object Flashed : LinkState
    data class Failed(val why: String, val retry: Boolean) : LinkState
    /** The phone would not join the charm's network by itself: show it, let the parent join in Settings. */
    data class NeedJoin(val info: dev.storycharm.charmstudio.ble.LinkInfo) : LinkState
}

/** How the next transfer reaches the charm. Auto = the charm's direct link (or home Wi-Fi); Manual = a typed address. */
sealed interface Dest { data class Manual(val host: String, val pin: String) : Dest; data object Auto : Dest }

/** Talks to the charm over Wi-Fi: check, plan, send a build, send firmware. One thing at a time. */
class SendController(private val scope: CoroutineScope, private val store: StoryStore,
                     /** Opens a route for a destination (joins the charm's network when needed). May throw [JoinRefused]. */
                     private val opener: suspend (Dest) -> Route) {
    private val _state = MutableStateFlow<LinkState>(LinkState.Idle)
    val state: StateFlow<LinkState> = _state.asStateFlow()
    private var job: Job? = null
    @Volatile private var api: CharmHttp? = null
    private var pending: ((Route) -> Unit)? = null

    fun busy() = job?.isActive == true

    private fun launch(what: String, dest: Dest, body: (Route) -> Unit) {
        if (busy()) return
        _state.value = LinkState.Working(what)
        pending = body
        job = scope.launch(Dispatchers.IO) { runWith(dest, body) }
    }

    private fun runWith(dest: Dest, body: (Route) -> Unit) {
        var route: Route? = null
        try {
            route = kotlinx.coroutines.runBlocking { opener(dest) }
            body(route)
        } catch (e: JoinRefused) { _state.value = LinkState.NeedJoin(e.info) }
        catch (e: CancelledException) { _state.value = LinkState.Idle }
        catch (e: Exception) { Log.w(TAG, "link failed", e); _state.value = LinkState.Failed(e.message ?: "Something went wrong.", true) }
        finally { try { route?.close?.invoke() } catch (_: Exception) {} }
    }

    private fun http(r: Route) = CharmHttp(r.host, r.pin, r.port, r.sockets).also { api = it }

    fun cancel() { api?.abort() }
    fun reset() { if (!busy()) _state.value = LinkState.Idle }

    /** After the parent joined the charm's network in Settings: carry on over the default network. */
    fun continueJoined(info: dev.storycharm.charmstudio.ble.LinkInfo) {
        val body = pending ?: return
        if (busy()) return
        _state.value = LinkState.Working("Sending")
        job = scope.launch(Dispatchers.IO) { runWith(Dest.Manual(info.ip, info.pin), body) }
    }

    fun check(dest: Dest) = launch("Talking to the charm", dest) { r -> _state.value = LinkState.Connected(http(r).info()) }

    /** Compare a story's build with what the charm holds. */
    fun plan(dest: Dest, storyId: String) = launch("Comparing with the charm", dest) { r ->
        val root = store.buildDir(storyId)
        val meta = PackMeta.read(store.packFile(storyId))
        if (!root.isDirectory || meta == null) throw CharmException("Build this story first.")
        _state.value = LinkState.Planned(CharmSender(http(r), root, meta.full).plan())
    }

    fun send(dest: Dest, storyId: String) = launch("Connecting to the charm", dest) { r ->
        val root = store.buildDir(storyId)
        val meta = PackMeta.read(store.packFile(storyId)) ?: throw CharmException("Build this story first.")
        val sender = CharmSender(http(r), root, meta.full)
        val plan = sender.plan()
        plan.problem?.let { throw CharmException(it) }
        sender.run(plan) { _state.value = LinkState.Sending(it) }
        _state.value = LinkState.Done(plan.send.size, plan.same, plan.gone.size)
    }

    fun flash(dest: Dest, bin: File) = launch("Connecting to the charm", dest) { r ->
        val total = bin.length()
        http(r).firmware(bin) { _state.value = LinkState.Flashing(it, total) }
        _state.value = LinkState.Flashed
    }

    companion object { private const val TAG = "CharmLink" }
}
