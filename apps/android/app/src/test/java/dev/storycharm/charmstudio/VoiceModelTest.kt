package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.voice.VoiceVariant
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class VoiceModelTest {
    /** GOT: the full voice once carried the compact one's checksum, so every download was thrown away. */
    @Test fun checksumsAreThePublishersOwn() {
        assertEquals("912804855a04745fa77a30be545b3f9a5d15c4d66db00b88cbcd4921df605ac7", VoiceVariant.FULL.sha256)
        assertEquals("c9f0dd393615805b0bab050c340834d5e684e732aec91c0e860cd30e982c08bd", VoiceVariant.COMPACT.sha256)
    }

    /** Both apps offer the compact voice: same file, same checksum. */
    @Test fun compactVoiceMatchesTheIPhoneApp() {
        val swift = generateSequence(File("").absoluteFile) { it.parentFile }.map { File(it, "ios/Sources/Voice/ModelManager.swift") }.first { it.isFile }.readText()
        assertEquals(true, VoiceVariant.COMPACT.url in swift && VoiceVariant.COMPACT.sha256 in swift)
    }
}
