package dev.storycharm.charmstudio.core

import org.json.JSONArray
import org.json.JSONObject

/** A file the build produced, as listed in the core's `done` pack (contract 4). */
data class PackFile(val path: String, val sha1: String, val size: Long)

data class Pack(val name: String, val full: Boolean, val files: List<PackFile>) {
    val bytes: Long get() = files.sumOf { it.size }

    companion object {
        fun parse(o: JSONObject): Pack {
            val arr = o.optJSONArray("files") ?: JSONArray()
            val files = (0 until arr.length()).map {
                val f = arr.getJSONObject(it)
                PackFile(f.getString("path"), f.optString("sha1"), f.optLong("size"))
            }
            return Pack(o.optString("name"), o.optBoolean("full", true), files)
        }
    }
}

data class Issue(val line: Int, val msg: String)

data class Plan(val chapters: Int, val places: Int, val fx: Int, val lines: Int, val frames: Long, val bytes: Long)

/** One dated chapter and its magic word ("" if none), for the Magic Words card (contract 2j). */
data class StoryDay(val id: String, val title: String, val date: String, val word: String)

data class Validation(val ok: Boolean, val errors: List<Issue>, val warnings: List<Issue>, val plan: Plan?,
                      val door: Boolean = false, val days: List<StoryDay> = emptyList()) {
    companion object {
        private fun issues(a: JSONArray?): List<Issue> = (0 until (a?.length() ?: 0)).map {
            when (val v = a!!.get(it)) {
                is JSONObject -> Issue(v.optInt("line", 0), v.optString("msg", v.optString("message")))
                else -> Issue(0, v.toString())
            }
        }

        fun parse(o: JSONObject): Validation {
            val p = o.optJSONObject("plan")
            val plan = p?.let {
                Plan(it.optInt("chapters"), it.optInt("places"), it.optInt("fx"), it.optInt("lines"),
                    it.optLong("frames"), it.optLong("bytes"))
            }
            val errors = issues(o.optJSONArray("errors"))
            val d = o.optJSONArray("days")
            val days = (0 until (d?.length() ?: 0)).mapNotNull { i ->
                val x = d!!.optJSONObject(i) ?: return@mapNotNull null
                val date = x.optString("date").ifEmpty { return@mapNotNull null }
                StoryDay(x.optString("id", date), x.optString("title"), date, x.optString("word"))
            }
            return Validation(o.optBoolean("ok", errors.isEmpty()), errors, issues(o.optJSONArray("warnings")), plan,
                o.optBoolean("door", false), days)
        }
    }
}

/** Core -> app messages (contract 4), plus `validated`, which the shell's own wrapper adds for `validate`. */
sealed interface CoreMessage {
    data class Progress(val phase: String, val done: Int, val total: Int) : CoreMessage
    data class Voice(val id: String, val text: String, val voice: String, val speed: Float = 1.0f) : CoreMessage
    data class File(val path: String, val b64: String) : CoreMessage
    data class Done(val pack: Pack) : CoreMessage
    data class Error(val message: String) : CoreMessage
    data class Validated(val reqId: Int, val result: Validation?, val error: String?) : CoreMessage
    data class Unknown(val raw: String) : CoreMessage

    companion object {
        fun parse(s: String): CoreMessage = try {
            val o = JSONObject(s)
            when (o.getString("type")) {
                "progress" -> Progress(o.optString("phase"), o.optInt("done"), o.optInt("total"))
                "voice" -> Voice(o.getString("id"), o.getString("text"), o.optString("voice", "bm_george"),
                    o.optDouble("speed", 1.0).toFloat())   // a cast voice may set its own speed
                "file" -> File(o.getString("path"), o.getString("b64"))
                "done" -> Done(Pack.parse(o.getJSONObject("pack")))
                "error" -> Error(o.optString("message", "The build failed."))
                "validated" -> Validated(o.optInt("id"), o.optJSONObject("result")?.let(Validation::parse),
                    o.optString("error").ifEmpty { null })
                else -> Unknown(s)
            }
        } catch (e: Exception) {
            Unknown(s.take(200))
        }
    }
}
