package dev.storycharm.charmstudio.ble

import org.json.JSONObject
import java.util.UUID

/** Contract 3: the charm's BLE service, as constants and pure encode/decode. */
object BleProtocol {
    const val DEVICE_NAME = "StoryCharm"
    val SERVICE: UUID = UUID.fromString("deb240e4-5429-4c07-a4e2-4fbbbcaaac39")
    val STATUS: UUID = UUID.fromString("deb240e4-5429-4c07-0001-4fbbbcaaac39")
    val COMMAND: UUID = UUID.fromString("deb240e4-5429-4c07-0002-4fbbbcaaac39")
    val REPLY: UUID = UUID.fromString("deb240e4-5429-4c07-0003-4fbbbcaaac39")
    /** What is on the charm's screen right now, for the live mirror (contract 3, "Now playing"). */
    val NOW: UUID = UUID.fromString("deb240e4-5429-4c07-0004-4fbbbcaaac39")
    val CCCD: UUID = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
    const val MAX_COMMAND_BYTES = 180

    /** One UTF-8 line per command. Arguments may not contain a line break; the line must fit a write. */
    fun encode(command: String): ByteArray {
        val c = command.trim()
        require(c.isNotEmpty() && '\n' !in c && '\r' !in c) { "A command is one non-empty line." }
        val b = (if (command.startsWith("wifi set ")) command.trimEnd('\n', '\r') else c).toByteArray(Charsets.UTF_8)
        require(b.size <= MAX_COMMAND_BYTES) { "Command too long." }
        return b
    }

    fun fx(id: String) = "fx $id"
    fun place(id: String) = "place $id"
    fun chapter(id: String) = "chapter $id"
    fun unlock(event: String) = "unlock $event"
    fun sound(nameOrPath: String) = "sound $nameOrPath"
    fun updateOn(on: Boolean) = "update " + if (on) "on" else "off"
    fun time(utcSeconds: Long, offsetSeconds: Int) = "time $utcSeconds,$offsetSeconds"
    fun volume(percent: Int) = "volume ${percent.coerceIn(0, 100)}"
    const val LINK_ON = "link on"
    const val LINK_OFF = "link off"
    const val WIFI_FORGET = "wifi forget"
    const val WAKE = "wake"
    /** The grown-up's "Open the door" (contract 2j). The charm replies `ok door opened|already|none`. */
    const val DOOR_OPEN = "door open"
    /** Make a chapter today's story until `pin off`; `pin ?` asks (contract 3). Replies `ok pin <id>|off`. */
    fun pin(id: String) = "pin $id"
    const val PIN_OFF = "pin off"
    const val PIN_QUERY = "pin ?"
    /** The always-on face (contract 3b). Replies `ok aod on|off`. */
    fun aod(on: Boolean) = "aod " + if (on) "on" else "off"
    const val AOD_QUERY = "aod ?"

    /** `wifi set <ssid><TAB><password>` (contract 3a). Neither part may hold a tab or line break. */
    fun wifiSet(ssid: String, password: String): String {
        require(ssid.isNotEmpty() && password.isNotEmpty()) { "Both the network name and the password are needed." }
        for (x in listOf(ssid, password)) require(x.none { it == '\t' || it == '\n' || it == '\r' }) { "No tabs or line breaks, please." }
        return "wifi set $ssid\t$password"
    }
    const val PING = "ping"

    sealed interface Reply {
        val cmd: String
        data class Ok(override val cmd: String, val payload: String = "") : Reply
        data class Err(override val cmd: String, val reason: String) : Reply
    }

    /** `ok <cmd>` or `err <cmd> <reason>`; anything else is null. */
    fun parseReply(bytes: ByteArray): Reply? {
        val parts = String(bytes, Charsets.UTF_8).trim().split(' ', limit = 3)
        return when (parts.firstOrNull()) {
            "ok" -> parts.getOrNull(1)?.let { Reply.Ok(it, parts.getOrNull(2) ?: "") }
            "err" -> parts.getOrNull(1)?.let { Reply.Err(it, parts.getOrNull(2) ?: "") }
            else -> null
        }
    }
}

