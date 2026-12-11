package dev.storycharm.charmstudio.ui

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.unit.dp

/** The app's icons, drawn here as 24-unit line art: the small Material set has no books, door or battery, and the
 *  full one is a very large dependency. `fill` is a second, solid path. */
object Ico {
    private val ink = SolidColor(Color.Black)

    private fun draw(name: String, line: String = "", fill: String = ""): Lazy<ImageVector> = lazy(LazyThreadSafetyMode.NONE) {
        ImageVector.Builder(name, 24.dp, 24.dp, 24f, 24f).apply {
            if (fill.isNotEmpty()) addPath(PathParser().parsePathString(fill).toNodes(), fill = ink)
            if (line.isNotEmpty()) addPath(PathParser().parsePathString(line).toNodes(), stroke = ink, strokeLineWidth = 2f,
                strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round)
        }.build()
    }

    private const val DISC = "M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"
    private const val STAR = "M12 2.8l2.8 5.8 6.4.9-4.6 4.5 1.1 6.3-5.7-3-5.7 3 1.1-6.3L2.8 9.5l6.4-.9z"
    private const val BATTERY = "M5 7h11a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-11a2.5 2.5 0 0 1-2.5-2.5v-5a2.5 2.5 0 0 1 2.5-2.5zM21.5 11v2"

    // Tabs
    val Books by draw("books", "M4 4h3.5v16h-3.5zM7.5 4h4v16h-4zM14 5.2l3.6-1 4 15.1-3.6 1zM4 8h3.5M7.5 16h4")
    val Wifi by draw("wifi", "M2.5 9a14 14 0 0 1 19 0M5.8 12.6a9.2 9.2 0 0 1 12.4 0M9 16.1a4.5 4.5 0 0 1 6 0", "M10.7 19.2a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0")
    val Waves by draw("waves", "M8 16a5.6 5.6 0 0 1 0-8M16 8a5.6 5.6 0 0 1 0 8M5 19a9.9 9.9 0 0 1 0-14M19 5a9.9 9.9 0 0 1 0 14", "M10.2 12a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0")
    val Book by draw("book", "M12 6.5c-2-1.6-5-2.2-9-2v13.5c4-.2 7 .4 9 2c2-1.6 5-2.2 9-2v-13.5c-4-.2-7 .4-9 2zM12 6.5v13.5")

    // Moving around
    val Plus by draw("plus", "M12 5v14M5 12h14")
    val Back by draw("back", "M15 5l-7 7 7 7")
    val Next by draw("next", "M9 5l7 7-7 7")
    val Down by draw("down", "M5 9l7 7 7-7")

    // Stories
    val Folder by draw("folder", "M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-14a2 2 0 0 1-2-2z")
    val Link by draw("link", "M10 14a4 4 0 0 0 5.7 0l3.3-3.3a4 4 0 0 0-5.7-5.7l-1.5 1.5M14 10a4 4 0 0 0-5.7 0l-3.3 3.3a4 4 0 0 0 5.7 5.7l1.5-1.5")
    val Clipboard by draw("clipboard", "M9 4h6v3.5h-6zM9 5.5h-2a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-11a2 2 0 0 0-2-2h-2M9 12h6M9 16h4")
    val Tray by draw("tray", "M12 3v9M8.5 8.8l3.5 3.5 3.5-3.5M3 14h5l1.5 2.5h5l1.5-2.5h5v4a2 2 0 0 1-2 2h-14a2 2 0 0 1-2-2z")
    val Globe by draw("globe", "${DISC}M3 12h18M12 3c3 3 3.8 6 3.8 9s-.8 6-3.8 9c-3-3-3.8-6-3.8-9s.8-6 3.8-9")
    val Hammer by draw("hammer", "M13 10l-8.5 8.5a1.8 1.8 0 0 0 2.5 2.5l8.5-8.5M9.5 6.5l4-3.5 7.5 7.5-3 3z")
    val Layers by draw("layers", "M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5")
    val Lines by draw("lines", "M4 6h16M4 12h16M4 18h10")
    val Tap by draw("tap", "M9.5 13.5v-6a1.7 1.7 0 0 1 3.4 0v4.5l4.6 1a2.2 2.2 0 0 1 1.7 2.5l-.7 3.5a2.5 2.5 0 0 1-2.5 2h-3.5a3 3 0 0 1-2.5-1.3l-3.5-5a1.5 1.5 0 0 1 2.3-1.9zM6.5 7.5a4.7 4.7 0 0 1 9.4 0")
    val Cards by draw("cards", "M4 10h16v10h-16zM6 6.8h12M8 3.6h8")
    val Trash by draw("trash", "M4 7h16M9 7v-3h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5")
    val Send by draw("send", "M21 3l-7 18-3.5-7.5-7.5-3.5zM21 3l-10.5 10.5")
    val Voice by draw("voice", "M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4")
    val Eye by draw("eye", "M2.5 12c2.5-4.5 5.7-6.5 9.5-6.5s7 2 9.5 6.5c-2.5 4.5-5.7 6.5-9.5 6.5s-7-2-9.5-6.5zM9.2 12a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0")
    val Play by draw("play", "M7 4.5l12 7.5-12 7.5z")
    val Pin by draw("pin", "M9 3h6l-.8 6.5 3.3 3.5h-11l3.3-3.5zM12 13v8")

