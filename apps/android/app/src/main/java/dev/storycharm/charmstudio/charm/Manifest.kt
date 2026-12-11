package dev.storycharm.charmstudio.charm

import java.io.File
import java.security.MessageDigest

/** /manifest.txt: one `/<path> <sha1>` per line, kept on the charm as push.py keeps it. */
object Manifest {
    fun parse(text: String): Map<String, String> {
        val m = LinkedHashMap<String, String>()
        for (l in text.lines()) {
            val i = l.indexOf(' ')
            if (i > 0) m[l.substring(0, i)] = l.substring(i + 1).trim()
        }
        return m
    }

    fun render(m: Map<String, String>): String = m.entries.joinToString("") { "${it.key} ${it.value}\n" }

    fun sha1(f: File): String {
        val md = MessageDigest.getInstance("SHA-1")
        f.inputStream().use { s -> val b = ByteArray(65536); while (true) { val n = s.read(b); if (n < 0) break; md.update(b, 0, n) } }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    /** Every file under [root] (not dotfiles, not manifest.txt), keyed `/relative/path`, in sorted order, as push.py does. */
    fun local(root: File): Map<String, String> {
        val m = LinkedHashMap<String, String>()
        root.walkTopDown().filter { it.isFile && !it.name.startsWith(".") && it.name != "manifest.txt" }
            .sortedBy { it.relativeTo(root).invariantSeparatorsPath }
            .forEach { m["/" + it.relativeTo(root).invariantSeparatorsPath] = sha1(it) }
        return m
    }
}
