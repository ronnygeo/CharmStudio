package dev.storycharm.charmstudio.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.charm.Firmware
import dev.storycharm.charmstudio.charm.LinkState
import java.io.File

@Composable
fun FirmwareCard(addr: Address) {
    val g = CharmApp.graph
    val ctx = LocalContext.current
    val link by g.link.state.collectAsStateWithLifecycle()
    val ble by g.ble.status.collectAsStateWithLifecycle()
    var file by remember { mutableStateOf<File?>(null) }
    var result by remember { mutableStateOf<Firmware.Check?>(null) }
    var confirm by remember { mutableStateOf(false) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { u ->
        if (u != null) {
            val f = File(ctx.cacheDir, "firmware.bin")
            // Copy at most one byte past the limit: enough to know it is too big, never the whole of a huge file.
            ctx.contentResolver.openInputStream(u)?.use { i -> f.outputStream().use { o -> i.readNBytesCompat(Firmware.MAX_BYTES + 1, o) } }
            file = f; result = Firmware.check(f)
        }
    }
    val usb = ble?.usb == true

    SectionCard("Charm software", icon = Ico.Chip) {
        Muted("Updates the charm's software over Wi-Fi. The charm must be on USB power, and it keeps its old firmware if anything goes wrong.")
        when (val s = link) {
            is LinkState.Flashing -> { Progress("Sending firmware", "${bytesText(s.sentBytes)} of ${bytesText(s.total)}", s.sentBytes / s.total.toFloat()); return@SectionCard }
            LinkState.Flashed -> { Happy("Sent. The charm is checking it and will restart by itself."); return@SectionCard }
            else -> {}
        }
        SoftButton(if (file == null) "Choose a .bin file" else "Choose another", { pick.launch(arrayOf("*/*")) }, icon = Ico.Folder)
        when (val r = result) {
            is Firmware.Check.Ok -> {
                Text("Looks like an ESP32 image, ${bytesText(r.size)}.", style = MaterialTheme.typography.bodyLarge)
                Muted(if (usb) "The charm reports USB power over Bluetooth." else if (ble == null) "Find your charm above so I can see that the charm is on USB power." else "The charm says it is NOT on USB power.")
                BigButton("Send firmware", { if (usb) g.link.flash(addr.dest(), file!!) else confirm = true }, enabled = addr.canSend(ble != null) && !g.link.busy(), icon = Ico.Send)
            }
            is Firmware.Check.Bad -> Problem(r.why)
            null -> {}
        }
    }
    if (confirm) AlertDialog(onDismissRequest = { confirm = false }, title = { Text("Is the charm on USB power?") },
        text = { Text("I cannot confirm it. Plug the charm in with USB first: if the power drops during an update, the charm stops and keeps its old firmware, but the update is lost.") },
        confirmButton = { TextButton({ confirm = false; g.link.flash(addr.dest(), file!!) }) { Text("It is plugged in, send") } },
        dismissButton = { TextButton({ confirm = false }) { Text("Cancel") } })
}

private fun java.io.InputStream.readNBytesCompat(max: Long, out: java.io.OutputStream) {
    val buf = ByteArray(8192); var left = max
    while (left > 0) { val n = read(buf, 0, minOf(buf.size.toLong(), left).toInt()); if (n < 0) break; out.write(buf, 0, n); left -= n }
}
