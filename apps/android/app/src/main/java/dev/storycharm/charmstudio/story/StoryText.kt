package dev.storycharm.charmstudio.story

import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL

/** What a story file says about itself, read without the core (the list needs a title before any build). */
data class StoryHead(val title: String?, val charm: String?, val narrator: String?)

class ImportException(message: String) : Exception(message)

data class Imported(val text: String, val source: String)

object StoryText {
    private val BOM = 0xFEFF.toChar().toString()
    const val MAX_BYTES = 16 * 1024 * 1024   // a photo story carries its pictures inside the file

    fun head(text: String): StoryHead {
        val lines = text.removePrefix(BOM).lines()
        if (lines.firstOrNull()?.trim() != "---") return StoryHead(null, null, null)
        val kv = HashMap<String, String>()
        for (l in lines.drop(1)) {
            if (l.trim() == "---") break
            val i = l.indexOf(':')
            if (i > 0) kv[l.substring(0, i).trim()] = l.substring(i + 1).substringBefore(" #").trim().trim('"', '\'')
        }
        return StoryHead(kv["title"], kv["charm"], kv["narrator"])
    }

    /** A Charm Story begins with front matter; anything else (a web page, a stray sentence) is refused early. */
    fun looksLikeStory(text: String) = text.removePrefix(BOM).trimStart().startsWith("---")

    /** An assistant's reply shared from its app often wraps the file in a ```markdown block with words around it:
     *  keep only the file. Text without such a block comes back as it was. */
    fun fromReply(text: String): String {
        val t = text.trim()
        val open = Regex("```(markdown|md)[^\\n]*\\n").find(t) ?: return text
        val rest = t.substring(open.range.last + 1)
        val close = rest.lastIndexOf("\n```")
        return if (close < 0) rest else rest.substring(0, close)
    }

    fun requireStory(text: String, source: String): Imported {
        val raw = text.removePrefix(BOM).replace("\r\n", "\n")
        val t = if (looksLikeStory(raw)) raw else fromReply(raw)
        if (t.isBlank()) throw ImportException("That was empty.")
        if (!looksLikeStory(t)) {
            val web = t.trimStart().startsWith("<")
            throw ImportException(
                if (web) "That link gave a web page, not the story file. Open the story's raw text or share the .md file."
                else "That does not start with the story's --- front matter. Is it a Charm Story file?")
        }
        return Imported(t, source)
    }

    fun readLimited(s: InputStream): String {
        val out = java.io.ByteArrayOutputStream()
        val buf = ByteArray(8192)
        while (true) {
            val n = s.read(buf)
            if (n < 0) break
            out.write(buf, 0, n)
            if (out.size() > MAX_BYTES) throw ImportException("That file is too big to be a story (over 16 MB).")
        }
        return out.toString(Charsets.UTF_8.name())
    }

    /** Host a parent can recognise, shown before anything from a link is used. */
    fun hostOf(url: String): String? = try { URI(url.trim()).host } catch (e: Exception) { null }

    /** Text pasted or shared that is only a link. */
    fun asUrl(text: String): String? {
        val t = text.trim()
        return if (!t.contains(' ') && !t.contains('\n') && (t.startsWith("https://") || t.startsWith("http://"))) t else null
    }

    /** Fetch a story from a link: HTTPS only, redirects checked, size-capped. Blocking. */
    fun fetch(url: String): Imported {
        var u = url.trim()
        repeat(5) {
            val parsed = URL(u)
            if (parsed.protocol != "https") throw ImportException("Only https links work (the phone does not send plain-text traffic).")
            val c = parsed.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 10_000; c.readTimeout = 20_000
            c.setRequestProperty("Accept", "text/markdown, text/plain;q=0.9, */*;q=0.1")
            c.setRequestProperty("User-Agent", "CharmStudio")
            try {
                when (c.responseCode) {
                    in 300..399 -> u = URL(parsed, c.getHeaderField("Location") ?: throw ImportException("Bad redirect.")).toString()
                    in 200..299 -> return requireStory(c.inputStream.use(::readLimited), parsed.host)
                    else -> throw ImportException("The link answered ${c.responseCode}.")
                }
            } finally { c.disconnect() }
        }
        throw ImportException("Too many redirects.")
    }
}
