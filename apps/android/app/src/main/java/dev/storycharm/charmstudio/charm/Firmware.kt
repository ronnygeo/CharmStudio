package dev.storycharm.charmstudio.charm

import java.io.File

/** Firmware checks the app makes before a single byte is sent (the charm checks again and keeps its old image on failure). */
object Firmware {
    const val MAX_BYTES = 2L * 1024 * 1024
    const val MIN_BYTES = 64L

    /** An app image carries this at byte 32; the whole-chip image for USB flashing starts with 0xE9 too, without it. */
    private val APP_MARK = listOf(0x32, 0x54, 0xCD, 0xAB)
    const val WHOLE_CHIP = "That is the whole-chip image for flashing over USB. Over Wi-Fi, send charm-update.bin instead."

    sealed interface Check {
        data class Ok(val size: Long) : Check
        data class Bad(val why: String) : Check
    }

    fun check(f: File): Check {
        if (!f.isFile) return Check.Bad("That file cannot be read.")
        val size = f.length()
        if (size < MIN_BYTES) return Check.Bad("Too small to be firmware (${size} bytes).")
        if (size >= MAX_BYTES) return Check.Bad("Too big: ${size / 1024} KB. The charm takes images under 2 MB.")
        val head = f.inputStream().use { s -> List(36) { s.read() } }
        val magic = head[0]
        if (magic != 0xE9) return Check.Bad("Not an ESP32 firmware image (first byte is 0x%02X, expected 0xE9).".format(magic))
        if (head.subList(32, 36) != APP_MARK) return Check.Bad(WHOLE_CHIP)
        return Check.Ok(size)
    }
}