    // Answers
    val Check by draw("check", "M5 12.5l4.5 4.5 9.5-10")
    val CheckDisc by draw("checkDisc", "${DISC}M8 12.3l2.8 2.8 5.2-5.7")
    val Warn by draw("warn", "M12 4l9.3 16h-18.6zM12 10v4.5M12 17.3v.1")
    val Wrong by draw("wrong", "${DISC}M9 9l6 6M15 9l-6 6")

    // The charm
    val Sparkles by draw("sparkles", "", "M10 3.5c.9 5 2.6 6.7 7.5 7.5c-4.9.8-6.6 2.5-7.5 7.5c-.9-5-2.6-6.7-7.5-7.5c4.9-.8 6.6-2.5 7.5-7.5zM18.5 2c.4 2.2 1.2 3 3.5 3.5c-2.3.5-3.1 1.3-3.5 3.5c-.4-2.2-1.2-3-3.5-3.5c2.3-.5 3.1-1.3 3.5-3.5zM18.5 15c.4 2.2 1.2 3 3.5 3.5c-2.3.5-3.1 1.3-3.5 3.5c-.4-2.2-1.2-3-3.5-3.5c2.3-.5 3.1-1.3 3.5-3.5z")
    val Star by draw("star", STAR)
    val StarFull by draw("starFull", STAR, STAR)
    val Heart by draw("heart", "M12 20c-6-4.3-9-7.6-9-11.2a4.8 4.8 0 0 1 9-2.3a4.8 4.8 0 0 1 9 2.3c0 3.6-3 6.9-9 11.2z")
    val Battery by draw("battery", BATTERY, "M5.5 10h6.5v4h-6.5z")
    val Bolt by draw("bolt", "M13 3l-8 11h6l-1 7 8-11h-6z")
    val Thermometer by draw("thermometer", "M10 13.5v-8a2 2 0 0 1 4 0v8a4 4 0 1 1-4 0zM12 10v6")
    val Hourglass by draw("hourglass", "M6 3h12M6 21h12M7.5 3c0 5 9 6 9 11v7M16.5 3c0 5-9 6-9 11v7")
    val House by draw("house", "M3.5 11l8.5-7.5 8.5 7.5M6 9.5v10.5h12v-10.5M10 20v-5.5h4v5.5")
    val Chip by draw("chip", "M6.5 6.5h11v11h-11zM10 10h4v4h-4zM9.5 3v3.5M14.5 3v3.5M9.5 17.5v3.5M14.5 17.5v3.5M3 9.5h3.5M3 14.5h3.5M17.5 9.5h3.5M17.5 14.5h3.5")
    val Sliders by draw("sliders", "M4 8h8M18 8h2M4 16h2M12 16h8M12 8a3 3 0 1 0 6 0a3 3 0 1 0 -6 0M6 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0")
    val Key by draw("key", "M4 15.5a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M11 12.7l8.5-8.5M16 7.7l3 3")
    val Clock by draw("clock", "${DISC}M12 7v5.2l3.5 2")
    val Sun by draw("sun", "M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4")
    val Bell by draw("bell", "M5 17.5c1.5-1.7 2-3.5 2-7a5 5 0 0 1 10 0c0 3.5.5 5.3 2 7zM10 20.5h4")
    val Place by draw("place", "M12 21.5c-4.7-4.8-7-8.5-7-11.7a7 7 0 0 1 14 0c0 3.2-2.3 6.9-7 11.7zM9.5 9.8a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0")
    val Unlock by draw("unlock", "M5.5 11h13v9.5h-13zM8.5 11v-3.5a3.5 3.5 0 0 1 6.8-1.2M12 14.8v2")
    val Note by draw("note", "M9 18v-12.5l10-2v12.5M4 18a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0M14 16a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0")

    // Guide
    val Buttons by draw("buttons", "M2.5 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M21.5 7.5v3M21.5 13.5v4")
    val Door by draw("door", "M3.5 21h17M6 21v-15a3 3 0 0 1 3-3h6a3 3 0 0 1 3 3v15M14.3 12v1.5")
    val Search by draw("search", "M4 10.5a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0 -13 0M15.5 15.5l5 5")
    val Moon by draw("moon", "M20 14.5a8.5 8.5 0 1 1-10.5-10.5a7 7 0 0 0 10.5 10.5z")
    val Download by draw("download", "${DISC}M12 7.5v8.5M8.5 12.7l3.5 3.5 3.5-3.5")
    val Wrench by draw("wrench", "M14.5 6.5a4.5 4.5 0 0 1 5.5-3l-2.7 3 1.7 2 2.8-2.2a4.5 4.5 0 0 1-6.3 5l-8.3 8.4a2 2 0 0 1-2.9-2.9l8.4-8.3a4.5 4.5 0 0 1 1.8-2z")
}
