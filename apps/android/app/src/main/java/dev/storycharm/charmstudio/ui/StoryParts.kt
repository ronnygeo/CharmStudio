package dev.storycharm.charmstudio.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.build.BuildState
import dev.storycharm.charmstudio.build.phaseName
import dev.storycharm.charmstudio.core.Issue
import dev.storycharm.charmstudio.core.Plan
import dev.storycharm.charmstudio.core.Validation
import dev.storycharm.charmstudio.story.StoryEntry
import dev.storycharm.charmstudio.voice.ModelState

/** The check's answer. `text` is the story's lines, to quote the one each remark is about. */
@Composable
fun ValidationCard(c: Check, text: List<String> = emptyList()) = SectionCard("Check", icon = Ico.CheckDisc) {
    when (c) {
        Check.Pending -> Progress("Checking the story…", "", null)
        is Check.Broke -> Problem(c.why)
        is Check.Got -> {
            val v = c.v
            if (v.ok) Happy("The story reads well.")
            else IconText("${v.errors.size} thing${if (v.errors.size == 1) "" else "s"} to fix", Ico.Wrong, pal.bad, MaterialTheme.typography.titleMedium)
            v.errors.forEach { Remark(it, pal.bad, text) }
            v.warnings.forEach { Remark(it, pal.gold, text) }
            if (!v.ok) Muted("Ask Claude or Gemini to fix these lines, then bring the story in again.")
        }
    }
}

@Composable
private fun Remark(i: Issue, tint: Color, text: List<String>) = Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        if (i.line > 0) Tag("Line ${i.line}", tint = tint)
        Text(i.msg, Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
    }
    text.getOrNull(i.line - 1)?.trim()?.takeIf { it.isNotEmpty() }?.let {
        Text(it, color = pal.quiet, maxLines = 2, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace))
    }
}

/** What fits on the charm for a story. */
private const val BUDGET = 27_900_000L

@Composable
fun PlanCard(p: Plan) = SectionCard("What gets built", icon = Ico.Layers) {
    Row(Modifier.fillMaxWidth()) {
        for ((n, label) in listOf(p.chapters to "chapters", p.places to "places", p.fx to "surprises", p.lines to "spoken lines"))
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("$n", style = MaterialTheme.typography.headlineMedium)
                Text(label, color = pal.quiet, maxLines = 1, style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.Center)
            }
    }
    val over = p.bytes > BUDGET
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Bar(p.bytes / BUDGET.toFloat(), if (over) pal.bad else pal.accent)
        Text("${bytesText(p.bytes)} of the charm's 27.9 MB", color = if (over) pal.bad else pal.quiet, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
fun BuildCard(s: StoryEntry, valid: Boolean, v: Validation?, onGoSend: () -> Unit) {
    val g = CharmApp.graph
    val build by g.build.state.collectAsStateWithLifecycle()
    val model by g.models.state.collectAsStateWithLifecycle()
    var voice by remember { mutableStateOf(g.voiceOn) }
    var ask by remember { mutableStateOf(false) }
    val notify = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { }
    val running = (build as? BuildState.Running)?.takeIf { it.storyId == s.id }
    val meta = remember(build, s.id) { g.build.meta(s.id) }
    val ready = model is ModelState.Ready

    SectionCard("Build", icon = Ico.Hammer) {
        if (running != null) {
            Progress(phaseName(running.phase), if (running.total > 0) "${running.done} of ${running.total}" else "",
                if (running.total > 0) running.done / running.total.toFloat() else null)
            Muted("It keeps going if you leave the app. A notification shows the progress.")
            SoftButton("Stop", { g.build.cancel() }, tint = pal.bad)
        } else {
            ToggleRow("George reads it aloud", voice, if (voice) "Pictures and narration" else "Pictures only, no narration", Ico.Voice) { voice = it; g.voiceOn = it }
            if (voice) VoiceRow(model) { ask = true }
            (build as? BuildState.Failed)?.takeIf { it.storyId == s.id }?.let { Problem(it.why) }
            BigButton(if (meta != null) "Build again" else "Build the story", {
                if (Build.VERSION.SDK_INT >= 33) notify.launch(Manifest.permission.POST_NOTIFICATIONS)
                g.build.build(s.id, voice)
            }, enabled = valid && (!voice || ready) && !g.build.running(), icon = Ico.Hammer, prominent = meta == null)
            if (!valid && v != null) Muted("Fix the lines above, then build.")
        }
        if (meta != null && running == null) {
            Muted("Built: ${meta.files} files, ${bytesText(meta.bytes)}" + if (meta.full) "" else " (partial pack)")
            BigButton("Send to the charm", onGoSend, icon = Ico.Send, tint = pal.good)
        }
    }
    if (ask) VoiceSheet(g.models.unmetered(), { g.installVoice(it); ask = false }, { ask = false })
}

@Composable
private fun VoiceRow(model: ModelState, ask: () -> Unit) {
    val g = CharmApp.graph
    when (model) {
        is ModelState.Ready -> Tag("Voice installed: ${model.variant.label}", Ico.CheckDisc, pal.good)
        is ModelState.Downloading -> {
            Progress("Downloading the voice", "${model.have / 1_000_000} of ${model.total / 1_000_000} MB", model.have / model.total.toFloat())
            SoftButton("Pause", { g.models.cancelDownload() })
        }
        ModelState.Checking -> Progress("Checking the download", "", null)
        ModelState.Unpacking -> Progress("Unpacking", "", null)
        is ModelState.Failed -> { Problem(model.why); SoftButton("Try again", ask, icon = Ico.Download) }
        ModelState.Missing -> {
            SoftButton("Get the voice", ask, icon = Ico.Download)
            Muted("The voice (100 to 320 MB) is downloaded once. Or turn it off above and build with pictures only.")
        }
    }
}
