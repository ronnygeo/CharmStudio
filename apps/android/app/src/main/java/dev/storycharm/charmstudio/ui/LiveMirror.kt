package dev.storycharm.charmstudio.ui

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.os.SystemClock
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import dev.storycharm.charmstudio.CharmApp
import dev.storycharm.charmstudio.story.StoryFrames
import org.json.JSONObject
import java.io.File

/** The charm's screen mirrored: it says which clip it is playing (and how far in), and the phone plays the same
 *  clip from its own copy of the build, with the caption underneath. Nothing but that line crosses Bluetooth. */
@Composable
fun LiveMirror() {
    val g = CharmApp.graph
    val now by g.ble.now.collectAsStateWithLifecycle()
    val status by g.ble.status.collectAsStateWithLifecycle()
    val n = now
    SectionCard("On the charm now", icon = Ico.Eye) {
        if (n == null) { Muted(if (status == null) "Connect to the charm to see what it is showing." else "This charm's firmware doesn't report its screen yet."); return@SectionCard }
        // The phone's build of the same story (by title), the most recent one built.
        val build = remember(status?.story) {
            g.store.list().map { g.store.buildDir(it.id) }.filter { File(it, "story.json").isFile }
                .filter { d -> try { JSONObject(File(d, "story.json").readText()).optString("title") == status?.story } catch (e: Exception) { false } }
                .maxByOrNull { File(it, "story.json").lastModified() }
        }
        var frame by remember { mutableStateOf<Bitmap?>(null) }
        LaunchedEffect(n, build) {
            frame = null
            val clip = build?.let { b -> withContext(Dispatchers.IO) { StoryFrames.clip(b, n.clip) } } ?: return@LaunchedEffect
            val sign = n.sign?.let { s -> withContext(Dispatchers.IO) { try { File(build, s.trimStart('/')).readBytes().let { BitmapFactory.decodeByteArray(it, 0, it.size) } } catch (e: Exception) { null } } }
            while (true) {
                val ms = n.t + (SystemClock.elapsedRealtime() - n.at)
                var k = (ms * clip.fps / 1000).toInt(); k = if (n.loop) k % clip.n else minOf(k, clip.n - 1)
                val bmp = withContext(Dispatchers.Default) { clip.bitmap(k) }
                frame = if (sign != null && bmp != null) withSign(bmp, sign, status) else bmp
                if (!n.loop && k >= clip.n - 1) break
                delay(1000L / clip.fps)
            }
        }
        Box(Modifier.fillMaxWidth().aspectRatio(466f / 284f).clip(RoundedCornerShape(topStartPercent = 50, topEndPercent = 50, bottomStartPercent = 5, bottomEndPercent = 5)).background(Color.Black)) {
            frame?.let { Image(it.asImageBitmap(), "What the charm is showing", Modifier.fillMaxWidth(), contentScale = ContentScale.Crop) }
                ?: Text(if (build == null) "Build this story on the phone to see the picture." else "", Modifier.padding(16.dp), color = Color.White)
        }
        if (n.words.isNotEmpty()) Text(n.words, Modifier.fillMaxWidth().background(Color(0xFF3A0F2E), RoundedCornerShape(12.dp)).padding(12.dp),
            color = Color(0xFFFBE9C3), textAlign = TextAlign.Center, style = MaterialTheme.typography.bodyLarge)
        if (n.pages > 1) Muted("Page ${n.page + 1} of ${n.pages}")
        if (n.door) IconText("The morning door is listening for the magic word.", Ico.Door, pal.quiet, MaterialTheme.typography.bodyMedium)
    }
}

/** The countdown's day sign drawn onto its still, where the charm puts it (466-wide screen px). */
private fun withSign(base: Bitmap, sign: Bitmap, status: dev.storycharm.charmstudio.ble.CharmStatus?): Bitmap {
    val out = base.copy(Bitmap.Config.ARGB_8888, true)
    android.graphics.Canvas(out).drawBitmap(sign, 290f * out.width / 466f, 206f * out.width / 466f, null)
    return out
}
