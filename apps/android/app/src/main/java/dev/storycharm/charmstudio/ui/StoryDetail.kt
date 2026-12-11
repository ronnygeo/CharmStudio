package dev.storycharm.charmstudio.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import androidx.compose.ui.unit.sp
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.core.Validation
import dev.storycharm.charmstudio.story.StoryEntry

/** What the validation card shows: still checking, an answer, or the core could not answer. */
sealed interface Check { data object Pending : Check; data class Got(val v: Validation) : Check; data class Broke(val why: String) : Check }

/** One story: check it, play it, build it, look through its days. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StoryDetail(s: StoryEntry, onBack: () -> Unit, onGoSend: () -> Unit, onRemove: () -> Unit) {
    val g = CharmApp.graph
    val text = remember(s.id) { g.store.text(s.id).orEmpty() }
    val check by produceState(remember(s.id) { g.core.lastCheck(text)?.let { Check.Got(it) } ?: Check.Pending }, s.id) {
        value = try { Check.Got(g.core.validate(text)) } catch (e: Exception) { Check.Broke(e.message ?: "The studio core did not answer.") }
    }
    val build by g.build.state.collectAsState()
    val meta = remember(build, s.id) { g.build.meta(s.id) }
    var inner by rememberSaveable(s.id) { mutableStateOf("") }
    var lines by rememberSaveable(s.id) { mutableStateOf(false) }
    var asking by remember { mutableStateOf(false) }
    if (inner.isNotEmpty()) {
        BackHandler { inner = "" }
        if (inner == "explore") StoryExplore(text) { inner = "" } else StoryPreview(g.store.buildDir(s.id)) { inner = "" }
        return
    }
    val v = (check as? Check.Got)?.v
    val wrong = remember(v) { v?.errors.orEmpty().map { it.line }.toSet() }
    val all = remember(text) { text.lines() }
    SubPage("", onBack) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val side = max(16.dp, (maxWidth - 640.dp) / 2)
            val gap = Modifier.padding(bottom = 16.dp)
            LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(side, 0.dp, side, 28.dp)) {
                item {
                    Column(gap.padding(horizontal = 4.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(s.title, style = MaterialTheme.typography.headlineLarge)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Tag("From ${s.source}", sourceIcon(s))
                            if (meta != null) Tag("Built ${android.text.format.DateUtils.getRelativeTimeSpanString(meta.builtAt)}", Ico.Hammer, pal.good)
                            if (g.core.usingStub) Tag("Debug stand-in core", Ico.Warn, pal.gold)
                        }
                    }
                }
                item { Column(gap) { ValidationCard(check, all) } }
                if (v != null && v.door && v.days.any { it.word.isNotEmpty() }) item { Column(gap) { MagicWordsCard(s.id, v.days) } }
                v?.plan?.let { p -> item { Column(gap) { PlanCard(p) } } }
                if (v?.ok == true && hasExplore(g)) item { SoftButton("Explore the story", { inner = "explore" }, gap, icon = Ico.Tap) }
                item { Column(gap) { BuildCard(s, v?.ok == true, v, onGoSend) } }
                if (meta != null) item { SoftButton("Preview the days", { inner = "days" }, gap, icon = Ico.Cards) }
                item {
                    Column(gap) {
                        SectionCard("Story text", icon = Ico.Lines) {
                            Fold(lines, { lines = !lines }) { Text(if (lines) "Hide" else "Show the story with line numbers", color = pal.accent, style = MaterialTheme.typography.bodyLarge) }
                        }
                    }
                }
                // WHY: lines are list items of their own, so a long story opens without a pause.
                if (lines) itemsIndexed(all) { i, line -> NumberedLine(i + 1, line, (i + 1) in wrong) }
                item { SoftButton("Delete this story", { asking = true }, Modifier.padding(top = if (lines) 16.dp else 0.dp), icon = Ico.Trash, tint = pal.bad) }
            }
        }
    }
    if (asking) AlertDialog({ asking = false }, title = { Text("Delete this story?") }, text = { Text("The story and its build are removed from this phone. The charm keeps what it has.") },
        confirmButton = { TextButton({ asking = false; onRemove() }) { Text("Delete", color = pal.bad) } }, dismissButton = { TextButton({ asking = false }) { Text("Cancel") } })
}

@Composable
private fun NumberedLine(n: Int, line: String, wrong: Boolean) =
    Row(Modifier.fillMaxWidth().background(if (wrong) pal.bad.copy(alpha = 0.1f) else Color.Transparent).padding(vertical = 1.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        val mono = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace, fontSize = 12.sp)
        Text("$n", Modifier.width(32.dp), color = pal.quiet, textAlign = TextAlign.End, style = mono)
        Text(line, Modifier.weight(1f), color = if (wrong) pal.bad else pal.text, style = mono)
    }
