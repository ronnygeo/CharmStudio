package dev.storycharm.charmstudio.charm

import android.content.SharedPreferences
import android.util.Log
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import dev.storycharm.charmstudio.ble.CharmStatus
import org.json.JSONArray
import org.json.JSONObject

/** The charm's battery over time, kept on this phone (one sample per 5 minutes, or on a change of level or
 *  charging; 7 days). Nothing leaves the phone. */
class BatteryLog(private val prefs: SharedPreferences, private val now: () -> Long = System::currentTimeMillis) {
    data class Sample(val t: Long, val bat: Int, val usb: Boolean, val mv: Int?)

    private val _samples = MutableStateFlow(load())
    val samples: StateFlow<List<Sample>> = _samples.asStateFlow()
    private val _last = MutableStateFlow<Pair<CharmStatus, Long>?>(null)
    val last: StateFlow<Pair<CharmStatus, Long>?> = _last.asStateFlow()

    fun record(s: CharmStatus) {
        val t = now(); _last.value = s to t
        val prev = _samples.value.lastOrNull()
        val changed = prev == null || prev.bat != s.battery || prev.usb != s.usb
        if (!changed && t - prev!!.t < 300_000) return
        val next = (_samples.value + Sample(t, s.battery, s.usb, s.mv)).filter { t - it.t <= 7 * 86_400_000L }
        _samples.value = next
        prefs.edit().putString(KEY, JSONArray(next.map { JSONObject().put("t", it.t).put("b", it.bat).put("u", it.usb).put("mv", it.mv ?: -1) }).toString()).apply()
        Log.d("CharmStudio", "BatteryLog: [record] bat=${s.battery} usb=${s.usb} mv=${s.mv} samples=${next.size}")
    }

    /** Percent per hour over the last stretch on battery (negative while draining); null with under 30 min of data. */
    fun drainPerHour(): Double? {
        val run = _samples.value.reversed().takeWhile { !it.usb }
        val newest = run.firstOrNull() ?: return null; val oldest = run.last()
        val hours = (newest.t - oldest.t) / 3_600_000.0
        return if (hours < 0.5) null else (newest.bat - oldest.bat) / hours
    }

    private fun load(): List<Sample> = try {
        val a = JSONArray(prefs.getString(KEY, "[]"))
        (0 until a.length()).map { val o = a.getJSONObject(it); Sample(o.getLong("t"), o.getInt("b"), o.getBoolean("u"), o.getInt("mv").takeIf { m -> m >= 0 }) }
    } catch (e: Exception) { emptyList() }

    companion object { const val KEY = "battery_log" }
}
