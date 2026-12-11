package dev.storycharm.charmstudio

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import kotlinx.coroutines.launch
import dev.storycharm.charmstudio.charm.CharmActions
import dev.storycharm.charmstudio.charm.CharmShortcuts
import dev.storycharm.charmstudio.ui.AppRoot
import dev.storycharm.charmstudio.ui.CharmTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if (savedInstanceState == null) CharmApp.graph.importer.fromIntent(intent)
        setContent { CharmTheme { AppRoot() } }
    }

    override fun onResume() {
        super.onResume()
        val g = CharmApp.graph
        val ctx = applicationContext
        g.scope.launch { CharmShortcuts.publish(ctx, CharmActions.currentIndex(g)) }   // the story's surprises on the launcher
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        CharmApp.graph.importer.fromIntent(intent)
    }
}
