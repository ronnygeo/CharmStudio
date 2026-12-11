package dev.storycharm.charmstudio.ui

import androidx.compose.ui.graphics.vector.ImageVector
import dev.storycharm.charmstudio.ble.BleProtocol

/** One section of the guide; `tries` are real commands sent when a charm is connected. */
data class GuideSection(val id: String, val title: String, val icon: ImageVector, val intro: String, val steps: List<String>, val tries: List<Pair<String, () -> String>> = emptyList())

private fun nowCommand(): String { val n = System.currentTimeMillis(); return BleProtocol.time(n / 1000, java.util.TimeZone.getDefault().getOffset(n) / 1000) }

val GUIDE = listOf(
    GuideSection("meet", "Meet the charm", Ico.Sparkles, "A small round screen that tells a story, read aloud, with things to find and play.",
        listOf("Wake it with a tap or either side button. The start screen comes first; tap to go on.",
            "A story can count down to its first day, and open one chapter a day.",
            "Each chapter has its own picture, words and hunt. Old chapters can be played again."),
        listOf("Wake the charm" to { BleProtocol.WAKE })),
    GuideSection("buttons", "The two buttons", Ico.Buttons, "The big button does the main thing; the small one goes back.",
        listOf("Big button, short press: the picture's main action.", "Small button, short press: back (out of a place, the page before).",
            "Either button held 3 s: sleep. One press wakes it.", "Both buttons together for 3 s: Settings (day, volume, music, update). Hard for small hands on purpose.",
            "Fully off: Settings, More, Off. Or hold the big button 10 s; hold it 2 s to start again.")),
    GuideSection("door", "The magic door", Ico.Door, "A story may start each new day with a sleeping door that asks for a magic word.",
        listOf("Find today's word on the story's Magic words card (Stories tab) and share it with your child.",
            "They whisper near the charm. The keyhole sparkles grow, and the door swings open.",
            "Any whisper opens it: the word is your ritual. After three quiet tries it opens anyway.",
            "\"Open the door\" on the Magic words card opens it from your phone."),
        listOf("Open today's door" to { BleProtocol.DOOR_OPEN })),
    GuideSection("hunt", "The hunt", Ico.Search, "A few pages, read aloud, and something hidden in the picture.",
        listOf("Pages are read aloud and turn by themselves. Tap the words to hear a page again.",
            "Some chapters start with a short act first: a little scene with its own thing to find.",
            "The last page says the move: tap, rub, hold, shake, trace, tilt, tap a beat, blow or choose.",
            "Secret spots sparkle when tapped, and shaking the charm makes magic too.")),
    GuideSection("home", "The home world", Ico.House, "Between story moments there's a little world to explore.",
        listOf("Tap the places in the picture to walk into them: rooms, games, jobs and a cooking class.",
            "Tap the sky for a surprise, when the story has one.", "Tap the arrow at the top or press the small button to go back out."),
        listOf("Visit the workshop" to { BleProtocol.place("workshop") }, "The sleigh" to { BleProtocol.fx("sleigh") })),
    GuideSection("battery", "Charging and battery", Ico.Battery, "How long it plays depends on the battery you fit.",
        listOf("Plug in a USB-C cable. A gold bolt pulses at the top while it charges.",
            "It charges to 4.2 V and slows down if the power chip gets warm. Use a battery with its own protection board.",
            "Below 20% a red battery mark shows and the screen dims; at 3% it saves the day and switches off.",
            "The Charm tab shows the battery, charging and a recent history.")),
    GuideSection("sleep", "Sleep and the clock", Ico.Moon, "It looks after itself.",
        listOf("Left alone for 1 minute the screen dims; after 2 minutes it sleeps. A button wakes it.",
            "While it sleeps on battery the app can't reach it.",
            "Always-on screen (Charm tab, Screen): a dim face stays on instead. It uses a little more battery.",
            "Connecting the app sets the charm's clock, so the right day opens."),
        listOf("Set the charm's clock" to ::nowCommand)),
    GuideSection("updates", "New stories and updates", Ico.Download, "Stories and the charm's software can both come from this app.",
        listOf("Stories tab: copy the story prompt into your AI tool, import the story it writes, check it, then Build.",
            "Charm tab: Send puts the built story on the charm over Wi-Fi.",
            "Software updates install only while the charm is on USB power.")),
    GuideSection("trouble", "If something's not right", Ico.Wrench, "Quick fixes for the usual hiccups.",
        listOf("The app can't find the charm: press a button to wake it, then Find my charm.",
            "Wrong day showing: open the app near the charm, or set the Day in Settings.",
            "No sound: Settings (hold both buttons 3 s), Volume.", "It keeps going dark: it's sleeping to save the battery."),
        listOf("Wake the charm" to { BleProtocol.WAKE }, "Open today's door" to { BleProtocol.DOOR_OPEN })),
)
