package dev.storycharm.charmstudio.ui

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.luminance
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.DeviceFontFamilyName
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

/** The iPhone app's colours (Theme.swift), so both apps look like one product. `gold` is dark enough for words in
 *  the light theme; `shine` is the brighter gold for pictures and bars. */
@Immutable
class Palette(val accent: Color, val gold: Color, val good: Color, val bad: Color, val page: Color, val card: Color, val field: Color,
              val text: Color, val quiet: Color, val line: Color, val shine: Color)

private val DayPalette = Palette(accent = Color(0xFF5445D9), gold = Color(0xFF8F5F00), good = Color(0xFF177F46), bad = Color(0xFFCC2E29),
    page = Color(0xFFF2F2F7), card = Color.White, field = Color(0xFFF2F2F7), text = Color(0xFF111114), quiet = Color(0xFF67676E), line = Color(0xFFE2E2E8), shine = Color(0xFFE09B0B))

private val NightPalette = Palette(accent = Color(0xFF9E94FF), gold = Color(0xFFFFD16B), good = Color(0xFF73E09E), bad = Color(0xFFFF8C80),
    page = Color.Black, card = Color(0xFF1C1C1E), field = Color(0xFF2C2C2E), text = Color(0xFFF5F5F7), quiet = Color(0xFFA1A1A8), line = Color(0xFF38383A), shine = Color(0xFFFFD16B))

/** The charm's own gold, for drawings of the charm: the same in light and dark. */
val CharmGold = Color(0xFFF0C86E)

private val LocalPalette = staticCompositionLocalOf { DayPalette }
val pal: Palette @Composable get() = LocalPalette.current

/** Readable text on a solid tint: the dark theme's tints are pale, so white would wash out. */
fun onTint(tint: Color): Color = if (tint.luminance() > 0.25f) Color(0xFF15122B) else Color.White

// WHY: the iPhone app uses a rounded face. Newer Pixels have one built in; any other phone uses its own font.
@OptIn(ExperimentalTextApi::class)
private val Round = FontFamily(listOf(FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold, FontWeight.Bold).flatMap {
    listOf(Font(DeviceFontFamilyName("google-sans-flex"), weight = it,
        variationSettings = FontVariation.Settings(FontVariation.weight(it.weight), FontVariation.Setting("ROND", 100f))),
        Font(DeviceFontFamilyName("google-sans"), weight = it))
})

private fun style(size: Int, line: Int, weight: FontWeight = FontWeight.Normal) =
    TextStyle(fontFamily = Round, fontSize = size.sp, lineHeight = line.sp, fontWeight = weight)

private val Type = Typography(
    headlineLarge = style(34, 40, FontWeight.Bold),
    headlineMedium = style(28, 34, FontWeight.Bold),
    headlineSmall = style(24, 30, FontWeight.Bold),
    titleLarge = style(22, 28, FontWeight.Bold),
    titleMedium = style(17, 23, FontWeight.SemiBold),
    titleSmall = style(15, 20, FontWeight.SemiBold),
    bodyLarge = style(17, 24),
    bodyMedium = style(15, 21),
    bodySmall = style(13, 18),
    labelLarge = style(17, 22, FontWeight.SemiBold),
    labelMedium = style(13, 18, FontWeight.Medium),
    labelSmall = style(11, 14, FontWeight.Medium),
)

private fun scheme(p: Palette, dark: Boolean) = (if (dark) darkColorScheme() else lightColorScheme()).copy(
    primary = p.accent, onPrimary = onTint(p.accent), secondary = p.gold, onSecondary = onTint(p.gold), tertiary = p.good, onTertiary = onTint(p.good),
    error = p.bad, onError = onTint(p.bad), background = p.page, onBackground = p.text, surface = p.card, onSurface = p.text,
    surfaceVariant = p.field, onSurfaceVariant = p.quiet, surfaceContainerLowest = p.card, surfaceContainerLow = p.card, surfaceContainer = p.card,
    surfaceContainerHigh = p.card, surfaceContainerHighest = p.field, outline = p.quiet, outlineVariant = p.line, surfaceTint = Color.Transparent,
)

@Composable
fun CharmTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    val p = if (dark) NightPalette else DayPalette
    CompositionLocalProvider(LocalPalette provides p) {
        MaterialTheme(colorScheme = scheme(p, dark), typography = Type, content = content)
    }
}
