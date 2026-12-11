package dev.storycharm.charmstudio

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.widget.Toast
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import dev.storycharm.charmstudio.charm.CharmActions
import dev.storycharm.charmstudio.charm.CharmLink

/**
 * No screen of its own: runs one `charmstudio://…` action (a launcher shortcut, a Routine, Tasker,
 * another app) and answers in a toast. Actions that change the story's progress ask first. Not reachable from a web
 * page: its filter has no BROWSABLE category.
 */
class CharmActionActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val link = CharmLink.parse(intent?.dataString)
        when {
            link == null -> { say("Charm Studio didn't understand that action."); finish() }
            Build.VERSION.SDK_INT >= 31 && checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED -> {
                say("Open Charm Studio's Live screen once to allow Bluetooth."); finish()
            }
            link.asksFirst -> AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Story charm")
                .setMessage(question(link))
                .setPositiveButton("Yes") { _, _ -> go(link) }
                .setNegativeButton("Not now") { _, _ -> finish() }
                .setOnCancelListener { finish() }
                .show()
            else -> go(link)
        }
    }

    private fun question(l: CharmLink) = when (l) {
        is CharmLink.Unlock -> "Unlock ${CharmActions.title(l.event)} on the charm now?"
        CharmLink.DoorOpen -> "Open today's door on the charm?"
        is CharmLink.Pin -> "Make chapter ${l.id} today's story until you unpin it?"
        else -> "Do this on the charm?"
    }

    private fun go(l: CharmLink) {
        val g = CharmApp.graph
        val app = applicationContext
        if (l != CharmLink.Status) say("Asking the charm…")
        g.scope.launch {
            val answer = try { CharmActions.run(g, l) } catch (e: Exception) { e.message ?: "The charm didn't answer." }
            withContext(Dispatchers.Main) { Toast.makeText(app, answer, Toast.LENGTH_LONG).show() }
        }
        finish()
    }

    private fun say(s: String) = Toast.makeText(applicationContext, s, Toast.LENGTH_SHORT).show()
}
