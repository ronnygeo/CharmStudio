package dev.storycharm.charmstudio.ui

import android.Manifest
import android.os.Build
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
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.ble.BleState

fun blePermissions(): Array<String> =
    if (Build.VERSION.SDK_INT >= 31) arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
    else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)

/** Signal strength in words: nearest charm first, so the one in your hand is on top. */
fun signalWords(rssi: Int) = when { rssi >= -55 -> "Very close"; rssi >= -70 -> "Close"; rssi >= -85 -> "In the room"; else -> "Far" }

/** The charm this phone talks to: connect automatically if bonded, otherwise find nearby charms. Shared by Charm and Live. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ConnectCard() {
    val g = CharmApp.graph
    val state by g.ble.state.collectAsStateWithLifecycle()
    val status by g.ble.status.collectAsStateWithLifecycle()
    var sheet by remember { mutableStateOf(false) }
    fun start() { if (!g.ble.autoConnect()) { g.ble.startScan(); sheet = true } }
    val ask = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r -> if (r.values.all { it }) start() }
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val granted = blePermissions().all { androidx.core.content.ContextCompat.checkSelfPermission(ctx, it) == android.content.pm.PackageManager.PERMISSION_GRANTED }
    // A charm already bonded connects as soon as this card appears.
    LaunchedEffect(granted) { if (granted && state == BleState.Idle) g.ble.autoConnect() }

    SectionCard("Your charm", icon = Ico.Sparkles) {
        when (val s = state) {
            BleState.Idle -> Text("Stand near the charm and wake it. Bluetooth finds it, and sending needs no address or PIN.", color = pal.quiet, style = MaterialTheme.typography.bodyLarge)
            BleState.Scanning -> Progress("Looking for charms…", "", null)
            BleState.Connecting -> Progress("Connecting…", "", null)
            BleState.Bonding -> Progress("Pairing", "Type the 6-digit code from the charm's screen", null)
            BleState.Connected -> {
                Text(status?.story?.takeIf { it.isNotEmpty() } ?: "StoryCharm", style = MaterialTheme.typography.titleLarge)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Tag("Connected", Ico.CheckDisc, pal.good)
                    status?.let {
                        if (it.battery >= 0) Tag("${it.battery}%", Ico.Battery)
                        if (it.usb) Tag("USB power", Ico.Bolt, pal.gold)
                        if (it.homeWifiSet) Tag("Home Wi-Fi set", Ico.House, pal.accent)
                    }
                }
            }
            is BleState.Failed -> Problem(s.why)
        }
        if (state == BleState.Connected) SoftButton("Disconnect", { g.ble.disconnect() })
        else if (state != BleState.Scanning && state != BleState.Connecting && state != BleState.Bonding)
            BigButton("Find my charm", { if (granted) start() else ask.launch(blePermissions()) }, icon = Ico.Waves)
    }
    if (sheet && state != BleState.Connected) NearbySheet { sheet = false; g.ble.stopScan() } else if (sheet) sheet = false
}

@Composable
private fun NearbySheet(onClose: () -> Unit) {
    val g = CharmApp.graph
    val list by g.ble.nearby.collectAsStateWithLifecycle()
    DisposableEffect(Unit) { onDispose { g.ble.stopScan() } }
    Sheet("Nearby charms", onClose) {
        Muted("The nearest is first. The first time, the charm shows a 6-digit code and the phone asks for it.")
        if (list.isEmpty()) Progress("Looking for charms nearby…", "Wake the charm by touching its screen.", null)
        list.forEach { n ->
            Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(pal.field).clickable { g.ble.connectTo(n.address); onClose() }.padding(14.dp),
                Arrangement.spacedBy(12.dp), Alignment.CenterVertically) {
                Box(Modifier.size(44.dp).background(pal.gold.copy(alpha = 0.18f), CircleShape), contentAlignment = Alignment.Center) { Icon(Ico.Sparkles, null, Modifier.size(24.dp), pal.shine) }
                Column(Modifier.weight(1f)) { Bold(n.name); Muted((if (n.bonded) "Paired with this phone" else "New") + " · " + signalWords(n.rssi)) }
                SignalBars(n.rssi)
            }
        }
    }
}

@Composable
private fun SignalBars(rssi: Int) = Row(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.Bottom) {
    val lit = when { rssi >= -55 -> 4; rssi >= -70 -> 3; rssi >= -85 -> 2; else -> 1 }
    for (i in 1..4) Box(Modifier.width(4.dp).height((4 + i * 4).dp).background(if (i <= lit) pal.accent else pal.line, CircleShape))
}
