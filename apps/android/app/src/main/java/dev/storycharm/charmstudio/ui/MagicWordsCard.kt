package dev.storycharm.charmstudio.ui

import android.content.Context
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.ble.BleState
import dev.storycharm.charmstudio.core.StoryDay
import dev.storycharm.charmstudio.story.MagicLog

/** The grown-up's card for the morning door (contract 2j): today's word behind a tap, "Gave it" with a star,
 *  "Open the door" over Bluetooth, and every day with a star where the word was given. */
@Composable
fun MagicWordsCard(storyId: String, allDays: List<StoryDay>) {
    val ctx = LocalContext.current
    val log = remember(storyId) { MagicLog(ctx.getSharedPreferences(MagicLog.PREFS, Context.MODE_PRIVATE), storyId) }
    var given by remember(storyId) { mutableStateOf(log.given()) }
    var revealed by remember { mutableStateOf(false) }
    var showAll by remember { mutableStateOf(false) }
    val ble = CharmApp.graph.ble
    val state by ble.state.collectAsState()
    val reply by ble.lastReply.collectAsState()
    val days = allDays.filter { it.word.isNotEmpty() }
    val today = MagicLog.today()
    val day = days.firstOrNull { it.date == today } ?: days.firstOrNull { it.date >= today }

    SectionCard("Magic words", icon = Ico.Key) {
        if (day == null) Muted("Every day has been opened.") else {
            Muted(if (day.date == today) "Today: ${day.title}" else "Next: ${day.title}, ${day.date}")
            Box(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(pal.gold.copy(alpha = 0.13f)).clickable { revealed = !revealed }
                .padding(18.dp).animateContentSize(), contentAlignment = Alignment.Center) {
                if (revealed) Text(day.word, color = pal.gold, style = MaterialTheme.typography.headlineMedium)
                else IconText("Tap to see the word", Ico.Eye, pal.gold, MaterialTheme.typography.titleMedium)
            }
            Muted("Share it when the moment is right. The charm opens on any whisper, so the word is your ritual.")
            val done = day.date in given
            SoftButton(if (done) "Given" else "I gave it", { given = log.toggle(day.date) }, icon = if (done) Ico.StarFull else Ico.Star, tint = if (done) pal.gold else pal.accent)
            if (day.date == today) SoftButton("Open the door", { ble.send(BleProtocol.DOOR_OPEN) }, enabled = state == BleState.Connected, icon = Ico.Door)
            (reply as? BleProtocol.Reply.Ok)?.takeIf { it.cmd == "door" }?.let { Muted("The charm: door ${it.payload}") }
            (reply as? BleProtocol.Reply.Err)?.takeIf { it.cmd == "door" }?.let { Muted("The charm: ${it.reason}") }
        }
        Fold(showAll, { showAll = !showAll }) { Text("${given.size} of ${days.size} words given", color = pal.accent, style = MaterialTheme.typography.bodyLarge) }
        if (showAll) Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            days.forEach { d ->
                Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
                    val star = d.date in given
                    Icon(if (star) Ico.StarFull else Ico.Star, if (star) "Given" else null, Modifier.size(16.dp), if (star) pal.gold else pal.line)
                    Text(d.date.substring(5), color = pal.quiet, style = MaterialTheme.typography.bodySmall)
                    Text(d.title, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (d.date <= today) Text(d.word, style = MaterialTheme.typography.titleSmall)
                }
            }
        }
    }
}
