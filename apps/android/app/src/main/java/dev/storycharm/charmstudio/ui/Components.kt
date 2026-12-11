package dev.storycharm.charmstudio.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp

enum class Tone { Plain, Good, Bad, Warn }

val CardShape = RoundedCornerShape(24.dp)

/** A card with a quiet heading, as on the iPhone. A tone washes the card with its colour. */
@android.annotation.SuppressLint("ModifierParameter")
@Composable
fun SectionCard(title: String? = null, tone: Tone = Tone.Plain, icon: ImageVector? = null, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    val p = pal
    val wash = when (tone) { Tone.Plain -> null; Tone.Good -> p.good; Tone.Bad -> p.bad; Tone.Warn -> p.gold }
    Column(modifier.fillMaxWidth().clip(CardShape).background(wash?.copy(alpha = 0.12f)?.compositeOver(p.card) ?: p.card).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)) {
        if (title != null) IconText(title, icon, wash ?: p.quiet, MaterialTheme.typography.titleMedium)
        content()
    }
}

@Composable
fun IconText(text: String, icon: ImageVector?, tint: Color = pal.text, style: TextStyle = MaterialTheme.typography.bodyLarge, modifier: Modifier = Modifier) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        if (icon != null) Icon(icon, null, Modifier.size((style.fontSize.value * 1.2f).dp), tint)
        Text(text, color = tint, style = style)
    }
}

/** Solid when it is the main thing to do, tinted otherwise. */
@Composable
fun BigButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, icon: ImageVector? = null,
              tint: Color = pal.accent, prominent: Boolean = true) {
    val bg = if (prominent) tint else tint.copy(alpha = 0.14f)
    val fg = if (prominent) onTint(tint) else tint
    Button(onClick, modifier.fillMaxWidth().heightIn(min = 52.dp).alpha(if (enabled) 1f else 0.4f), enabled = enabled, shape = RoundedCornerShape(16.dp),
        elevation = null, contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp),
        colors = ButtonDefaults.buttonColors(containerColor = bg, contentColor = fg, disabledContainerColor = bg, disabledContentColor = fg)) {
        if (icon != null) { Icon(icon, null, Modifier.size(20.dp)); Spacer(Modifier.width(8.dp)) }
        Text(text, style = MaterialTheme.typography.labelLarge, maxLines = 2, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun SoftButton(text: String, onClick: () -> Unit, modifier: Modifier = Modifier, enabled: Boolean = true, icon: ImageVector? = null, tint: Color = pal.accent) =
    BigButton(text, onClick, modifier, enabled, icon, tint, prominent = false)

@Composable
fun Tag(text: String, icon: ImageVector? = null, tint: Color = pal.quiet) {
    Row(Modifier.clip(CircleShape).background(tint.copy(alpha = 0.13f)).padding(horizontal = 10.dp, vertical = 5.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        if (icon != null) Icon(icon, null, Modifier.size(14.dp), tint)
        Text(text, color = tint, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun Bar(fraction: Float, tint: Color = pal.accent) {
    val f by animateFloatAsState(fraction.coerceIn(0f, 1f), label = "bar")
    Box(Modifier.fillMaxWidth().height(10.dp).clip(CircleShape).background(tint.copy(alpha = 0.15f))) {
        if (f > 0f) Box(Modifier.fillMaxWidth(f).fillMaxHeight().clip(CircleShape).background(tint))
    }
}

/** A bar when the amount is known, otherwise a spinner beside the words. */
@Composable
fun Progress(label: String, detail: String, fraction: Float?) {
    if (fraction == null) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            CircularProgressIndicator(Modifier.size(20.dp), color = pal.accent, strokeWidth = 2.5.dp)
            Column { Text(label, color = pal.quiet, style = MaterialTheme.typography.bodyLarge); if (detail.isNotEmpty()) Muted(detail) }
        }
    } else Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
            Muted(detail)
        }
        Bar(fraction)
    }
}

@Composable
fun ToggleRow(title: String, on: Boolean, detail: String? = null, icon: ImageVector? = null, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        if (icon != null) Icon(icon, null, Modifier.size(22.dp), pal.accent)
        Column(Modifier.weight(1f)) { Text(title, style = MaterialTheme.typography.bodyLarge); if (detail != null) Muted(detail) }
        Switch(on, onChange, colors = SwitchDefaults.colors(checkedTrackColor = pal.accent, checkedThumbColor = Color.White,
            uncheckedTrackColor = pal.line, uncheckedThumbColor = Color.White, uncheckedBorderColor = Color.Transparent))
    }
}

/** A filled, rounded text field with its name above it. */
@Composable
fun Field(value: String, onChange: (String) -> Unit, label: String? = null, placeholder: String = "", modifier: Modifier = Modifier, singleLine: Boolean = true,
          style: TextStyle = MaterialTheme.typography.bodyLarge, keys: KeyboardOptions = KeyboardOptions.Default, hide: VisualTransformation = VisualTransformation.None) {
    val none = Color.Transparent
    TextField(value, onChange, modifier.fillMaxWidth(), singleLine = singleLine, textStyle = style, keyboardOptions = keys, visualTransformation = hide,
        shape = RoundedCornerShape(14.dp), label = label?.let { { Text(it) } }, placeholder = { Text(placeholder, style = style, color = pal.quiet) },
        colors = TextFieldDefaults.colors(focusedContainerColor = pal.field, unfocusedContainerColor = pal.field, disabledContainerColor = pal.field,
            focusedIndicatorColor = none, unfocusedIndicatorColor = none, disabledIndicatorColor = none))
}

@Composable
fun Muted(text: String, modifier: Modifier = Modifier) = Text(text, modifier, style = MaterialTheme.typography.bodyMedium, color = pal.quiet)

@Composable
fun Problem(text: String) = IconText(text, Ico.Warn, pal.bad)

@Composable
fun Happy(text: String) = IconText(text, Ico.CheckDisc, pal.good, MaterialTheme.typography.titleMedium)

@Composable
fun Bold(text: String) = Text(text, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)

@Composable
fun Gap(h: Int = 8) = Spacer(Modifier.height(h.dp))

fun bytesText(b: Long): String = when {
    b >= 1_000_000 -> "%.1f MB".format(b / 1_000_000.0)
    b >= 1_000 -> "${b / 1000} KB"
    else -> "$b B"
}
