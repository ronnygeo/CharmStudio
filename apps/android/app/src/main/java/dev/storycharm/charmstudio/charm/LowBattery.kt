package dev.storycharm.charmstudio.charm

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import dev.storycharm.charmstudio.ble.CharmStatus

/** When to warn about a low charm battery (contract 3b): once per discharge, and again only after the charm has
 *  been on USB power or back at 25% or more. */
class LowBatteryRule(var armed: Boolean = true) {
    fun shouldWarn(s: CharmStatus): Boolean {
        if (s.usb || s.chg == 1 || s.battery >= 25) { armed = true; return false }
        if (!s.isLow || !armed) return false
        armed = false
        return true
    }
}

/** Posts the phone's notification. The phone learns the level only while connected, so it can be late. Without the
 *  notification permission it stays quiet: the battery card still shows the warning. */
class LowBatteryAlert(private val ctx: Context, private val prefs: SharedPreferences) {
    private val rule = LowBatteryRule(prefs.getBoolean(KEY, true))

    fun seen(s: CharmStatus) {
        val warn = rule.shouldWarn(s)
        prefs.edit().putBoolean(KEY, rule.armed).apply()
        if (!warn) return
        Log.d("CharmStudio", "LowBattery: [seen] warn bat=${s.battery}")
        if (Build.VERSION.SDK_INT >= 33 && ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            Log.d("CharmStudio", "LowBattery: [seen] skipped=no notification permission"); return
        }
        val m = ctx.getSystemService(NotificationManager::class.java) ?: return
        m.createNotificationChannel(NotificationChannel(CHANNEL, "Charm battery", NotificationManager.IMPORTANCE_DEFAULT))
        m.notify(4201, NotificationCompat.Builder(ctx, CHANNEL).setSmallIcon(android.R.drawable.stat_sys_warning)
            .setContentTitle("The charm's battery is low").setContentText("It is at ${s.battery}%. Plug it in tonight.").setAutoCancel(true).build())
    }

    private companion object { const val KEY = "lowBatteryArmed"; const val CHANNEL = "charm_battery" }
}
