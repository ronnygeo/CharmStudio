package dev.storycharm.charmstudio.story

import android.content.SharedPreferences
import android.util.Log
import java.time.LocalDate

/** Which days the magic word was given, per story, on this phone only (contract 2j). Not backed up to the cloud. */
class MagicLog(private val prefs: SharedPreferences, storyId: String) {
    private val key = "given.$storyId"

    fun given(): Set<String> = prefs.getStringSet(key, emptySet())!!.toSet()
    fun isGiven(date: String) = date in given()
    fun toggle(date: String): Set<String> {
        val now = given().toMutableSet().apply { if (!remove(date)) add(date) }
        prefs.edit().putStringSet(key, now).apply()
        Log.d("CharmStudio", "MagicLog: [toggle] date=$date given=${date in now} total=${now.size}")
        return now
    }

    companion object {
        const val PREFS = "magic_words"
        /** Today as the charm counts it: the local calendar day, YYYY-MM-DD. */
        fun today(now: LocalDate = LocalDate.now()): String = now.toString()
    }
}
