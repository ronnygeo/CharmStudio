package dev.storycharm.charmstudio.ui

import android.content.Context
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.ble.BleState

/** The interactive guide: tap the charm's buttons to learn them, read short sections, and try things on the charm. */
@Composable
fun GuideScreen() {
    val ctx = LocalContext.current
    val prefs = remember { ctx.getSharedPreferences("guide", Context.MODE_PRIVATE) }
    var read by remember { mutableStateOf(prefs.getStringSet("read", emptySet())!!.toSet()) }
    var open by remember { mutableStateOf<String?>("meet") }
    var pressed by remember { mutableStateOf<String?>(null) }
    val ble = CharmApp.graph.ble
    val state by ble.state.collectAsStateWithLifecycle()
    val connected = state == BleState.Connected
    Page("Guide") {
        item { Diagram(pressed) { pressed = it } }
        item {
            Column(Modifier.padding(horizontal = 4.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Muted("${read.size} of ${GUIDE.size} read")
                Bar(read.size / GUIDE.size.toFloat(), pal.shine)
            }
        }
        items(GUIDE, key = { it.id }) { s ->
            SectionCard(modifier = Modifier.animateContentSize()) {
                Fold(open == s.id, { open = if (open == s.id) null else s.id }) {
                    Row(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterVertically) {
                        Icon(s.icon, null, Modifier.size(22.dp), pal.accent)
                        Text(s.title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                        if (s.id in read) Icon(Ico.CheckDisc, "Read", Modifier.size(20.dp), pal.good)
                    }
                }
                if (open == s.id) {
                    Text(s.intro, color = pal.quiet, style = MaterialTheme.typography.bodyLarge)
                    s.steps.forEachIndexed { i, step -> Step(i + 1, step) }
                    if (s.tries.isNotEmpty()) {
                        Muted(if (connected) "Try it on the charm" else "Connect the charm (Charm tab) to try these")
                        s.tries.forEach { (title, cmd) -> SoftButton(title, { ble.send(cmd()) }, enabled = connected, icon = Ico.Sparkles) }
                    }
                    val done = s.id in read
                    BigButton(if (done) "Read" else "Got it", {
                        read = read + s.id; prefs.edit().putStringSet("read", read).apply()
                        open = GUIDE.dropWhile { it.id != s.id }.drop(1).firstOrNull()?.id
                    }, enabled = !done, icon = Ico.Check, tint = pal.good, prominent = !done)
                }
            }
        }
    }
}

@Composable
private fun Step(n: Int, text: String) = Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
    Box(Modifier.size(24.dp).background(pal.accent.copy(alpha = 0.15f), CircleShape), contentAlignment = Alignment.Center) {
        Text("$n", color = pal.accent, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium)
    }
    Text(text, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
}

/** A drawing of the charm: tap a side button to see what it does. */
@Composable
private fun Diagram(pressed: String?, press: (String) -> Unit) = SectionCard("Tap a button", icon = Ico.Tap) {
    Box(Modifier.fillMaxWidth().height(160.dp), contentAlignment = Alignment.Center) {
        Box(Modifier.size(150.dp).background(Brush.verticalGradient(listOf(Color(0xFF170F33), Color(0xFF331F59))), CircleShape)
            .border(3.dp, CharmGold.copy(alpha = 0.6f), CircleShape), contentAlignment = Alignment.Center) {
            Icon(Ico.StarFull, null, Modifier.size(38.dp), CharmGold)
        }
        SideButton("Small", -28, 26, pressed == "small") { press("small") }
        SideButton("Big", 28, 38, pressed == "big") { press("big") }
    }
    Muted(when (pressed) {
        "big" -> "The big button. A short press does the picture's main action. Held 3 s it puts the charm to sleep."
        "small" -> "Short press: back. Hold 3 s: sleep. Both buttons 3 s: Settings."
        else -> "The charm has two buttons on its right edge. Tap one in the picture."
    })
}

/** The target reaches over the label too: the drawn button alone is too thin to hit. */
@Composable
private fun SideButton(label: String, dy: Int, tall: Int, on: Boolean, press: () -> Unit) =
    Row(Modifier.offset(x = 112.dp, y = dy.dp).size(84.dp, 52.dp).clickable(remember { MutableInteractionSource() }, null, role = Role.Button, onClick = press),
        Arrangement.spacedBy(8.dp), Alignment.CenterVertically) {
        Box(Modifier.width(11.dp).height(tall.dp).background(if (on) CharmGold else Color.Gray, RoundedCornerShape(4.dp)))
        Text(label, color = if (on) pal.gold else pal.quiet, style = MaterialTheme.typography.labelMedium)
    }
