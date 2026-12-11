package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.ble.CharmStatus
import dev.storycharm.charmstudio.ble.LinkInfo
import dev.storycharm.charmstudio.ble.Path
import dev.storycharm.charmstudio.charm.Dest
import dev.storycharm.charmstudio.charm.LinkState
import dev.storycharm.charmstudio.charm.LocalAddress
import dev.storycharm.charmstudio.charm.Route
import dev.storycharm.charmstudio.charm.SendController
import dev.storycharm.charmstudio.charm.CharmHttp
import dev.storycharm.charmstudio.charm.CharmSender
import dev.storycharm.charmstudio.charm.Manifest
import dev.storycharm.charmstudio.build.PackMeta
import dev.storycharm.charmstudio.story.StoryStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import java.io.File
import java.net.InetAddress
import java.net.Socket
import java.nio.file.Files
import java.util.concurrent.atomic.AtomicInteger
import javax.net.SocketFactory

/** Contract 3a: the direct link and home Wi-Fi, minus the radios. */
class LinkTest {
    private fun status(wifi: String) = CharmStatus.parse("""{"fw":"x","story":"","ch":"","mode":"home","bat":50,"usb":0,"used":0,"total":1,"wifi":"$wifi"}""".toByteArray())

    @Test fun linkReplyParses() {
        val r = BleProtocol.parseReply("""ok link {"ssid":"StoryCharm-A1B2","pass":"abcd1234efgh5678","ip":"192.168.4.1","pin":"123456"}""".toByteArray()) as BleProtocol.Reply.Ok
        assertEquals("link", r.cmd)
        val l = LinkInfo.parse(r.payload)!!
        assertEquals("StoryCharm-A1B2", l.ssid); assertEquals("abcd1234efgh5678", l.pass); assertEquals("192.168.4.1", l.ip); assertEquals("123456", l.pin)
        assertNull(LinkInfo.parse("{}")); assertNull(LinkInfo.parse("nope")); assertNull(LinkInfo.parse("""{"ssid":"","pass":"x","pin":"1"}"""))
        assertEquals(BleProtocol.Reply.Err("update", "no-wifi"), BleProtocol.parseReply("err update no-wifi".toByteArray()))
        assertEquals(BleProtocol.Reply.Err("wifi", "join"), BleProtocol.parseReply("err wifi join".toByteArray()))
        assertEquals(BleProtocol.Reply.Ok("wifi"), BleProtocol.parseReply("ok wifi".toByteArray()))
    }

    @Test fun commandsEncode() {
        assertEquals("link on", String(BleProtocol.encode(BleProtocol.LINK_ON))); assertEquals("link off", BleProtocol.LINK_OFF)
        assertEquals("wifi forget", BleProtocol.WIFI_FORGET)
        val c = BleProtocol.wifiSet("Home Net", "pass word 1")
        assertEquals("wifi set Home Net\tpass word 1", String(BleProtocol.encode(c)))
        assertEquals(1, c.count { it == '\t' })
        for ((s, p) in listOf("a\tb" to "x", "a" to "x\ty", "" to "x", "a" to "", "a\nb" to "x")) try { BleProtocol.wifiSet(s, p); fail("$s/$p") } catch (e: IllegalArgumentException) {}
    }

    @Test fun statusCarriesWifi() {
        assertTrue(status("set")!!.homeWifiSet); assertFalse(status("none")!!.homeWifiSet)
        assertFalse(CharmStatus.parse("""{"fw":"x"}""".toByteArray())!!.homeWifiSet)
    }

    @Test fun pathChoice() {
        assertEquals(Path.Home, Path.choose(status("set"), true))
        assertEquals(Path.Direct, Path.choose(status("set"), false))
        assertEquals(Path.Direct, Path.choose(status("none"), true))
        assertEquals(Path.Direct, Path.choose(null, true))
    }

