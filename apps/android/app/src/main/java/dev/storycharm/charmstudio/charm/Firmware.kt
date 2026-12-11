package dev.storycharm.charmstudio.charm

import java.io.File

/** Firmware checks the app makes before a single byte is sent (the charm checks again and keeps its old image on failure). */
object Firmware {
    const val MAX_BYTES = 2L * 1024 * 1024
    const val MIN_BYTES = 64L

    sealed interface Check {
        data class Ok(val size: Long) : Check
        data class Bad(val why: String) : Check
    }

    fun check(f: File): Check {
        if (!f.isFile) return Check.Bad("That file cannot be read.")
        val size = f.length()
        if (size < MIN_BYTES) return Check.Bad("Too small to be firmware (${size} bytes).")
        if (size >= MAX_BYTES) return Check.Bad("Too big: ${size / 1024} KB. The charm takes images under 2 MB.")
        val magic = f.inputStream().use { it.read() }
        if (magic != 0xE9) return Check.Bad("Not an ESP32 firmware image (first byte is 0x%02X, expected 0xE9).".format(magic))
        return Check.Ok(size)
    }
}
