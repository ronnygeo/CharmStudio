package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.charm.CancelledException
import dev.storycharm.charmstudio.charm.CharmException
import dev.storycharm.charmstudio.charm.CharmHttp
import dev.storycharm.charmstudio.charm.CharmSender
import dev.storycharm.charmstudio.charm.Firmware
import dev.storycharm.charmstudio.charm.LocalAddress
import dev.storycharm.charmstudio.charm.Manifest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Before
import org.junit.Test
import java.io.File
import java.nio.file.Files

/** Pack diff/send against firmware/tools/mock_charm.py on port 8082. */
class SendTest {
    private lateinit var mock: MockCharm
    private lateinit var pack: File

    @Before fun up() {
        mock = MockCharm()
        pack = Files.createTempDirectory("pack").toFile()
        write("story.json", "{\"charm\":1}"); write("c/c01/scene.spv", "a".repeat(5000)); write("c/c01/v0.spa", "b".repeat(300)); write("pl/home.spv", "c".repeat(9000))
    }
    @After fun down() { mock.close(); pack.deleteRecursively() }

    private fun write(p: String, s: String) { File(pack, p).apply { parentFile!!.mkdirs() }.writeText(s) }
    private fun api(pin: String = mock.pin) = CharmHttp("127.0.0.1", pin, mock.port)
    private fun onCharm(p: String) = File(mock.store, p)

    @Test fun firstSendPutsEveryFileThenManifestLast() {
        val order = ArrayList<String>()
        val s = CharmSender(api(), pack, true)
        val plan = s.plan()
        assertNull(plan.problem)
        assertEquals(4, plan.send.size)
        s.run(plan) { if (it.step.startsWith("/") && it.step !in order) order.add(it.step) }
        for (p in listOf("story.json", "c/c01/scene.spv", "c/c01/v0.spa", "pl/home.spv")) assertEquals(File(pack, p).readText(), onCharm(p).readText())
        assertEquals(Manifest.local(pack), Manifest.parse(onCharm("manifest.txt").readText()))
        assertEquals(4, order.size)
    }

    @Test fun sendingAgainResendsNothing() {
        CharmSender(api(), pack, true).let { it.run(it.plan()) {} }
        val again = CharmSender(api(), pack, true).plan()
        assertEquals(0, again.send.size); assertEquals(4, again.same); assertEquals(0, again.gone.size)
        val before = onCharm("c/c01/scene.spv").lastModified()
        Thread.sleep(20)
        CharmSender(api(), pack, true).let { it.run(it.plan()) {} }
        assertEquals(before, onCharm("c/c01/scene.spv").lastModified())
    }

    @Test fun onlyChangedFilesTravelAndFullPackDeletes() {
        CharmSender(api(), pack, true).let { it.run(it.plan()) {} }
        write("c/c01/v0.spa", "changed"); File(pack, "pl/home.spv").delete(); write("c/c02/new.spv", "n")
        val p = CharmSender(api(), pack, true).plan()
        assertEquals(setOf("/c/c01/v0.spa", "/c/c02/new.spv"), p.send.toSet())
        assertEquals(listOf("/pl/home.spv"), p.gone)
        CharmSender(api(), pack, true).run(p) {}
        assertFalse(onCharm("pl/home.spv").exists()); assertEquals("changed", onCharm("c/c01/v0.spa").readText())
    }

    @Test fun partialPackNeverDeletesAndKeepsManifestEntries() {
        CharmSender(api(), pack, true).let { it.run(it.plan()) {} }
        val part = Files.createTempDirectory("part").toFile()
        File(part, "c/c09").mkdirs(); File(part, "c/c09/x.spv").writeText("x")
        val p = CharmSender(api(), part, false).plan()
        assertEquals(emptyList<String>(), p.gone)
        CharmSender(api(), part, false).run(p) {}
        assertTrue(onCharm("pl/home.spv").exists())
        val m = Manifest.parse(onCharm("manifest.txt").readText())
        assertTrue("/pl/home.spv" in m && "/c/c09/x.spv" in m)
        part.deleteRecursively()
    }

    @Test fun wrongPinIsRefused() {
        try { api("000000").info(); fail("expected refusal") } catch (e: CharmException) { assertEquals(403, e.code); assertTrue(e.message!!.contains("PIN")) }
        try { CharmSender(api("000000"), pack, true).plan(); fail() } catch (e: CharmException) { assertEquals(403, e.code) }
        assertFalse(onCharm("story.json").exists())
    }

