package dev.storycharm.charmstudio.ui

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.story.ImportState
import dev.storycharm.charmstudio.story.StoryEntry

/** The Stories tab: the list, or the one story that is open. */
@Composable
fun StoryScreen(open: String?, onOpen: (String?) -> Unit, onGoSend: () -> Unit) {
    val g = CharmApp.graph
    val importer by g.importer.state.collectAsStateWithLifecycle()
    var stories by remember { mutableStateOf(g.store.list()) }
    LaunchedEffect(importer, open) { stories = g.store.list() }
    val story = open?.let { id -> stories.firstOrNull { it.id == id } ?: g.store.list().firstOrNull { it.id == id } }
    if (story != null) {
        LaunchedEffect(story.id) { g.currentStory = story.id }
        BackHandler { onOpen(null) }
        StoryDetail(story, onBack = { onOpen(null) }, onGoSend = onGoSend, onRemove = {
            g.store.remove(story.id); g.currentStory = g.store.list().firstOrNull()?.id; onOpen(null)
        })
    } else StoryList(stories, importer, onOpen)
}

@Composable
private fun StoryList(stories: List<StoryEntry>, importer: ImportState, onOpen: (String) -> Unit) {
    val g = CharmApp.graph
    var sheet by remember { mutableStateOf("") }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { u -> if (u != null) g.importer.fromUri(u) }
    val ways = listOf(Way("From Files", Ico.Folder) { pick.launch(arrayOf("*/*")) }, Way("From a link", Ico.Link) { sheet = "link" }, Way("Paste text", Ico.Clipboard) { sheet = "paste" })
    Page("Stories", action = { AddMenu(ways) }) {
        when (importer) {
            is ImportState.Working -> item { SectionCard { Progress(importer.what, "", null) } }
            is ImportState.Failed -> item { SectionCard(tone = Tone.Bad) { Problem(importer.why) } }
            else -> {}
        }
        if (stories.isEmpty()) item { Empty(ways) }
        items(stories, key = { it.id }) { s -> StoryRow(s) { onOpen(s.id) } }
        item { SoftButton("Copy story prompt", { sheet = "prompt" }, icon = Ico.Clipboard) }
    }
    when (sheet) {
        "paste" -> PasteSheet({ g.importer.fromText(it); sheet = "" }, { sheet = "" })
        "link" -> LinkSheet({ g.importer.askUrl(it); sheet = "" }, { sheet = "" })
        "prompt" -> PromptSheet { sheet = "" }
    }
    (importer as? ImportState.AskUrl)?.let { a -> ConfirmUrlDialog(a.host, a.url, { g.importer.fetch(a.url) }, { g.importer.dismiss() }) }
}

private class Way(val title: String, val icon: ImageVector, val go: () -> Unit)

@Composable
private fun AddMenu(ways: List<Way>) {
    var open by remember { mutableStateOf(false) }
    Box {
        RoundIcon(Ico.Plus, "Add a story", onTint(pal.accent), pal.accent) { open = true }
        DropdownMenu(open, { open = false }, shape = MaterialTheme.shapes.large, containerColor = pal.card) {
            ways.forEach { w ->
                DropdownMenuItem({ Text(w.title, style = MaterialTheme.typography.bodyLarge) }, { open = false; w.go() },
                    leadingIcon = { Icon(w.icon, null, Modifier.size(20.dp), pal.accent) })
            }
        }
    }
}

@Composable
private fun Empty(ways: List<Way>) = Column(Modifier.fillMaxWidth().padding(vertical = 32.dp), Arrangement.spacedBy(18.dp), Alignment.CenterHorizontally) {
    Icon(Ico.Sparkles, null, Modifier.size(64.dp), pal.shine)
    Text("Bring in a story", style = MaterialTheme.typography.headlineMedium)
    Text("Ask Claude or Gemini to write one with the story prompt, then open the file, paste it, or give the link.",
        Modifier.padding(horizontal = 12.dp), color = pal.quiet, textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyLarge)
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        ways.forEachIndexed { i, w -> BigButton(w.title, w.go, icon = w.icon, prominent = i == 0) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun StoryRow(s: StoryEntry, open: () -> Unit) {
    val g = CharmApp.graph
    val status by g.ble.status.collectAsStateWithLifecycle()
    Row(Modifier.fillMaxWidth().clip(CardShape).background(pal.card).clickable(onClick = open).padding(20.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(s.title, style = MaterialTheme.typography.titleLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Tag(s.source, sourceIcon(s))
                if (remember(s.id) { g.build.meta(s.id) } != null) Tag("Built", Ico.CheckDisc, pal.good)
                if (status?.story == s.title) Tag("On the charm", Ico.Wifi, pal.accent)
            }
        }
        Icon(Ico.Next, null, Modifier.size(18.dp), pal.quiet)
    }
}

internal fun sourceIcon(s: StoryEntry) = if ('.' in s.source && !s.source.endsWith(".md") && !s.source.endsWith(".txt")) Ico.Globe else Ico.Tray
