package dev.storycharm.charmstudio.charm

import android.content.Context
import android.content.Intent
import androidx.core.net.toUri
import androidx.core.content.pm.ShortcutInfoCompat
import androidx.core.content.pm.ShortcutManagerCompat
import androidx.core.graphics.drawable.IconCompat
import dev.storycharm.charmstudio.CharmActionActivity
import dev.storycharm.charmstudio.R

/**
 * Launcher shortcuts (long-press the app icon, or drag one to the home screen) for the story on the charm: its first
 * surprises and missions. The fixed ones (check, bark) are in res/xml/shortcuts.xml.
 */
object CharmShortcuts {
    /** What to offer for [index], most useful first; the launcher shows only a few. */
    fun pick(index: StoryIndex, max: Int): List<Pair<CharmLink, String>> {
        val missions = index.events.map { e -> CharmLink.Unlock(e) to "Unlock ${CharmActions.title(e)}" }
        val surprises = index.fx.map { id -> CharmLink.Surprise(id) to CharmActions.title(id) }
        return (missions.take(1) + surprises + missions.drop(1)).take(max.coerceAtLeast(0))
    }

    fun publish(ctx: Context, index: StoryIndex) {
        // Static shortcuts count toward the per-activity limit: two are in shortcuts.xml.
        val room = ShortcutManagerCompat.getMaxShortcutCountPerActivity(ctx) - 2
        val list = pick(index, minOf(room, 3)).map { (link, label) ->
            ShortcutInfoCompat.Builder(ctx, CharmLink.uri(link))
                .setShortLabel(label.take(25))
                .setLongLabel("$label on the charm".take(45))
                .setIcon(IconCompat.createWithResource(ctx, R.mipmap.ic_launcher))
                .setIntent(Intent(Intent.ACTION_VIEW, CharmLink.uri(link).toUri(), ctx, CharmActionActivity::class.java))
                .build()
        }
        try { ShortcutManagerCompat.setDynamicShortcuts(ctx, list) } catch (_: Exception) { }   // rate-limited or no launcher: not worth a crash
    }
}
