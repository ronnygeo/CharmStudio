package dev.storycharm.charmstudio.shots

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.core.Issue
import dev.storycharm.charmstudio.core.Plan
import dev.storycharm.charmstudio.core.StoryDay
import dev.storycharm.charmstudio.core.Validation
import dev.storycharm.charmstudio.story.StoryEntry
import dev.storycharm.charmstudio.ui.AppRoot
import dev.storycharm.charmstudio.ui.BuildCard
import dev.storycharm.charmstudio.ui.Check
import dev.storycharm.charmstudio.ui.CharmScreen
import dev.storycharm.charmstudio.ui.CharmTheme
import dev.storycharm.charmstudio.ui.GuideScreen
import dev.storycharm.charmstudio.ui.Ico
import dev.storycharm.charmstudio.ui.LiveScreen
import dev.storycharm.charmstudio.ui.MagicWordsCard
import dev.storycharm.charmstudio.ui.PlanCard
import dev.storycharm.charmstudio.ui.Progress
import dev.storycharm.charmstudio.ui.SectionCard
import dev.storycharm.charmstudio.ui.Tone
import dev.storycharm.charmstudio.ui.ValidationCard
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import java.io.File

/** Renders the real screens to PNGs in app/build/shots, in both themes, for a look. Not assertions on pixels. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [35], qualifiers = "w411dp-h891dp-xxhdpi", application = dev.storycharm.charmstudio.TestApp::class)
class ScreenshotTest {
    @get:Rule val rule = androidx.compose.ui.test.junit4.createAndroidComposeRule<androidx.activity.ComponentActivity>()

    private fun shot(name: String, dark: Boolean, body: @Composable () -> Unit) {
        rule.setContent { CharmTheme(dark) { Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.background) { body() } } }
        rule.waitForIdle()
        val dir = File("build/shots").apply { mkdirs() }
        val v = rule.activity.window.decorView
        val bmp = android.graphics.Bitmap.createBitmap(v.width, v.height, android.graphics.Bitmap.Config.ARGB_8888)
        v.draw(android.graphics.Canvas(bmp))
        File(dir, "$name-${if (dark) "dark" else "light"}.png").outputStream().use { bmp.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it) }
    }

    private val good = Validation(true, emptyList(), listOf(Issue(0, "Unknown key mood: ignored")), Plan(8, 3, 4, 120, 5000, 24_300_000))
    private val bad = Validation(false, listOf(Issue(14, "Page line is 71 characters; the limit is 60"), Issue(22, "Chapter \"The Egg\" has no when:")), emptyList(), null)

    private fun parts() = @Composable {
        Column(Modifier.padding(20.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(16.dp)) {
            ValidationCard(Check.Got(good)); ValidationCard(Check.Got(bad))
            SectionCard("Build on this phone") { Progress("Voice", "132 of 340", 0.39f) }
            SectionCard("Sending", Tone.Warn) { Progress("File 12 of 40", "4.1 MB of 24.3 MB", 0.17f) }
        }
    }

    @Test fun storyLight() = shot("story", false) { AppRoot() }
    @Test fun storyDark() = shot("story", true) { AppRoot() }
    @Test fun cardsLight() = shot("cards", false, parts())
    @Test fun cardsDark() = shot("cards", true, parts())
    @Test fun charmLight() = shot("charm", false) { CharmScreen() }
    @Test fun charmDark() = shot("charm", true) { CharmScreen() }
    @Test fun liveLight() = shot("live", false) { LiveScreen() }
    @Test fun liveDark() = shot("live", true) { LiveScreen() }
    @Test fun guideLight() = shot("guide", false) { GuideScreen() }
    @Test fun guideDark() = shot("guide", true) { GuideScreen() }

    private fun withStories(): StoryEntry {
        val store = CharmApp.graph.store
        store.add("---\ncharm: 1\ntitle: The Lantern Keeper\n---\n", "gist.github.com", 1)
        return store.add("---\ncharm: 1\ntitle: Hello, Charm\n---\n", "hello-charm.md", 2)
    }

    @Test fun listLight() { withStories(); shot("list", false) { AppRoot() } }
    @Test fun listDark() { withStories(); shot("list", true) { AppRoot() } }

    private fun detail(): @Composable () -> Unit {
        val s = withStories()
        val days = listOf(StoryDay("c01", "The first light", "2020-01-01", "lantern"), StoryDay("c02", "The long way home", "2099-01-02", "candle"))
        return {
            Column(Modifier.padding(16.dp), verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(16.dp)) {
                PlanCard(good.plan!!); MagicWordsCard(s.id, days); BuildCard(s, true, good, {})
            }
        }
    }

    @Test fun detailLight() = shot("detail", false, detail())
    @Test fun detailDark() = shot("detail", true, detail())

    /** Every icon, each drawn from its path: a mistyped path fails here rather than on someone's phone. */
    @OptIn(ExperimentalLayoutApi::class)
    @Test fun icons() = shot("icons", false) {
        val all = Ico::class.java.methods.filter { it.returnType == ImageVector::class.java && it.parameterCount == 0 }.sortedBy { it.name }
        check(all.size > 40)
        FlowRow(Modifier.padding(8.dp)) { all.forEach { m ->
            Column(Modifier.size(64.dp, 72.dp)) { Icon(m.invoke(Ico) as ImageVector, null, Modifier.size(44.dp)); Text(m.name.drop(3), style = MaterialTheme.typography.labelSmall) }
        } }
    }
}