    @Test fun theCharmsOwnAddressPassesThePrivateCheck() {
        assertTrue(LocalAddress.isLocal(InetAddress.getByName("192.168.4.1")))
        assertEquals("192.168.4.1", LocalAddress.resolve("192.168.4.1").hostAddress)
    }

    /** Stands in for `network.socketFactory`: every charm connection must be made through the factory it is given. */
    private class Counting : SocketFactory() {
        val made = AtomicInteger()
        private val d = getDefault()
        private fun n(s: Socket) = s.also { made.incrementAndGet() }
        override fun createSocket(): Socket = n(d.createSocket())
        override fun createSocket(h: String, p: Int): Socket = n(d.createSocket(h, p))
        override fun createSocket(h: String, p: Int, a: InetAddress, lp: Int): Socket = n(d.createSocket(h, p, a, lp))
        override fun createSocket(a: InetAddress, p: Int): Socket = n(d.createSocket(a, p))
        override fun createSocket(a: InetAddress, p: Int, la: InetAddress, lp: Int): Socket = n(d.createSocket(a, p, la, lp))
    }

    @Test fun sendOverABoundNetwork() {
        MockCharm().use { mock ->
            val pack = Files.createTempDirectory("pack").toFile()
            File(pack, "story.json").writeText("{}"); File(pack, "c/c01").mkdirs(); File(pack, "c/c01/scene.spv").writeText("x".repeat(3000))
            val f = Counting()
            val s = CharmSender(CharmHttp("127.0.0.1", mock.pin, mock.port, f), pack, true)
            s.run(s.plan()) {}
            assertTrue("every request went through the bound factory", f.made.get() >= 5)
            assertEquals(Manifest.local(pack), Manifest.parse(File(mock.store, "manifest.txt").readText()))
            pack.deleteRecursively()
        }
    }

    @Test fun controllerOpensSendsAndClosesTheRoute() {
        MockCharm().use { mock ->
            val root = Files.createTempDirectory("store").toFile()
            val store = StoryStore(root); val e = store.add("---\ncharm: 1\ntitle: T\n---\n", "file")
            File(store.buildDir(e.id), "c/c01").apply { mkdirs() }; File(store.buildDir(e.id), "story.json").writeText("{}")
            File(store.buildDir(e.id), "c/c01/scene.spv").writeText("y".repeat(2000))
            PackMeta("T", true, 2, 2002, 0).write(store.packFile(e.id))
            val f = Counting(); val closed = AtomicInteger(); val opened = AtomicInteger()
            val c = SendController(CoroutineScope(Dispatchers.IO), store) { d ->
                assertEquals(Dest.Auto, d); opened.incrementAndGet()
                Route("127.0.0.1", mock.pin, f, mock.port) { closed.incrementAndGet() }
            }
            c.send(Dest.Auto, e.id)
            val end = System.currentTimeMillis() + 15_000
            while (c.state.value !is LinkState.Done && c.state.value !is LinkState.Failed && System.currentTimeMillis() < end) Thread.sleep(50)
            assertTrue(c.state.value.toString(), c.state.value is LinkState.Done)
            Thread.sleep(200)
            assertEquals(1, opened.get()); assertEquals("the link is closed after sending", 1, closed.get()); assertTrue(f.made.get() > 0)
            assertEquals("yyyy", File(mock.store, "c/c01/scene.spv").readText().take(4))
            // A wrong PIN fails, and the route is still closed.
            val bad = SendController(CoroutineScope(Dispatchers.IO), store) { Route("127.0.0.1", "000000", f, mock.port) { closed.incrementAndGet() } }
            bad.send(Dest.Auto, e.id)
            while (bad.state.value !is LinkState.Failed && System.currentTimeMillis() < end + 10_000) Thread.sleep(50)
            assertTrue(bad.state.value is LinkState.Failed); Thread.sleep(200); assertEquals(2, closed.get())
            root.deleteRecursively()
        }
    }
}
