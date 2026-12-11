package dev.storycharm.charmstudio.charm

import org.json.JSONObject

/** What the live buttons offer, read from a build's `/story.json` (contract 2). */
data class StoryIndex(val title: String, val fx: List<String>, val places: List<String>,
                      val chapters: List<Pair<String, String>>, val events: List<String>,
                      /** (label, wav path) for places and surprises that carry a sound (contract 2a). */
                      val sounds: List<Pair<String, String>> = emptyList()) {
    companion object {
        val EMPTY = StoryIndex("", emptyList(), emptyList(), emptyList(), emptyList())

        private fun soundsOf(o: JSONObject): List<Pair<String, String>> {
            val out = ArrayList<Pair<String, String>>()
            o.optJSONArray("places")?.let { a -> for (i in 0 until a.length()) a.getJSONObject(i).let { p ->
                p.optString("sound").takeIf { it.startsWith("/") }?.let { out.add(p.optString("id") to it) } } }
            o.optJSONObject("fx")?.let { f -> f.keys().forEach { k -> f.optJSONObject(k)?.optString("sound")?.takeIf { it.startsWith("/") }?.let { out.add(k to it) } } }
            return out
        }

        fun parse(json: String): StoryIndex = try {
            val o = JSONObject(json)
            val ch = o.optJSONArray("chapters")
            val chapters = (0 until (ch?.length() ?: 0)).map { ch!!.getJSONObject(it) }
            StoryIndex(
                o.optString("title"),
                o.optJSONObject("fx")?.keys()?.asSequence()?.toList() ?: emptyList(),
                o.optJSONArray("places")?.let { a -> (0 until a.length()).map { a.getJSONObject(it).optString("id") } }
                    ?.filter { it.isNotEmpty() } ?: emptyList(),
                chapters.map { it.optString("id") to it.optString("title") },
                chapters.mapNotNull { it.optJSONObject("when")?.optString("event")?.takeIf { e -> e.isNotEmpty() } }.distinct(),
                soundsOf(o))
        } catch (e: Exception) { EMPTY }
    }
}
