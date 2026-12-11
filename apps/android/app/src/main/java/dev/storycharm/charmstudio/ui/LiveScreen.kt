package dev.storycharm.charmstudio.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.ble.BleState
import dev.storycharm.charmstudio.ble.CharmStatus
import dev.storycharm.charmstudio.charm.StoryIndex
import java.io.File

@Composable
fun LiveScreen() {
    val g = CharmApp.graph
    val state by g.ble.state.collectAsStateWithLifecycle()
    val status by g.ble.status.collectAsStateWithLifecycle()
    val reply by g.ble.lastReply.collectAsStateWithLifecycle()
    val index = g.currentStory?.let { id -> File(g.store.buildDir(id), "story.json").takeIf { it.isFile }?.readText()?.let(StoryIndex::parse) } ?: StoryIndex.EMPTY

    Page("Live") {
        item { ConnectCard() }
        item { LiveMirror() }
        if (state == BleState.Connected) {
            status?.let { s -> item { StatusCard(s) } }
            item { EventsCard(index, reply?.let { if (it is BleProtocol.Reply.Ok) "Done: ${it.cmd}" else "The charm said no: ${(it as BleProtocol.Reply.Err).cmd} ${it.reason}" }) }
            item { ByHandCard(status) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StatusCard(s: CharmStatus) = SectionCard("The charm now", icon = Ico.Sparkles) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(s.story.ifEmpty { "No story yet" }, style = MaterialTheme.typography.headlineSmall)
        Muted((if (s.chapter.isEmpty()) "" else "Chapter ${s.chapter} · ") + s.mode)
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (s.battery >= 0) Tag("${s.battery}%", Ico.Battery, if (s.battery < 20 && !s.usb) pal.bad else pal.good)
        if (s.usb) Tag("USB power", Ico.Bolt, pal.gold)
        if (s.fw.isNotEmpty()) Tag(s.fw, Ico.Chip)
    }
    if (s.total > 0) Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Bar(s.used / s.total.toFloat())
        Muted("${bytesText(s.used)} used, ${bytesText(s.total - s.used)} free")
    }
}

/** "shooting-star" as a person would write it. */
private fun nice(id: String) = id.replace('-', ' ').replace('_', ' ').replaceFirstChar { it.uppercase() }

@Composable
private fun EventsCard(index: StoryIndex, answer: String?) = SectionCard("Make it react", icon = Ico.Sparkles) {
    val ble = CharmApp.graph.ble
    Grid("Surprises", Ico.Sparkles, index.fx.ifEmpty { listOf("shooting-star", "dragon", "fireworks", "twinkle") }.map { nice(it) to BleProtocol.fx(it) })
    Grid("Places", Ico.Place, index.places.map { nice(it) to BleProtocol.place(it) })
    Grid("Show a chapter", Ico.Book, index.chapters.map { (id, title) -> title.ifEmpty { id } to BleProtocol.chapter(id) })
    Grid("Unlock tonight's", Ico.Unlock, index.events.map { nice(it) to BleProtocol.unlock(it) })
    Grid("Sounds", Ico.Note, index.sounds.map { it.first to BleProtocol.sound(it.second) })
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        SoftButton("Elf jingle", { ble.send(BleProtocol.sound("bark")) }, Modifier.weight(1f), icon = Ico.Bell)
        SoftButton("Wake it", { ble.send(BleProtocol.WAKE) }, Modifier.weight(1f), icon = Ico.Sun)
    }
    if (answer != null) Muted(answer)
}

/** Two equal buttons to a row; each sends its command. */
@Composable
private fun Grid(title: String, icon: ImageVector, items: List<Pair<String, String>>) {
    if (items.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Muted(title)
        items.chunked(2).forEach { row ->
            Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { (label, cmd) -> SoftButton(label, { CharmApp.graph.ble.send(cmd) }, Modifier.weight(1f).fillMaxHeight(), icon = icon) }
                if (row.size == 1) Spacer(Modifier.weight(1f))
            }
        }
    }
}

@Composable
private fun ByHandCard(s: CharmStatus?) = SectionCard("Wi-Fi by hand", icon = Ico.Wifi) {
    val ble = CharmApp.graph.ble
    if (s?.updateOpen == true) {
        Text("${s.ip}", style = MaterialTheme.typography.titleLarge.copy(fontFamily = FontFamily.Monospace))
        Text("PIN ${s.pin}", color = pal.accent, style = MaterialTheme.typography.titleLarge.copy(fontFamily = FontFamily.Monospace))
        SoftButton("Close update mode", { ble.send(BleProtocol.updateOn(false)) })
    } else {
        Muted("Sending a story opens Wi-Fi for you. This is only for trying by hand: it needs a home Wi-Fi set on the charm.")
        SoftButton("Open update mode", { ble.send(BleProtocol.updateOn(true)) }, icon = Ico.Wifi)
    }
    SoftButton("Set the charm's clock", {
        val now = System.currentTimeMillis()
        ble.send(BleProtocol.time(now / 1000, java.util.TimeZone.getDefault().getOffset(now) / 1000))
    }, icon = Ico.Clock)
}
