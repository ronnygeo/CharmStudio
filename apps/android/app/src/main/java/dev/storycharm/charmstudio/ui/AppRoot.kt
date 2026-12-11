package dev.storycharm.charmstudio.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.displayCutout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBars
import androidx.compose.foundation.layout.union
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import dev.storycharm.charmstudio.CharmApp

private enum class Tab(val label: String, val icon: ImageVector) {
    Stories("Stories", Ico.Books), Charm("Charm", Ico.Wifi), Live("Live", Ico.Waves), Guide("Guide", Ico.Book)
}

@Composable
fun AppRoot() {
    var tab by rememberSaveable { mutableIntStateOf(0) }
    var story by rememberSaveable { mutableStateOf<String?>(null) }
    var seen by rememberSaveable { mutableStateOf<String?>(null) }
    val added by CharmApp.graph.added.collectAsStateWithLifecycle()
    // A story just brought in (here or shared from another app) opens once, not again on every visit to the tab.
    LaunchedEffect(added) { added?.takeIf { it != seen }?.let { seen = it; story = it; tab = 0 } }
    val kept = rememberSaveableStateHolder()   // each tab keeps its place
    Scaffold(
        containerColor = pal.page,
        contentWindowInsets = WindowInsets.systemBars.union(WindowInsets.displayCutout),
        bottomBar = {
            Column {
                HorizontalDivider(thickness = 0.5.dp, color = pal.line)
                NavigationBar(containerColor = pal.card, tonalElevation = 0.dp) {
                    Tab.entries.forEachIndexed { i, t ->
                        NavigationBarItem(tab == i, { if (tab == i && i == 0) story = null; tab = i }, { Icon(t.icon, null, Modifier.size(26.dp)) },
                            label = { Text(t.label, style = MaterialTheme.typography.labelSmall) },
                            colors = NavigationBarItemDefaults.colors(selectedIconColor = pal.accent, selectedTextColor = pal.accent,
                                indicatorColor = Color.Transparent, unselectedIconColor = pal.quiet, unselectedTextColor = pal.quiet))
                    }
                }
            }
        },
    ) { pad ->
        // GOT: without consumeWindowInsets the keyboard padding counts the bars a second time.
        Box(Modifier.fillMaxSize().padding(pad).consumeWindowInsets(pad).imePadding()) {
            kept.SaveableStateProvider(tab) {
                when (Tab.entries[tab]) {
                    Tab.Stories -> StoryScreen(story, { story = it }, onGoSend = { tab = 1 })
                    Tab.Charm -> CharmScreen(onGoStories = { tab = 0 })
                    Tab.Live -> LiveScreen()
                    Tab.Guide -> GuideScreen()
                }
            }
        }
    }
}
