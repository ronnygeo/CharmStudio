package dev.storycharm.charmstudio.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import dev.storycharm.charmstudio.core.CoreAssets
import dev.storycharm.charmstudio.story.StoryText
import dev.storycharm.charmstudio.voice.VoiceVariant

@Composable
fun PasteSheet(onAdd: (String) -> Unit, onClose: () -> Unit) {
    val ctx = LocalContext.current
    var t by remember { mutableStateOf("") }
    Sheet("Paste a story", onClose) {
        Field(t, { t = it }, placeholder = "---\ncharm: 1\ntitle: …", modifier = Modifier.heightIn(min = 180.dp, max = 320.dp), singleLine = false,
            style = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace, fontSize = 14.sp))
        SoftButton("Paste from the clipboard", {
            clipboard(ctx).primaryClip?.getItemAt(0)?.coerceToText(ctx)?.toString()?.takeIf { it.isNotBlank() }?.let { t = it }
        }, icon = Ico.Clipboard)
        BigButton("Add the story", { onAdd(t) }, enabled = t.isNotBlank(), icon = Ico.Plus)
    }
}

private fun clipboard(ctx: Context) = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager

@Composable
fun LinkSheet(onAsk: (String) -> Unit, onClose: () -> Unit) {
    var u by remember { mutableStateOf("") }
    val host = StoryText.hostOf(u)
    Sheet("From a link", onClose) {
        Muted("Any link that gives back the story as Markdown or plain text: a shared artifact, a gist, a raw file.")
        Field(u, { u = it }, placeholder = "https://", keys = KeyboardOptions(keyboardType = KeyboardType.Uri))
        if (host != null) IconText("Will contact $host, only to read the story", Ico.Globe, pal.quiet, MaterialTheme.typography.bodyMedium)
        BigButton("Next", { onAsk(u) }, enabled = host != null)
    }
}

@Composable
fun ConfirmUrlDialog(host: String, url: String, onFetch: () -> Unit, onClose: () -> Unit) {
    AlertDialog(onDismissRequest = onClose, title = { Text("Fetch from $host?") },
        text = { Column { Text("Charm Studio will read the story text from this link and nothing else."); Muted(url.take(120)) } },
        confirmButton = { TextButton(onFetch) { Text("Fetch") } },
        dismissButton = { TextButton(onClose) { Text("Cancel") } })
}

@Composable
fun PromptSheet(onClose: () -> Unit) {
    val ctx = LocalContext.current
    val (prompt, real) = remember { CoreAssets.storyPrompt(ctx) }
    var copied by remember { mutableStateOf(false) }
    Sheet("Story prompt", onClose) {
        Muted(if (real) "Paste this into Claude or Gemini, then add your idea at the end." else "Placeholder prompt: the full one arrives with the studio core.")
        BigButton(if (copied) "Copied" else "Copy to the clipboard", { clipboard(ctx).setPrimaryClip(ClipData.newPlainText("Charm story prompt", prompt)); copied = true },
            icon = if (copied) Ico.Check else Ico.Clipboard)
        Text(prompt, color = pal.quiet, style = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace))
    }
}

@Composable
fun VoiceSheet(unmetered: Boolean, onPick: (VoiceVariant) -> Unit, onClose: () -> Unit) {
    var v by remember { mutableStateOf(VoiceVariant.FULL) }
    Sheet("Download George's voice?", onClose) {
        Muted("The narrator runs on this phone, offline. The voice downloads once from GitHub and is checked before use.")
        VoiceVariant.entries.forEach { o ->
            Row(Modifier.fillMaxWidth().clickable { v = o }, Arrangement.spacedBy(6.dp), Alignment.CenterVertically) {
                RadioButton(v == o, { v = o })
                Column {
                    Bold("${o.label}, ${o.megabytes} MB")
                    Muted(if (o == VoiceVariant.FULL) "The same voice as the Mac studio." else "A quarter of the size, faster; may sound slightly different.")
                }
            }
        }
        if (!unmetered) Problem("Connect to Wi-Fi first: this phone is on a metered network.")
        BigButton("Download ${v.megabytes} MB", { onPick(v) }, enabled = unmetered, icon = Ico.Download)
    }
}
