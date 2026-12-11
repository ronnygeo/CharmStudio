package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.ble.CharmStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class BleProtocolTest {
    @Test fun uuidsMatchTheContract() {
        assertEquals("deb240e4-5429-4c07-a4e2-4fbbbcaaac39", BleProtocol.SERVICE.toString())
        assertEquals("deb240e4-5429-4c07-0001-4fbbbcaaac39", BleProtocol.STATUS.toString())
        assertEquals("deb240e4-5429-4c07-0002-4fbbbcaaac39", BleProtocol.COMMAND.toString())
        assertEquals("deb240e4-5429-4c07-0003-4fbbbcaaac39", BleProtocol.REPLY.toString())
    }

    @Test fun commandsAreOneUtf8Line() {
        assertEquals("fx dragon", String(BleProtocol.encode(BleProtocol.fx("dragon"))))
        assertEquals("place castle", BleProtocol.place("castle"))
        assertEquals("chapter c05", BleProtocol.chapter("c05"))
        assertEquals("unlock letter-day", BleProtocol.unlock("letter-day"))
        assertEquals("sound bark", BleProtocol.sound("bark"))
        assertEquals("update on", BleProtocol.updateOn(true)); assertEquals("update off", BleProtocol.updateOn(false))
        assertEquals("time 1800000000,-18000", BleProtocol.time(1_800_000_000, -18000))
        assertEquals("volume 100", BleProtocol.volume(250)); assertEquals("volume 0", BleProtocol.volume(-5))
        assertEquals("wake", BleProtocol.WAKE); assertEquals("ping", BleProtocol.PING)
        for (bad in listOf("", "  ", "fx a\nfx b", "x".repeat(200))) try { BleProtocol.encode(bad); throw AssertionError(bad) } catch (e: IllegalArgumentException) {}
    }

    @Test fun repliesParse() {
        assertEquals(BleProtocol.Reply.Ok("fx"), BleProtocol.parseReply("ok fx".toByteArray()))
        assertEquals(BleProtocol.Reply.Err("place", "no such place"), BleProtocol.parseReply("err place no such place".toByteArray()))
        assertEquals(BleProtocol.Reply.Err("wake", ""), BleProtocol.parseReply("err wake".toByteArray()))
        assertNull(BleProtocol.parseReply("hello".toByteArray())); assertNull(BleProtocol.parseReply(ByteArray(0)))
    }

    @Test fun statusParsesWithAndWithoutUpdateMode() {
        val a = CharmStatus.parse("""{"fw":"2.0.1","story":"The Winter Hunt","ch":"c05","mode":"hunt","bat":82,"usb":1,"used":1000,"total":29000000}""".toByteArray())!!
        assertEquals("c05", a.chapter); assertEquals("hunt", a.mode); assertEquals(82, a.battery); assertTrue(a.usb); assertEquals(29_000_000L, a.total); assertFalse(a.updateOpen)
        val b = CharmStatus.parse("""{"fw":"x","story":"","ch":"","mode":"update","bat":5,"usb":0,"used":0,"total":0,"ip":"192.168.1.9","pin":"482913"}""".toByteArray())!!
        assertFalse(b.usb); assertTrue(b.updateOpen); assertEquals("192.168.1.9", b.ip); assertEquals("482913", b.pin)
        assertNull(CharmStatus.parse("not json".toByteArray()))
        assertEquals(-1, CharmStatus.parse("{}".toByteArray())!!.battery)
    }
}
