package dev.storycharm.charmstudio.build

import dev.storycharm.charmstudio.core.Pack
import org.json.JSONObject
import java.io.File

/** What a finished build leaves beside its files: whether it was a full pack (deletions allowed on send) and its size. */
data class PackMeta(val name: String, val full: Boolean, val files: Int, val bytes: Long, val builtAt: Long) {
    fun write(f: File) { f.parentFile?.mkdirs(); f.writeText(JSONObject().put("name", name).put("full", full).put("files", files)
        .put("bytes", bytes).put("builtAt", builtAt).toString()) }

    companion object {
        fun of(p: Pack, now: Long = System.currentTimeMillis()) = PackMeta(p.name, p.full, p.files.size, p.bytes, now)
        fun read(f: File): PackMeta? = try {
            val o = JSONObject(f.readText()); PackMeta(o.optString("name"), o.optBoolean("full", true), o.optInt("files"), o.optLong("bytes"), o.optLong("builtAt"))
        } catch (e: Exception) { null }
    }
}
