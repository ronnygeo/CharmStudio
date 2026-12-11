package dev.storycharm.charmstudio.build

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import dev.storycharm.charmstudio.MainActivity
import dev.storycharm.charmstudio.R

/** The one long job running now (a build or the voice download), shown as a progress notification. */
object Jobs {
    data class Info(val title: String, val text: String, val done: Int, val total: Int)

    private val _current = MutableStateFlow<Info?>(null)
    val current: StateFlow<Info?> = _current.asStateFlow()

    const val CH_PROGRESS = "progress"
    const val CH_DONE = "done"

    fun begin(ctx: Context, title: String) {
        _current.value = Info(title, "Starting", 0, 0)
        ContextCompat.startForegroundService(ctx, Intent(ctx, JobService::class.java))
    }

    fun update(text: String, done: Int = 0, total: Int = 0) { _current.value = _current.value?.copy(text = text, done = done, total = total) }

    /** Ends the job and leaves a quiet "finished" notification, because nobody is watching a background build. */
    fun end(ctx: Context, title: String, text: String) {
        _current.value = null
        val n = NotificationCompat.Builder(ctx, CH_DONE).setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title).setContentText(text).setAutoCancel(true).setContentIntent(open(ctx)).build()
        try { ctx.getSystemService(NotificationManager::class.java).notify(2, n) } catch (_: SecurityException) {}
    }

    fun channels(ctx: Context) {
        val m = ctx.getSystemService(NotificationManager::class.java)
        m.createNotificationChannel(NotificationChannel(CH_PROGRESS, "Build progress", NotificationManager.IMPORTANCE_LOW))
        m.createNotificationChannel(NotificationChannel(CH_DONE, "Finished", NotificationManager.IMPORTANCE_DEFAULT))
    }

    fun open(ctx: Context): PendingIntent = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    fun notification(ctx: Context, i: Info?): Notification {
        val b = NotificationCompat.Builder(ctx, CH_PROGRESS).setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(i?.title ?: "Charm Studio").setContentText(i?.text ?: "Working").setOngoing(true)
            .setOnlyAlertOnce(true).setContentIntent(open(ctx))
        if (i != null && i.total > 0) b.setProgress(i.total, i.done, false) else b.setProgress(0, 0, true)
        return b.build()
    }
}

/** Keeps the process alive and the notification current while a [Jobs] job runs. */
class JobService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    // GOT: a foreground service alone lets the processor sleep with the screen off, and a build then crawls.
    private val awake by lazy { getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "CharmStudio:job").apply { setReferenceCounted(false) } }

    override fun onBind(i: Intent?): IBinder? = null

    @android.annotation.SuppressLint("InlinedApi")
    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        ServiceCompat.startForeground(this, 1, Jobs.notification(this, Jobs.current.value), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        awake.acquire(2 * 60 * 60 * 1000L)   // released when the job ends; the limit is only a backstop
        scope.launch {
            Jobs.current.collect { info ->
                if (info == null) { stopSelf() }
                else getSystemService(NotificationManager::class.java).notify(1, Jobs.notification(this@JobService, info))
                delay(500)   // WHY: Android drops updates past a few a second; the flow keeps only the newest anyway
            }
        }
        return START_NOT_STICKY
    }

    override fun onDestroy() { scope.cancel(); awake.release() }
}
