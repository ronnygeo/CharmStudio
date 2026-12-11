package dev.storycharm.charmstudio

import dev.storycharm.charmstudio.ble.BleProtocol
import dev.storycharm.charmstudio.core.StoryDay
import dev.storycharm.charmstudio.core.Validation
import dev.storycharm.charmstudio.story.MagicLog
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

/** Contract 2j: the morning door. the Magic words card reads `door` and `days`; "Open the door" is `door open`. */
class MagicWordsTest {
    @Test fun validationReadsTheMagicWordDays() {
        val v = Validation.parse(JSONObject("""{"ok":true,"door":true,"days":[
            {"id":"c08","title":"The Lost Mitten","date":"2026-12-05","word":"red mitten"},
            {"id":"c01","title":"No word","date":"2026-11-28"}]}"""))
        assertTrue(v.door)
        assertEquals(listOf(StoryDay("c08", "The Lost Mitten", "2026-12-05", "red mitten"), StoryDay("c01", "No word", "2026-11-28", "")), v.days)
        assertFalse(Validation.parse(JSONObject("""{"ok":true}""")).door)
    }

    @Test fun doorOpenIsOneCommandLine() {
        assertEquals("door open", BleProtocol.DOOR_OPEN)
        assertEquals(BleProtocol.Reply.Ok("door", "opened"), BleProtocol.parseReply("ok door opened".toByteArray()))
    }

    @Test fun todayIsTheLocalCalendarDay() {
        assertEquals("2026-11-29", MagicLog.today(LocalDate.of(2026, 11, 29)))
    }

    /** Contract 3: the stats for the card, each optional. */
    @Test fun statusReadsTheStats() {
        val s = dev.storycharm.charmstudio.ble.CharmStatus.parse("""{"bat":81,"usb":1,"mv":4158,"chg":1,"tc":34,"found":12,"up":42}""".toByteArray())!!
        assertEquals(listOf(4158, 1, 34, 12, 42), listOf(s.mv, s.chg, s.tc, s.found, s.up))
        val compact = dev.storycharm.charmstudio.ble.CharmStatus.parse("""{"bat":81,"uk":27000,"tk":28544}""".toByteArray())!!   // storage in KB
        assertEquals(listOf(27000L * 1024, 28544L * 1024), listOf(compact.used, compact.total))
        val old = dev.storycharm.charmstudio.ble.CharmStatus.parse("""{"bat":81}""".toByteArray())!!
        assertEquals(null, old.mv); assertEquals(null, old.chg)
    }

    /** Contract 3b: the always-on face and the low battery warning. */
    @Test fun alwaysOnAndLowBattery() {
        val P = dev.storycharm.charmstudio.ble.BleProtocol
        assertEquals(listOf("aod on", "aod off", "aod ?"), listOf(P.aod(true), P.aod(false), P.AOD_QUERY))
        fun st(json: String) = dev.storycharm.charmstudio.ble.CharmStatus.parse(json.toByteArray())!!
        val old = st("""{"bat":80,"usb":0}"""); assertEquals(null, old.aod); assertEquals(false, old.isLow)
        val on = st("""{"bat":18,"usb":0,"aod":1,"low":1}"""); assertEquals(true, on.aod); assertEquals(true, on.isLow)
        val charging = st("""{"bat":12,"usb":1,"aod":0}"""); assertEquals(false, charging.aod); assertEquals(false, charging.isLow)
        val rule = dev.storycharm.charmstudio.charm.LowBatteryRule()
        fun b(n: Int, usb: Int = 0) = st("""{"bat":$n,"usb":$usb}""")
        assertEquals(listOf(false, true, false, false, false, false, true),
            listOf(rule.shouldWarn(b(40)), rule.shouldWarn(b(19)), rule.shouldWarn(b(17)), rule.shouldWarn(b(22)), rule.shouldWarn(b(18)), rule.shouldWarn(b(18, 1)), rule.shouldWarn(b(15))))
    }
}
