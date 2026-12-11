package dev.storycharm.charmstudio.story

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

data class StoryEntry(val id: String, val title: String, val source: String, val added: Long)

/** Stories and their build folders, in the app's private storage. Nothing leaves the phone from here. */
class StoryStore(private val root: File) {
    constructor(c: Context) : this(c.filesDir)

    private val dir = File(root, "stories").apply { mkdirs() }
    private val index = File(dir, "index.json")

    fun list(): List<StoryEntry> = try {
        val a = JSONArray(index.takeIf { it.exists() }?.readText() ?: "[]")
        (0 until a.length()).map { a.getJSONObject(it).let { o ->
            StoryEntry(o.getString("id"), o.getString("title"), o.optString("source"), o.optLong("added")) } }
            .sortedByDescending { it.added }
    } catch (e: Exception) { emptyList() }

    private fun save(l: List<StoryEntry>) {
        val a = JSONArray()
        l.forEach { a.put(JSONObject().put("id", it.id).put("title", it.title).put("source", it.source).put("added", it.added)) }
        index.writeText(a.toString())
    }

    fun add(text: String, source: String, now: Long = System.currentTimeMillis()): StoryEntry {
        val title = StoryText.head(text).title?.takeIf { it.isNotBlank() } ?: "Untitled story"
        val e = StoryEntry(UUID.randomUUID().toString().take(8), title, source, now)
        File(dir, "${e.id}.md").writeText(text)
        save(list() + e)
        return e
    }

    fun text(id: String): String? = File(dir, "$id.md").takeIf { it.exists() }?.readText()

    fun remove(id: String) {
        File(dir, "$id.md").delete()
        buildDir(id).deleteRecursively()
        packFile(id).delete()
        save(list().filter { it.id != id })
    }

    fun buildDir(id: String) = File(root, "builds/$id")
    fun stagingDir(id: String) = File(root, "builds/$id.new")
    fun packFile(id: String) = File(root, "builds/$id.pack.json")
}
