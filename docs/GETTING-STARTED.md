# Getting started: from the box to the first story

Every step to turn a new Waveshare board into a working Story Charm, in the order we did it with a real board, an
iPhone and an Android phone on 14 December 2026. Allow about half an hour. No coding.

**You need**

- the [Waveshare ESP32-S3-Touch-AMOLED-1.75C](HARDWARE.md) (the 1.75**C**: sibling boards have different pins)
- a USB-C **data** cable (some cables only charge) and a computer, once
- an iPhone (iOS 17+) or an Android phone (8.0+; from 10 on it joins the charm's Wi-Fi by itself)
- no battery for now. Read [BATTERY.md](../firmware/BATTERY.md) before you ever plug one in

Get the files from [Releases](https://github.com/ronnygeo/CharmStudio/releases/latest).

## 1. Look at the board

Plug it into the computer. A new one should show Waveshare's own demo. The charm's firmware replaces it.

It has two side keys: the **big** one (PWR) and the **small** one (BOOT).

## 2. Put the firmware on it (USB, once)

Download `CharmStudio-firmware-<version>.zip` and unzip it. This erases whatever is on the board.

**From a terminal** (the way we tested), in the unzipped folder:

```bash
pip install esptool
```

```bash
esptool --chip esp32s3 write-flash 0x0 charm-firmware.bin 0x410000 sample-story.bin
```

It takes about three minutes and ends with `Hash of data verified`.

**Or in a browser**, with nothing to install: the `FLASHING.md` in the zip has the steps for Chrome and Edge.

**Or from this repository**, if you want to change the code: `./setup.sh`, then `firmware/install.sh`.

No port found? Try another cable. Then hold the small key, tap the big key (or replug), let go, and try again.

## 3. Wake it

Unplug the cable and plug it back in. You should see **Story Charm** on the screen and hear it.

Screen still dark? Hold the big key for 2 seconds. If it was held for 10 seconds, it is switched off.

It does not know the date yet. The phone sets it in step 5.

## 4. Install Charm Studio on the phone

**Android:** download `CharmStudio-<version>.apk` on the phone and open it. Android asks once to allow installs from
your browser or file app.

**iPhone:** Apple allows no plain download. Either sideload `CharmStudio-<version>.ipa` with AltStore, SideStore or
Sideloadly and your own Apple ID, or build it on a Mac with `apps/ios/Scripts/install-iphone.sh`.
Details: [the phone apps](../README.md#-the-phone-apps).

## 5. Pair the phone with the charm

1. Leave the charm plugged in, next to the phone. Tap its screen if it is dark.
2. In Charm Studio, open **Charm** and tap **Find my charm**. Allow Bluetooth if the phone asks.
3. Tap the charm in the list.
4. The charm shows a **6-digit code**. Type it on the phone.
5. The app says **Connected**. It has also set the charm's clock, so today's chapter opens.

Pair inside the app, not in the phone's Bluetooth settings. Use one phone at a time: close the app on the others.

## 6. Send a story

The sample tour is already on the charm. To send another one:

1. In **Stories**, bring in a story: **From Files**, **From a link** or **Paste text**. To write your own, tap
   **Copy story prompt**, paste it into any AI tool with your idea, and bring the reply back. The three samples are in
   [`apps/core/stories/`](../apps/core/stories/). **Read a story before a child hears it.**
2. Open it and check what it says under **Check**.
3. For narration, tap **Get the voice**. It downloads once (100 to 320 MB). Or turn narration off: pictures and words only.
4. Tap **Build the story**. The first one takes a few minutes, and you can lock the phone meanwhile.
5. Tap **Send to the charm**. That opens the **Charm** page: tap **Send to the charm** there too.
6. The phone asks to join a network called **StoryCharm-XXXX**. Tap **Connect** (Android) or **Join** (iPhone). If
   Android says "No devices found", tap **Try again**: it often needs a second look.
7. Keep the phone awake and near until it says **Sent**. The charm then opens the new story.

Only what changed is sent, so the next story is quicker. The charm itself never needs the internet.

## 7. Update the charm's software later (no computer)

1. Download the new `CharmStudio-firmware-<version>.zip` on the phone and unzip it.
2. Plug the charm into USB power and connect in the app.
3. On the **Charm** page, find **Charm software** (Android) or **Firmware** (iPhone), choose **`charm-update.bin`**,
   and tap **Send firmware**. Not `charm-firmware.bin`: that is the whole chip, for step 2, and it is refused.
4. Join the charm's network when asked. It takes under a minute, then the charm restarts by itself.

The story stays. If anything goes wrong, the charm keeps its old software: just send it again.

## If it gets stuck

| You see | Try |
|---|---|
| The app cannot find the charm | Tap the charm's screen to wake it, then **Find my charm** again. Close the app on other phones |
| No code on the charm, or pairing fails | Forget **StoryCharm** in the phone's Bluetooth settings, then pair again from the app |
| Android stays on "Pairing" | You have a build from before 14 December 2026: install the current one |
| "The phone did not join StoryCharm-XXXX" | Keep both awake and close together, and send again |
| The update says "unplugged" | Use a USB charger or computer port and a good cable, then send again |
| It went dark | It sleeps after 2 minutes. Tap the screen or press a key |
| Wrong day | Open the app near the charm: connecting sets the clock |

Keys, settings and Wi-Fi in detail: [firmware/README.md](../firmware/README.md).
Something else? [Open an issue](https://github.com/ronnygeo/CharmStudio/issues).
