package dev.storycharm.charmstudio.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.ble.BleState
import dev.storycharm.charmstudio.story.MagicLog
import dev.storycharm.charmstudio.story.StoryFrames
import java.io.File
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.runtime.rememberCoroutineScope
import kotlinx.coroutines.launch

/** "Dec 2" from "2026-12-02"; "any" for a chapter with no date. */
private fun short(ymd: String?): String {
    if (ymd == null) return "any"
    val m = listOf("Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec")
    return try { m[ymd.substring(5, 7).toInt() - 1] + " " + ymd.substring(8).toInt() } catch (e: Exception) { ymd }
}

/** Swipe through every day of a built story, as the charm shows it: show one now, make one today's story (pin),
 *  and go back to the calendar. */
@Composable
fun StoryPreview(buildDir: File, onClose: () -> Unit) {
    val days = remember(buildDir) { StoryFrames.days(buildDir) }
    val today = MagicLog.today()
    val pager = rememberPagerState(initialPage = days.indexOfFirst { (it.date ?: "") >= today }.coerceAtLeast(0)) { days.size }
    val ble = CharmApp.graph.ble
    val state by ble.state.collectAsStateWithLifecycle()
    val reply by ble.lastReply.collectAsStateWithLifecycle()
    var pinned by remember { mutableStateOf<String?>(null) }
    val connected = state == BleState.Connected
    LaunchedEffect(connected) { if (connected) ble.send(BleProtocol.PIN_QUERY) }
    LaunchedEffect(reply) { (reply as? BleProtocol.Reply.Ok)?.takeIf { it.cmd == "pin" }?.let { pinned = it.payload.ifEmpty { "off" } } }
    SubPage("Preview the days", onClose) {
        Column(Modifier.fillMaxSize().padding(horizontal = 16.dp), Arrangement.spacedBy(12.dp), Alignment.CenterHorizontally) {
            pinned?.takeIf { it != "off" }?.let { p ->
                SectionCard(tone = Tone.Warn) {
                    IconText("The charm is showing ${days.firstOrNull { it.id == p }?.title ?: p} instead of the calendar.", Ico.Pin)
                    SoftButton("Back to the calendar", { ble.send(BleProtocol.PIN_OFF) }, enabled = connected, icon = Ico.Clock, tint = pal.gold)
                }
            }
            if (days.isEmpty()) { Muted("Build the story first: the preview reads the finished build."); return@Column }
            val scope = rememberCoroutineScope()
            // Every day as a numbered chip: tap one to jump straight to it (quick when it's urgent).
            LazyRow(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                itemsIndexed(days) { i, d -> DayChip(i, short(d.date), i == pager.currentPage, pinned == d.id) { scope.launch { pager.animateScrollToPage(i) } } }
            }
            HorizontalPager(pager, Modifier.weight(1f).widthIn(max = 640.dp), pageSpacing = 16.dp) { i ->
                val d = days[i]
                val bmp = remember(d.clip) { StoryFrames.bitmap(buildDir, d.clip) }
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    SectionCard {
                        if (bmp != null) Image(bmp.asImageBitmap(), "The picture for ${d.title}", Modifier.fillMaxWidth().aspectRatio(466f / 284f)
                            .clip(RoundedCornerShape(topStartPercent = 50, topEndPercent = 50, bottomStartPercent = 5, bottomEndPercent = 5)), contentScale = ContentScale.Crop)
                        Tag(if (d.date == null) "Any day" else short(d.date), Ico.Clock, pal.gold)
                        Text(d.title, style = MaterialTheme.typography.titleLarge)
                        if (d.letter.isNotEmpty()) Text(d.letter, color = pal.gold, style = MaterialTheme.typography.titleMedium)
                        d.pages.forEach { Text(it, style = MaterialTheme.typography.bodyLarge) }
                        if (d.found.isNotEmpty()) Text(d.found, fontStyle = FontStyle.Italic, style = MaterialTheme.typography.bodyLarge)
                        if (d.after.isNotEmpty()) Muted(d.after)
                    }
                    SoftButton("Show day ${i + 1} now", { ble.send(BleProtocol.chapter(d.id)) }, enabled = connected, icon = Ico.Play)
                    BigButton(if (pinned == d.id) "Day ${i + 1} is today's story" else "Make day ${i + 1} today's story", { ble.send(BleProtocol.pin(d.id)) },
                        enabled = connected && pinned != d.id, icon = Ico.Pin)
                    if (!connected) Muted("Connect the charm (Charm tab) to show or pin a day.")
                }
            }
            Muted("${pager.currentPage + 1} of ${days.size}  ·  swipe for the next day", Modifier.padding(bottom = 10.dp))
        }
    }
}

@Composable
private fun DayChip(i: Int, date: String, on: Boolean, pinned: Boolean, go: () -> Unit) {
    val ink = if (on) onTint(pal.accent) else pal.text
    Column(Modifier.width(52.dp).clip(RoundedCornerShape(12.dp)).background(if (on) pal.accent else if (pinned) pal.gold.copy(alpha = 0.3f) else pal.card)
        .clickable(onClick = go).padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Text("${i + 1}", color = ink, style = MaterialTheme.typography.titleMedium)
        Text(date, color = ink, style = MaterialTheme.typography.labelSmall)
    }
}
