package dev.storycharm.charmstudio.ui

import android.content.Context
import android.net.wifi.WifiManager
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.launch
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.ble.BleState

/** The phone's Wi-Fi name, only if Android already lets this app see it. Never asks for location just for this. */
@Suppress("DEPRECATION")
fun currentSsid(ctx: Context): String? {
    if (androidx.core.content.ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.ACCESS_FINE_LOCATION) != android.content.pm.PackageManager.PERMISSION_GRANTED) return null
    val s = (ctx.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager).connectionInfo?.ssid?.trim('"')
    return s?.takeIf { it.isNotEmpty() && it != "<unknown ssid>" }
}

@Composable
fun WifiCard() {
    val g = CharmApp.graph
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    val state by g.ble.state.collectAsStateWithLifecycle()
    val status by g.ble.status.collectAsStateWithLifecycle()
    var ssid by remember { mutableStateOf(currentSsid(ctx).orEmpty()) }
    var pass by remember { mutableStateOf("") }
    var note by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    val on = state == BleState.Connected
    fun run(cmd: () -> String, okText: String) {
        busy = true; note = ""
        scope.launch {
            note = try {
                when (val r = g.ble.call(cmd(), 30_000)) {
                    is BleProtocol.Reply.Ok -> okText
                    is BleProtocol.Reply.Err -> if (r.reason == "join") "The charm could not join that network. Check the name and password." else "The charm said no: ${r.reason}"
                }
            } catch (e: Exception) { e.message ?: "No answer from the charm." }
            busy = false
        }
    }
    SectionCard("Home Wi-Fi (optional)", icon = Ico.House) {
        Muted("Saved on the charm only. At home it makes sending faster; away from home the charm's own link is used.")
        if (!on) { Muted("Find your charm first."); return@SectionCard }
        if (status?.homeWifiSet == true) Tag("The charm has a home Wi-Fi saved", Ico.CheckDisc, pal.good)
        Field(ssid, { ssid = it }, "Network name")
        Field(pass, { pass = it }, "Password", hide = PasswordVisualTransformation(), keys = KeyboardOptions(keyboardType = KeyboardType.Password))
        if (note.isNotEmpty()) Muted(note)
        BigButton(if (busy) "Checking with the charm…" else "Save on the charm", {
            run({ BleProtocol.wifiSet(ssid, pass) }, "Saved. The charm checked it can join.")
        }, enabled = !busy && ssid.isNotEmpty() && pass.isNotEmpty(), icon = Ico.Wifi)
        if (status?.homeWifiSet == true) SoftButton("Forget it", { run({ BleProtocol.WIFI_FORGET }, "Forgotten.") }, enabled = !busy, icon = Ico.Trash, tint = pal.bad)
    }
}
