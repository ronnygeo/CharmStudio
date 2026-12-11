package dev.storycharm.charmstudio

import android.app.Application
import android.content.Context
import androidx.core.content.edit
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import dev.storycharm.charmstudio.ble.CharmBle
import dev.storycharm.charmstudio.build.BuildController
import dev.storycharm.charmstudio.build.Jobs
import dev.storycharm.charmstudio.charm.DirectLink
import dev.storycharm.charmstudio.charm.SendController
import dev.storycharm.charmstudio.charm.Transfer
import dev.storycharm.charmstudio.core.CoreHost
import dev.storycharm.charmstudio.story.StoryStore
import dev.storycharm.charmstudio.voice.ModelState
import dev.storycharm.charmstudio.voice.ModelStore
import dev.storycharm.charmstudio.voice.VoiceVariant
import dev.storycharm.charmstudio.story.Importer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/** Everything the screens share. Built once; nothing here talks to the network on its own. */
class AppGraph(app: Application) {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
    val prefs = app.getSharedPreferences("charm", Context.MODE_PRIVATE)
    val store = StoryStore(app)
    val core = CoreHost(app)
    val models = ModelStore(app)
    val build = BuildController(app, scope, store, core, models)
    val ble = CharmBle(app)
    val batteryLog = dev.storycharm.charmstudio.charm.BatteryLog(app.getSharedPreferences("charm_stats", android.content.Context.MODE_PRIVATE))
    val lowBattery = dev.storycharm.charmstudio.charm.LowBatteryAlert(app, app.getSharedPreferences("charm_stats", android.content.Context.MODE_PRIVATE))
    val direct = DirectLink(app)
    private val transfer = Transfer(ble, direct)
    val link = SendController(scope, store, transfer::open)
    private val picked = MutableStateFlow<String?>(null)
    /** Set when a story was just added, so the Story screen can select it. */
    val added: StateFlow<String?> = picked.asStateFlow()
    val importer = Importer(app.contentResolver, scope, store) { currentStory = it.id; picked.value = it.id }
    private val ctx = app

    fun installVoice(v: VoiceVariant) {
        if (models.state.value is ModelState.Downloading) return
        Jobs.begin(ctx, "Downloading the narrator voice")
        val watch = scope.launch {
            models.state.collect { s ->
                when (s) {
                    is ModelState.Downloading -> Jobs.update("${s.have / 1_000_000} of ${s.total / 1_000_000} MB", (s.have / 100_000).toInt(), (s.total / 100_000).toInt())
                    ModelState.Checking -> Jobs.update("Checking the download")
                    ModelState.Unpacking -> Jobs.update("Unpacking")
                    else -> {}
                }
            }
        }
        scope.launch(Dispatchers.IO) {
            models.install(v)
            watch.cancel()
            val ok = models.state.value is ModelState.Ready
            Jobs.end(ctx, if (ok) "Voice ready" else "Voice not installed", if (ok) "You can build with the narrator now." else "Open Charm Studio to try again.")
        }
    }

    var host: String get() = prefs.getString("host", "") ?: ""; set(v) { prefs.edit { putString("host", v) } }
    var currentStory: String? get() = prefs.getString("story", null); set(v) { prefs.edit { putString("story", v) } }
    var voiceOn: Boolean get() = prefs.getBoolean("voice", true); set(v) { prefs.edit { putBoolean("voice", v) } }
}

class CharmApp : Application() {
    override fun onCreate() {
        super.onCreate()
        graph = AppGraph(this)
        Jobs.channels(this)
    }

    companion object {
        lateinit var graph: AppGraph; private set
        internal fun install(g: AppGraph) { graph = g }
    }
}