    @Test fun infoManifestAndClock() {
        val i = api().info()
        assertTrue(i.total > 0 && i.free > 0)
        assertEquals(emptyMap<String, String>(), api().manifest())
        api().clock(1_800_000_000, -18000)
    }

    @Test fun notEnoughRoomIsCaughtBeforeSending() {
        val big = File(pack, "big.bin"); big.outputStream().use { o -> val b = ByteArray(1 shl 20); repeat(30) { o.write(b) } }
        val p = CharmSender(api(), pack, true).plan()
        assertNotNull(p.problem); assertTrue(p.problem!!.startsWith("Not enough room"))
        try { CharmSender(api(), pack, true).run(p) {}; fail() } catch (e: IllegalArgumentException) {}
        assertFalse(onCharm("story.json").exists())
    }

    @Test fun longPathsAreCaught() {
        write("c/" + "x".repeat(45) + ".spv", "z")
        assertNotNull(CharmSender(api(), pack, true).plan().problem)
    }

    @Test fun cancelStopsAndANewSendFinishes() {
        val big = File(pack, "pl/big.spv"); big.outputStream().use { o -> val b = ByteArray(1 shl 20); repeat(8) { o.write(b) } }
        val a = api(); val s = CharmSender(a, pack, true)
        val plan = s.plan()
        try { s.run(plan) { if (it.bytesDone > 0) a.abort() }; fail("should cancel") } catch (e: CancelledException) {}
        assertFalse("manifest is only written at the end", onCharm("manifest.txt").exists())
        CharmSender(api(), pack, true).let { it.run(it.plan()) {} }
        assertEquals(Manifest.local(pack), Manifest.parse(onCharm("manifest.txt").readText()))
    }

    @Test fun firmwareChecksAndUpload() {
        // An app image: 0xE9 first and the app marker at byte 32. A whole-chip image has only the 0xE9.
        val mark = byteArrayOf(0x32, 0x54, 0xCD.toByte(), 0xAB.toByte())
        val good = File(pack, "good.bin").apply { writeBytes(byteArrayOf(0xE9.toByte()) + ByteArray(31) + mark + ByteArray(5000)) }
        val wholeChip = File(pack, "chip.bin").apply { writeBytes(byteArrayOf(0xE9.toByte()) + ByteArray(5000)) }
        val badMagic = File(pack, "bad.bin").apply { writeBytes(byteArrayOf(0x7F) + ByteArray(5000)) }
        val big = File(pack, "big.bin").apply { writeBytes(byteArrayOf(0xE9.toByte()) + ByteArray(2 * 1024 * 1024)) }
        val tiny = File(pack, "tiny.bin").apply { writeBytes(byteArrayOf(0xE9.toByte())) }
        assertTrue(Firmware.check(good) is Firmware.Check.Ok)
        assertTrue((Firmware.check(wholeChip) as Firmware.Check.Bad).why.contains("charm-update.bin"))
        assertTrue((Firmware.check(badMagic) as Firmware.Check.Bad).why.contains("0xE9"))
        assertTrue((Firmware.check(big) as Firmware.Check.Bad).why.contains("2 MB"))
        assertTrue(Firmware.check(tiny) is Firmware.Check.Bad)
        var sent = 0L
        api().firmware(good) { sent = it }
        assertEquals(good.length(), sent)
        try { api().firmware(badMagic); fail("mock refuses non-ESP images") } catch (e: CharmException) { assertEquals(500, e.code) }
        try { api("1").firmware(good); fail() } catch (e: CharmException) { assertEquals(403, e.code) }
    }

    @Test fun onlyHomeNetworkAddressesAreContacted() {
        assertTrue(LocalAddress.isLocal(java.net.InetAddress.getByName("192.168.1.20")))
        assertTrue(LocalAddress.isLocal(java.net.InetAddress.getByName("10.0.2.2")))
        assertTrue(LocalAddress.isLocal(java.net.InetAddress.getByName("169.254.3.4")))
        assertFalse(LocalAddress.isLocal(java.net.InetAddress.getByName("8.8.8.8")))
        try { CharmHttp("8.8.8.8", "123456").info(); fail() } catch (e: CharmException) { assertTrue(e.message!!.contains("home-network")) }
    }
}
