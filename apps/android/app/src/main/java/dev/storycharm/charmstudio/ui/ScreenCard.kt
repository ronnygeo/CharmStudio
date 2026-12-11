package dev.storycharm.charmstudio.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.ble.BleProtocol

/** The always-on face (contract 3b): a dim, mostly black screen the charm keeps showing where it would go dark. */
@Composable
fun ScreenCard() {
    val g = CharmApp.graph
    val s by g.ble.status.collectAsStateWithLifecycle()
    SectionCard("Screen", icon = Ico.Sun) {
        val st = s
        if (st == null) { Muted("Connect to the charm to change its screen."); return@SectionCard }
        val on = st.aod
        if (on == null) { Muted("This charm's software has no always-on screen yet. Update the charm to get it."); return@SectionCard }
        var wanted by remember { mutableStateOf<Boolean?>(null) }
        LaunchedEffect(on) { wanted = null }
        ToggleRow("Always-on screen", wanted ?: on) { wanted = it; g.ble.send(BleProtocol.aod(it)) }
        Muted("When the charm would go dark, it keeps a dim face showing the sleeps left. It uses more battery than a dark screen, and switches itself off below 10%.")
    }
}
