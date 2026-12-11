package dev.storycharm.charmstudio.charm

import dev.storycharm.charmstudio.ble.BleProtocol

/**
 * A live action from outside the app: a launcher shortcut, a Routine, Tasker or another app.
 * Written as `charmstudio://<what>/<id>`, e.g. `charmstudio://fx/dragon`, `charmstudio://unlock/hatch-night`.
 * Live commands only: nothing here opens Wi-Fi or touches the charm's network, firmware or clock.
 */
sealed interface CharmLink {
    data object Status : CharmLink
    data object Bark : CharmLink
    data class Surprise(val id: String) : CharmLink
    data class Place(val id: String) : CharmLink
    data class Chapter(val id: String) : CharmLink
    data class Unlock(val event: String) : CharmLink
    data object DoorOpen : CharmLink
    data class Pin(val id: String) : CharmLink
    data object PinOff : CharmLink

    /** The command line for the charm (contract 3), or null for a read. */
    val command: String?
        get() = when (this) {
            Status -> null
            Bark -> BleProtocol.sound("bark")
            is Surprise -> BleProtocol.fx(id)
            is Place -> BleProtocol.place(id)
            is Chapter -> BleProtocol.chapter(id)
            is Unlock -> BleProtocol.unlock(event)
            DoorOpen -> BleProtocol.DOOR_OPEN
            is Pin -> BleProtocol.pin(id)
            PinOff -> BleProtocol.PIN_OFF
        }

    /** Changes the story's progress on the charm, so the parent confirms it first. */
    val asksFirst: Boolean get() = this is Unlock || this == DoorOpen || this is Pin

    companion object {
        const val SCHEME = "charmstudio"
        private val ID = Regex("[A-Za-z0-9_.-]{1,40}")

        fun uri(l: CharmLink): String = "$SCHEME://" + when (l) {
            Status -> "status"; Bark -> "bark"; DoorOpen -> "door/open"; PinOff -> "pin/off"
            is Surprise -> "fx/${l.id}"; is Place -> "place/${l.id}"; is Chapter -> "chapter/${l.id}"
            is Unlock -> "unlock/${l.event}"; is Pin -> "pin/${l.id}"
        }

        /** Null for anything that is not one of ours, or an id that could not be a story id. */
        fun parse(uri: String?): CharmLink? {
            val u = uri?.trim() ?: return null
            if (!u.startsWith("$SCHEME://")) return null
            val parts = u.removePrefix("$SCHEME://").substringBefore('?').substringBefore('#').trim('/').split('/')
            val what = parts.getOrNull(0)?.lowercase() ?: return null
            val id = parts.getOrNull(1)
            if (parts.size > 2 || (id != null && !ID.matches(id))) return null
            return when (what) {
                "status" -> Status.takeIf { id == null }
                "bark" -> Bark.takeIf { id == null }
                "fx" -> id?.let(::Surprise)
                "place" -> id?.let(::Place)
                "chapter" -> id?.let(::Chapter)
                "unlock" -> id?.let(::Unlock)
                "door" -> DoorOpen.takeIf { id == "open" }
                "pin" -> if (id == "off") PinOff else id?.let(::Pin)
                else -> null
            }
        }
    }
}