/** The charm's "now playing" line: the clip on screen, how far into it (ms), the page, the words. `at` is when the
 *  phone received it (elapsedRealtime), so the mirror can stay in step. */
data class NowPlaying(val clip: String, val t: Long, val loop: Boolean, val page: Int, val pages: Int, val words: String,
                      val door: Boolean, val sign: String?, val at: Long = 0) {
    companion object {
        fun parse(bytes: ByteArray, at: Long = 0): NowPlaying? = try {
            val o = JSONObject(String(bytes, Charsets.UTF_8))
            NowPlaying(o.optString("clip"), o.optLong("t"), o.optInt("loop", 1) == 1, o.optInt("pg"), o.optInt("of"),
                o.optString("words"), o.optInt("door") == 1, o.optString("sign").ifEmpty { null }, at)
        } catch (e: Exception) { null }
    }
}

private fun JSONObject.optIntOrNull(k: String): Int? = if (has(k) && !isNull(k)) optInt(k) else null

data class CharmStatus(
    val fw: String, val story: String, val chapter: String, val mode: String, val battery: Int, val usb: Boolean,
    val used: Long, val total: Long, val ip: String?, val pin: String?, val wifi: String = "none",
    /** Stats for the card (contract 3), each optional: battery mV, 0/1/2 not charging/charging/full, chip °C,
     *  chapters found, minutes awake. */
    val mv: Int? = null, val chg: Int? = null, val tc: Int? = null, val found: Int? = null, val up: Int? = null,
    /** Contract 3b: the always-on face (null: this firmware has none), and the charm's own low-battery flag. */
    val aod: Boolean? = null, val low: Boolean = false,
) {
    /** Below 20% and not on USB power; the charm's own flag wins when it sends one. */
    val isLow get() = low || (battery in 1..19 && !usb && chg != 1)
    val homeWifiSet get() = wifi == "set"
    val updateOpen get() = !ip.isNullOrEmpty() && !pin.isNullOrEmpty()

    companion object {
        /** Tolerant of missing keys: the firmware may add or omit fields. Null if it is not JSON at all. */
        fun parse(bytes: ByteArray): CharmStatus? = try {
            val o = JSONObject(String(bytes, Charsets.UTF_8))
            CharmStatus(
                o.optString("fw"), o.optString("story"), o.optString("ch"), o.optString("mode"),
                o.optInt("bat", -1), o.optInt("usb", 0) == 1,
                o.optLong("used").takeIf { it > 0 } ?: (o.optLong("uk") * 1024), o.optLong("total").takeIf { it > 0 } ?: (o.optLong("tk") * 1024),
                o.optString("ip").ifEmpty { null }, o.optString("pin").ifEmpty { null }, o.optString("wifi", "none"),
                o.optIntOrNull("mv"), o.optIntOrNull("chg"), o.optIntOrNull("tc"), o.optIntOrNull("found"), o.optIntOrNull("up"),
                o.optIntOrNull("aod")?.let { it != 0 }, o.optInt("low", 0) != 0)
        } catch (e: Exception) { null }
    }
}

/** The `ok link {...}` payload: the charm's own access point. */
data class LinkInfo(val ssid: String, val pass: String, val ip: String, val pin: String) {
    companion object {
        fun parse(json: String): LinkInfo? = try {
            val o = JSONObject(json)
            val l = LinkInfo(o.getString("ssid"), o.getString("pass"), o.optString("ip", "192.168.4.1"), o.getString("pin"))
            if (l.ssid.isEmpty() || l.pass.isEmpty() || l.pin.isEmpty()) null else l
        } catch (e: Exception) { null }
    }
}

/** Which way to send: home Wi-Fi when the charm has it and the phone is on Wi-Fi, else the charm's direct link. */
enum class Path {
    Home, Direct;

    companion object {
        fun choose(status: CharmStatus?, phoneOnWifi: Boolean): Path = if (status?.homeWifiSet == true && phoneOnWifi) Home else Direct
    }
}
