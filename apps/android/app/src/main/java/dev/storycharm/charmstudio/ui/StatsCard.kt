package dev.storycharm.charmstudio.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.ble.CharmStatus

/** Battery and health: live while connected, the last known values otherwise, and the battery over the last day. */
@Composable
fun StatsCard() {
    val g = CharmApp.graph
    val live by g.ble.status.collectAsStateWithLifecycle()
    val last by g.batteryLog.last.collectAsStateWithLifecycle()
    val samples by g.batteryLog.samples.collectAsStateWithLifecycle()
    val s = live ?: last?.first
    SectionCard("Battery and health", icon = Ico.Heart) {
        if (s == null || s.battery < 0) { Muted("Connect to the charm to see its battery, charging and storage. The phone keeps a battery history from then on."); return@SectionCard }
        val gold = pal.gold; val good = pal.good; val bad = pal.bad
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(18.dp)) {
            Box(Modifier.size(84.dp), contentAlignment = Alignment.Center) {
                val track = pal.field
                Canvas(Modifier.size(74.dp)) {
                    drawArc(track, 0f, 360f, false, style = Stroke(10.dp.toPx()))
                    drawArc(if (s.battery <= 15) bad else if (s.chg == 1) gold else good, -90f, 3.6f * s.battery.coerceIn(0, 100), false, style = Stroke(10.dp.toPx(), cap = StrokeCap.Round))
                }
                Text("${s.battery}%", style = MaterialTheme.typography.titleLarge)
            }
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Bold(when (s.chg) { 1 -> "Charging"; 2 -> "Full"; else -> if (s.usb) "On USB power" else "On battery" })
                s.mv?.let { Fact(Ico.Bolt, "%.2f V".format(it / 1000.0)) }
                s.tc?.let { Fact(Ico.Thermometer, "$it °C" + if (it >= 45) ", warm: charging slows" else "") }
                runtime(s)?.let { Fact(Ico.Hourglass, "$it") }
            }
        }
        if (s.isLow) IconText("Battery low: plug the charm in tonight.", Ico.Battery, bad, MaterialTheme.typography.titleSmall)
        HorizontalDivider(color = pal.line)
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (s.total > 0) Line("Story space", "%.1f of %.1f MB  ·  %d%%".format(s.used / 1048576.0, s.total / 1048576.0, s.used * 100 / s.total))
            s.found?.let { Line("Shards found", "$it") }
            if (s.chapter.isNotEmpty()) Line("Today", "${s.chapter} · ${s.mode}")
            s.up?.let { Line("Awake", if (it < 60) "$it min" else "${it / 60} h ${it % 60} min") }
            if (s.fw.isNotEmpty()) Line("Software", s.fw)
        }
        if (live == null) last?.second?.let { Muted("Last seen ${android.text.format.DateUtils.getRelativeTimeSpanString(it)}. Wake the charm to refresh.") }
        val day = samples.filter { System.currentTimeMillis() - it.t <= 86_400_000L }
        if (day.size >= 2) {
            val line = pal.accent
            Canvas(Modifier.fillMaxWidth().height(90.dp)) {
                val t0 = day.first().t.toFloat(); val span = (day.last().t - day.first().t).coerceAtLeast(1).toFloat()
                fun pt(i: Int) = Offset((day[i].t - t0) / span * size.width, size.height * (1f - day[i].bat / 100f))
                for (i in 1 until day.size) drawLine(line, pt(i - 1), pt(i), 3f)
                day.indices.filter { day[it].usb }.forEach { drawCircle(gold, 4f, pt(it)) }
            }
            Muted("The last 24 hours. Gold dots: charging.")
        }
    }
}

@Composable
private fun Fact(icon: ImageVector, text: String) = IconText(text, icon, pal.quiet, MaterialTheme.typography.bodyMedium)

@Composable
private fun Line(name: String, value: String) = Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
    Muted(name, Modifier.width(104.dp))
    Text(value, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
}

private fun runtime(s: CharmStatus): String? {
    if (s.usb) return null
    val rate = CharmApp.graph.batteryLog.drainPerHour() ?: return null
    if (rate > -0.5) return null
    val h = s.battery / -rate
    return "About " + (if (h < 1) "${(h * 60).toInt()} min" else "%.1f h".format(h)) + " of play left"
}
