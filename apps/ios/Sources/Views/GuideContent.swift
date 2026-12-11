import Foundation

/// The user guide's words (kept apart from its layout). "Try it" buttons send real commands when a charm is connected.
struct GuideSection: Identifiable {
    let id: String
    let title: String
    let icon: String
    let intro: String
    let steps: [String]
    var tries: [(title: String, command: CharmCommand)] = []
}

enum Guide {
    static let sections: [GuideSection] = [
        GuideSection(id: "meet", title: "Meet the charm", icon: "sparkles",
            intro: "A small round screen that tells a story, read aloud, with things to find and play.",
            steps: ["Wake it with a tap or either side button. The start screen comes first; tap to go on.",
                    "A story can count down to its first day, and open one chapter a day.",
                    "Each chapter has its own picture, words and hunt. Old chapters can be played again."],
            tries: [("Wake the charm", .wake)]),
        GuideSection(id: "buttons", title: "The two buttons", icon: "button.programmable",
            intro: "The big button does the main thing; the small one goes back.",
            steps: ["Big button, short press: the picture's main action.",
                    "Small button, short press: back (out of a place, the page before).",
                    "Either button held 3 s: sleep. One press wakes it.",
                    "Both buttons together for 3 s: Settings (day, volume, music, update). Hard for small hands on purpose.",
                    "Fully off: Settings, More, Off. Or hold the big button 10 s; hold it 2 s to start again."]),
        GuideSection(id: "door", title: "The magic door", icon: "door.left.hand.closed",
            intro: "A story may start each new day with a sleeping door that asks for a magic word.",
            steps: ["Find today's word on the story's Magic words card (Stories tab) and share it with your child.",
                    "They whisper near the charm. The keyhole sparkles grow, and the door swings open.",
                    "Any whisper opens it: the word is your ritual. After three quiet tries it opens anyway.",
                    "\"Open the door\" on the Magic words card opens it from your phone."],
            tries: [("Open today's door", .doorOpen)]),
        GuideSection(id: "hunt", title: "The hunt", icon: "magnifyingglass",
            intro: "A few pages, read aloud, and something hidden in the picture.",
            steps: ["Pages are read aloud and turn by themselves. Tap the words to hear a page again.",
                    "Some chapters start with a short act first: a little scene with its own thing to find.",
                    "The last page says the move: tap, rub, hold, shake, trace, tilt, tap a beat, blow or choose.",
                    "Secret spots sparkle when tapped, and shaking the charm makes magic too."]),
        GuideSection(id: "home", title: "The home world", icon: "house",
            intro: "Between story moments there's a little world to explore.",
            steps: ["Tap the places in the picture to walk into them: rooms, games, jobs and a cooking class.",
                    "Tap the sky for a surprise, when the story has one.",
                    "Tap the arrow at the top or press the small button to go back out."],
            tries: [("Visit the workshop", .place("workshop")), ("The sleigh", .fx("sleigh"))]),
        GuideSection(id: "battery", title: "Charging and battery", icon: "battery.75percent",
            intro: "How long it plays depends on the battery you fit.",
            steps: ["Plug in a USB-C cable. A gold bolt pulses at the top while it charges.",
                    "It charges to 4.2 V and slows down if the power chip gets warm. Use a battery with its own protection board.",
                    "Below 20% a red battery mark shows and the screen dims; at 3% it saves the day and switches off.",
                    "The Charm tab shows the battery, charging and a recent history."]),
        GuideSection(id: "sleep", title: "Sleep and the clock", icon: "moon.zzz",
            intro: "It looks after itself.",
            steps: ["Left alone for 1 minute the screen dims; after 2 minutes it sleeps. A button wakes it.",
                    "While it sleeps on battery the app can't reach it.",
                    "Always-on screen (Charm tab, Screen): a dim face stays on instead. It uses a little more battery.",
                    "Connecting the app sets the charm's clock, so the right day opens."],
            tries: [("Set the charm's clock", .now())]),
        GuideSection(id: "updates", title: "New stories and updates", icon: "arrow.down.circle",
            intro: "Stories and the charm's software can both come from this app.",
            steps: ["Stories tab: copy the story prompt into your AI tool, import the story it writes, check it, then Build.",
                    "Charm tab: Send puts the built story on the charm over Wi-Fi.",
                    "Software updates install only while the charm is on USB power."]),
        GuideSection(id: "trouble", title: "If something's not right", icon: "wrench.and.screwdriver",
            intro: "Quick fixes for the usual hiccups.",
            steps: ["The app can't find the charm: press a button to wake it, then Find my charm.",
                    "Wrong day showing: open the app near the charm, or set the Day in Settings.",
                    "No sound: Settings (hold both buttons 3 s), Volume.",
                    "It keeps going dark: it's sleeping to save the battery."],
            tries: [("Wake the charm", .wake), ("Open today's door", .doorOpen)]),
    ]
}
