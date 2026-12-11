package dev.storycharm.charmstudio.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.charm.Dest
import dev.storycharm.charmstudio.charm.Discovery
import dev.storycharm.charmstudio.charm.LinkState

/** Where transfers go. Normally nowhere to type: the charm opens its own link. The manual address is under Advanced. */
class Address(host: String, pin: String) {
    var host by mutableStateOf(host)
    var pin by mutableStateOf(pin)
    var manual by mutableStateOf(false)
    val ready get() = host.isNotBlank() && pin.length == 6
    fun dest(): Dest = if (manual && ready) Dest.Manual(host, pin) else Dest.Auto
    /** Sending needs the charm connected over Bluetooth, unless a typed address is in use. */
    fun canSend(connected: Boolean) = if (manual) ready else connected
}

@Composable
fun CharmScreen(onGoStories: () -> Unit = {}) {
    val g = CharmApp.graph
    val addr = remember { Address(g.host, "") }
    val ble by g.ble.status.collectAsStateWithLifecycle()
    LaunchedEffect(ble) { if (addr.manual) ble?.takeIf { it.updateOpen }?.let { addr.host = it.ip!!; addr.pin = it.pin!! } }
    Page("Charm") {
        item { ConnectCard() }
        item { StatsCard() }
        item { ScreenCard() }
        item { SendCard(addr, onGoStories) }
        item { WifiCard() }
        item { FirmwareCard(addr) }
        item { AdvancedCard(addr) }
    }
}

@Composable
private fun AdvancedCard(addr: Address) {
    val g = CharmApp.graph
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val link by g.link.state.collectAsStateWithLifecycle()
    var open by rememberSaveable { mutableStateOf(false) }
    var finding by remember { mutableStateOf(false) }
    var note by rememberSaveable { mutableStateOf("") }
    SectionCard {
        Fold(open, { open = !open }) { IconText("Advanced", Ico.Sliders, pal.quiet, MaterialTheme.typography.titleMedium) }
        if (!open) return@SectionCard
        Muted("For when the charm shows an address and PIN (Settings › Update on the charm). Use this instead of the automatic link.")
        Field(addr.host, { addr.host = it.trim() }, "Address", "storypin.local", keys = KeyboardOptions(keyboardType = KeyboardType.Uri))
        Field(addr.pin, { addr.pin = it.filter(Char::isDigit).take(6) }, "PIN on the charm", "6 digits", keys = KeyboardOptions(keyboardType = KeyboardType.NumberPassword))
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            SoftButton(if (finding) "Looking…" else "Find it", {
                finding = true; note = ""
                scope.launch { val ip = Discovery.find(ctx); finding = false; if (ip != null) addr.host = ip else note = "Not found. Type the address the charm shows." }
            }, Modifier.weight(1f), enabled = !finding, icon = Ico.Search)
            SoftButton("Check", { addr.manual = true; g.host = addr.host; g.link.check(addr.dest()) }, Modifier.weight(1f), enabled = addr.ready && !g.link.busy(), icon = Ico.Check)
        }
        Muted(if (addr.manual) "Sending now uses this address." else "Press Check to use this address for sending.")
        if (addr.manual) SoftButton("Go back to the automatic link", { addr.manual = false })
        if (note.isNotEmpty()) Muted(note)
        (link as? LinkState.Connected)?.let { Happy("Connected. ${bytesText(it.info.free)} free of ${bytesText(it.info.total)}.") }
        (link as? LinkState.Failed)?.let { Problem(it.why) }
    }
}
