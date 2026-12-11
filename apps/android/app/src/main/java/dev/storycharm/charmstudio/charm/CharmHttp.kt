package dev.storycharm.charmstudio.charm

import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.net.URLEncoder
import java.util.concurrent.atomic.AtomicBoolean

class CharmException(message: String, val code: Int = 0) : IOException(message)
class CancelledException : IOException("Cancelled")

data class CharmInfo(val built: String, val used: Long, val total: Long) { val free get() = total - used }

/** Only addresses on the home network are ever contacted: private, link-local or loopback. */
object LocalAddress {
    fun isLocal(a: InetAddress) = a.isSiteLocalAddress || a.isLinkLocalAddress || a.isLoopbackAddress ||
        (a.address.size == 16 && (a.address[0].toInt() and 0xFE) == 0xFC)   // IPv6 unique-local fc00::/7

    fun resolve(host: String): InetAddress {
        val a = try { InetAddress.getByName(host.trim()) } catch (e: Exception) { throw CharmException("Cannot find \"$host\" on this network.") }
        if (!isLocal(a)) throw CharmException("$host is not a home-network address; the charm is never contacted over the internet.")
        return a
    }
}

/**
 * The charm's update-mode HTTP API (StoryPin/net.cpp), spoken over a plain socket. A raw client, not
 * HttpURLConnection, so the platform's cleartext ban can stay on for everything else in the app.
 * One request per connection; [abort] closes the live socket, so cancel is immediate. Blocking: call off the main thread.
 */
class CharmHttp(val host: String, val pin: String, val port: Int = 80,
                private val sockets: javax.net.SocketFactory = javax.net.SocketFactory.getDefault()) {
    private val aborted = AtomicBoolean(false)
    @Volatile private var live: Socket? = null

    fun abort() { aborted.set(true); live?.close() }

    private fun q(path: String?): String =
        (if (path != null) "path=" + URLEncoder.encode(path, "UTF-8") + "&" else "") + "pin=" + URLEncoder.encode(pin, "UTF-8")

    data class Reply(val code: Int, val body: ByteArray) { val text get() = String(body, Charsets.UTF_8) }

    private fun request(method: String, route: String, query: String, ctype: String?, head: ByteArray, body: InputStream?,
                        bodyLen: Long, tail: ByteArray, readTimeoutMs: Int, onSent: (Long) -> Unit): Reply {
        if (aborted.get()) throw CancelledException()
        val addr = LocalAddress.resolve(host)
        val s = sockets.createSocket()
        live = s
        try {
            s.connect(InetSocketAddress(addr, port), 8000)
            s.soTimeout = readTimeoutMs
            s.tcpNoDelay = true
            val out = s.getOutputStream()
            val total = head.size + bodyLen + tail.size
            val hdr = buildString {
                append("$method $route?$query HTTP/1.1\r\nHost: $host\r\nUser-Agent: CharmStudio\r\nConnection: close\r\n")
                if (ctype != null) append("Content-Type: $ctype\r\n")
                append("Content-Length: $total\r\n\r\n")
            }
            out.write(hdr.toByteArray()); out.write(head)
            if (body != null) {
                val buf = ByteArray(16 * 1024); var sent = 0L
                while (true) {
                    if (aborted.get()) throw CancelledException()
                    val n = body.read(buf); if (n < 0) break
                    out.write(buf, 0, n); sent += n; onSent(sent)
                }
            }
            out.write(tail); out.flush()
            return readReply(s.getInputStream())
        } catch (e: IOException) {
            if (aborted.get()) throw CancelledException()
            throw if (e is CharmException) e else CharmException("Lost the charm: ${e.message ?: e.javaClass.simpleName}")
        } finally { live = null; s.close() }
    }

    private fun readReply(i: InputStream): Reply {
        fun line(): String? {
            val sb = StringBuilder()
            while (true) {
                val c = i.read(); if (c < 0) return if (sb.isEmpty()) null else sb.toString()
                if (c == '\n'.code) return sb.toString().trimEnd('\r'); sb.append(c.toChar())
            }
        }
        val status = line() ?: throw CharmException("The charm closed the connection.")
        val code = status.split(' ').getOrNull(1)?.toIntOrNull() ?: throw CharmException("Odd reply: $status")
        var len = -1
        while (true) {
            val h = line() ?: break; if (h.isEmpty()) break
            if (h.startsWith("Content-Length:", ignoreCase = true)) len = h.substringAfter(':').trim().toIntOrNull() ?: -1
        }
        val body = readBody(i, len)
        return Reply(code, body)
    }

    private fun readBody(i: InputStream, len: Int): ByteArray {
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(4096)
        while (len < 0 || out.size() < len) {
            val n = i.read(buf, 0, if (len < 0) buf.size else minOf(buf.size, len - out.size()))
            if (n < 0) break
            out.write(buf, 0, n)
        }
        return out.toByteArray()
    }

    private fun check(r: Reply, what: String): Reply {
        when (r.code) {
            in 200..299 -> return r
            403 -> throw CharmException("The charm refused: wrong PIN, or Update is not open on its screen.", 403)
            else -> throw CharmException("$what failed (${r.code} ${r.text.take(60)}).", r.code)
        }
    }

    private fun get(route: String) = check(request("GET", route, q(null), null, ByteArray(0), null, 0, ByteArray(0), 15_000) {}, route)

    fun info(): CharmInfo {
        val o = JSONObject(get("/info").text)
        return CharmInfo(o.optString("built"), o.optLong("used"), o.optLong("total"))
    }

    /** /manifest.txt as the charm keeps it: path -> sha1. */
    fun manifest(): Map<String, String> = Manifest.parse(get("/manifest").text)

    fun delete(path: String) { check(request("POST", "/delete", q(path), null, ByteArray(0), null, 0, ByteArray(0), 15_000) {}, "Delete $path") }

    fun clock(epochSec: Long, offsetSec: Int) {
        check(request("POST", "/clock", "t=$epochSec&off=$offsetSec&pin=" + URLEncoder.encode(pin, "UTF-8"), null,
            ByteArray(0), null, 0, ByteArray(0), 15_000) {}, "Clock")
    }

    fun upload(path: String, bytes: ByteArray, onSent: (Long) -> Unit = {}) =
        multipart("/file", q(path), ByteArrayInputStream(bytes), bytes.size.toLong(), path.substringAfterLast('/'), 60_000, onSent)

    fun upload(path: String, file: File, onSent: (Long) -> Unit = {}) =
        file.inputStream().use { multipart("/file", q(path), it, file.length(), file.name, 60_000, onSent) }

    /** The charm checks the image and restarts; the answer can take a while after the last byte. */
    fun firmware(file: File, onSent: (Long) -> Unit = {}) =
        file.inputStream().use { multipart("/firmware", q(null), it, file.length(), file.name, 120_000, onSent) }

    private fun multipart(route: String, query: String, body: InputStream, len: Long, name: String, readMs: Int, onSent: (Long) -> Unit) {
        val boundary = "----charmstudio" + java.lang.Long.toHexString(System.nanoTime())
        val head = ("--$boundary\r\nContent-Disposition: form-data; name=\"f\"; filename=\"${name.replace('"', '_')}\"\r\n" +
            "Content-Type: application/octet-stream\r\n\r\n").toByteArray()
        val tail = "\r\n--$boundary--\r\n".toByteArray()
        val r = request("POST", route, query, "multipart/form-data; boundary=$boundary", head, body, len, tail, readMs, onSent)
        check(r, if (route == "/firmware") "Firmware update" else "Upload $name")
    }
}
