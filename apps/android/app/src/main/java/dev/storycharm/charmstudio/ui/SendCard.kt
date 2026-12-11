package dev.storycharm.charmstudio.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.charm.LinkState

@Composable
fun SendCard(addr: Address, onGoStories: () -> Unit) {
    val g = CharmApp.graph
    val link by g.link.state.collectAsStateWithLifecycle()
    val bleState by g.ble.state.collectAsStateWithLifecycle()
    val st by g.ble.status.collectAsStateWithLifecycle()
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val can = addr.canSend(bleState == dev.storycharm.charmstudio.ble.BleState.Connected)
    val story = g.currentStory?.let { id -> g.store.list().firstOrNull { it.id == id } }
    val meta = story?.let { g.build.meta(it.id) }
    SectionCard("Send a story", icon = Ico.Send) {
        if (story == null || meta == null) {
            IconText("Build a story first, then it can be sent here.", Ico.Hammer, pal.quiet)
            SoftButton("Go to Stories", onGoStories, icon = Ico.Books)
            return@SectionCard
        }
        Text(story.title, style = MaterialTheme.typography.titleLarge)
        Muted("${meta.files} files, ${bytesText(meta.bytes)}. Only what changed is sent.")
        when (val s = link) {
            is LinkState.Planned -> {
                val p = s.plan
                Text("${p.send.size} to send (${bytesText(p.sendBytes)}), ${p.same} already on the charm" + if (p.gone.isNotEmpty()) ", ${p.gone.size} old ones to remove." else ".", style = MaterialTheme.typography.bodyLarge)
                p.problem?.let { Problem(it) }
                if (p.send.isEmpty() && p.gone.isEmpty()) Muted("The charm is already up to date. Sending again only refreshes its clock.")
                BigButton(if (p.send.isEmpty()) "Refresh the clock" else "Send ${p.send.size} files", { g.link.send(addr.dest(), story.id) }, enabled = p.problem == null, icon = Ico.Send)
            }
            is LinkState.Sending -> {
                val p = s.p
                Progress(if (p.step.startsWith("/")) "File ${p.fileIndex} of ${p.fileCount}" else p.step, "${bytesText(p.bytesDone)} of ${bytesText(p.bytesTotal)}",
                    if (p.bytesTotal > 0) p.bytesDone / p.bytesTotal.toFloat() else null)
                Muted(p.step.takeIf { it.startsWith("/") } ?: "")
                SoftButton("Cancel", { g.link.cancel() }, tint = pal.bad)
            }
            is LinkState.Done -> {
                Happy("Sent. ${s.sent} files went over, ${s.kept} were already there" + if (s.removed > 0) ", ${s.removed} removed." else ".")
                Muted("The charm's clock is set. You can close Update on the charm.")
            }
            is LinkState.Failed -> {
                Problem(s.why)
                Muted("Nothing is lost: sending again carries on from what is already there.")
                BigButton("Try again", { g.link.send(addr.dest(), story.id) }, enabled = can)
            }
            is LinkState.Working -> Progress(s.what, "", null)
            else -> {}
        }
        if (link is LinkState.NeedJoin) NeedJoin(link as LinkState.NeedJoin, ctx)
        if (link !is LinkState.Sending && link !is LinkState.Working && link !is LinkState.Planned && link !is LinkState.NeedJoin) {
            val via = if (addr.manual) "the typed address" else if (dev.storycharm.charmstudio.ble.Path.choose(st, g.direct.phoneOnWifi()) == dev.storycharm.charmstudio.ble.Path.Home) "your home Wi-Fi" else "the charm's own link"
            Muted(if (can) "Goes over $via." else "Connect to your charm above first.")
            BigButton("Send to the charm", { g.link.send(addr.dest(), story.id) }, enabled = can && !g.link.busy(), icon = Ico.Send, tint = pal.good)
            if (addr.manual) SoftButton("See what changes", { g.link.plan(addr.dest(), story.id) }, enabled = can && !g.link.busy())
        }
    }
}

/** Android would not join the charm's network by itself: show the name and password so the parent can join in Settings. */
@Composable
private fun NeedJoin(s: LinkState.NeedJoin, ctx: android.content.Context) {
    val g = CharmApp.graph
    SectionCard("Join the charm's network", Tone.Warn, Ico.Wifi) {
        Text("The phone could not join it by itself. In Wi-Fi settings, join:", style = MaterialTheme.typography.bodyLarge)
        Bold(s.info.ssid)
        SoftButton("Copy the password", {
            (ctx.getSystemService(android.content.Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager)
                .setPrimaryClip(android.content.ClipData.newPlainText("Charm password", s.info.pass))
        }, icon = Ico.Clipboard, tint = pal.gold)
        BigButton("I have joined, continue", { g.link.continueJoined(s.info) })
        Muted("The link closes by itself after 2 minutes without use.")
    }
}
