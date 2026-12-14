<p align="center">
  <img src="icon/charm-studio-logo.svg" alt="Story Charm logo: a baby dragon asleep in a gold charm" width="160">
</p>

<h1 align="center">Story Charm</h1>

<p align="center">
  <b>A tiny round storyteller you hold in your hand.</b><br>
  One chapter a day. Tap, rub, shake or blow to make the story move.
</p>

<p align="center">
  <a href="https://github.com/ronnygeo/CharmStudio/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/ronnygeo/CharmStudio?color=f0c86e&labelColor=1a1530"></a>
  <a href="https://github.com/ronnygeo/CharmStudio/actions/workflows/android-release.yml"><img alt="Android build" src="https://img.shields.io/github/actions/workflow/status/ronnygeo/CharmStudio/android-release.yml?label=android%20build&labelColor=1a1530"></a>
  <a href="LICENSE"><img alt="Code licence: Apache-2.0" src="https://img.shields.io/badge/code-Apache--2.0-4fd1b8?labelColor=1a1530"></a>
  <a href="LICENSE-CONTENT.md"><img alt="Content licence: CC BY 4.0" src="https://img.shields.io/badge/stories-CC%20BY%204.0-a89fc9?labelColor=1a1530"></a>
  <img alt="Board: ESP32-S3" src="https://img.shields.io/badge/board-ESP32--S3-f0c86e?labelColor=1a1530">
</p>

<p align="center">
  <a href="https://ronnygeo.github.io/CharmStudio/demo/"><b>▶ Play the demo in your browser</b></a> ·
  <a href="https://github.com/ronnygeo/CharmStudio/releases/latest">Downloads</a> ·
  <a href="docs/GETTING-STARTED.md">Getting started</a> ·
  <a href="#-build-your-own-charm">Build one</a> ·
  <a href="docs/CHARM-STANDARD.md">Write a story</a>
</p>

---

Story Charm is a small round touchscreen that tells a child a story, one chapter a day. To move it on, the child
has to **do** something:

| 👆 tap | 🔥 rub | ✋ hold | 🫨 shake | ✨ join the stars | 🎢 tilt | 🥁 tap a beat | 🌬️ blow | 🔀 choose |
|---|---|---|---|---|---|---|---|---|

Between chapters there is a little North Pole, where an elf called Nutmeg keeps games and a cooking class. 🎄🍪

You write the story in plain Markdown, usually with any AI tool you like. A phone app (or a computer) turns it into
pictures and narration and sends it to the charm. **The charm needs no internet and no account.**

```
💡 your idea ─► 🤖 any AI tool + the story prompt ─► 📝 story.md ─► 📱 Charm Studio ─► 🔮 the charm
```

## 🚀 Try it in 30 seconds

No hardware, nothing to install: **[play the demo in your browser](https://ronnygeo.github.io/CharmStudio/demo/)**.
It plays the three sample stories with a finger or a mouse: every move, the home world and a small baking class.

Prefer it offline? Download `CharmStudio-demo-<version>.zip` from
[Releases](https://github.com/ronnygeo/CharmStudio/releases/latest), unzip it and open `Open the demo.html` (or open
`demo/index.html` in a copy of this repository).

To check a story of your own, open `apps/core/dist/preview.html` in a browser, load your `.md` file and press Check.
It shows what is wrong in a story and plays its chapters and places. Games and sensors need the real thing.

## 🧠 Why it might help with learning

- **The grown-up picks the teaching method.** The story file prescribes none. Ask for a Socratic story, a
  counting routine, a nature walk, a second language's greetings in plain letters, or a kitchen sequence.
- **Ideas get a physical action.** Rub to make warmth, tilt to feel which way is down, tap a rhythm to hear a
  pattern, blow like the wind.
- **One small idea per chapter, and no way to lose.** Help arrives instead of a "try again".
- **Practice that looks like play.** Memory pairs, echo patterns, catching, a cooking class with steps in order.
- **A grown-up stays in the loop.** You read the story file before it goes anywhere near a child.

What this is **not**: a tested curriculum. Nobody has measured learning outcomes, and AI tools make factual
mistakes, so check what a story teaches.

## 🗺️ What's in the box

| Folder | What |
|---|---|
| `firmware/` | the charm's firmware (Arduino) for the [Waveshare ESP32-S3-Touch-AMOLED-1.75C](docs/HARDWARE.md) |
| `demo/` | a playable web page: the three sample stories, no hardware needed |
| `apps/core/` | the story compiler (JavaScript), a browser preview, tests and three sample stories |
| `apps/ios/`, `apps/android/` | Charm Studio, the grown-up's app |
| `docs/` | [getting started](docs/GETTING-STARTED.md), [the standard](docs/CHARM-STANDARD.md), [the board](docs/HARDWARE.md), [how the firmware uses it](docs/HARDWARE-CONTRACT.md), [releasing](docs/RELEASING.md) |

Sample stories in `apps/core/stories/`:

- **`hello-charm.md`**: a tour with one chapter per action, plus places, jobs, games and surprises.
- **`christmas-kitchen.md`**: a holiday cooking scene with recipes made step by step.
- **`christmas-lab.md`**: science and math with a holiday twist, one idea per chapter, acted out by its move.

## 🔧 Build your own charm

**New board in hand? [Getting started](docs/GETTING-STARTED.md)** goes from the box to the first story sent from your
phone, step by step, with no coding. To build from source instead:

You need macOS or Linux, Node 22+, Google Chrome or Chromium (it draws the pictures), `arduino-cli`
([Homebrew](https://brew.sh) installs it automatically on macOS), and the [board](docs/HARDWARE.md) with a USB-C data cable.

```bash
./setup.sh
```

```bash
firmware/install.sh
```

The first command fetches toolchains and checksummed voice-engine binaries. The second builds and flashes the
firmware, writes the sample tour and sets the clock (`firmware/install.sh --build` compiles without a board plugged
in). More: [firmware/README.md](firmware/README.md).

No toolchain? Each release has `CharmStudio-firmware-<version>.zip`: the firmware and the sample tour, ready to
flash from Chrome or Edge with no install. Its `FLASHING.md` says how.
**Read [firmware/BATTERY.md](firmware/BATTERY.md) before plugging in a battery.**

## 📱 The phone apps

There is no store listing. Download them from the [**Releases**](https://github.com/ronnygeo/CharmStudio/releases/latest) page, or build them from source.

- **Android (8.0+):** download `CharmStudio-<version>.apk` from Releases and open it on the phone (it asks once
  to allow installs from your browser or file app). To check it, compare its SHA-256 with the `.sha256` file and
  its signing certificate with the one in the release notes. From source: `./setup.sh --apps`, then
  `./gradlew assembleDebug` in `apps/android`. That needs the Android SDK (Android Studio installs it) and JDK 17:
  `brew install openjdk@17`, then `export JAVA_HOME="$(brew --prefix openjdk@17)/libexec/openjdk.jdk/Contents/Home"`.
- **iPhone (iOS 17+):** Apple allows no plain download. Either build it on a Mac: Xcode signed in to your Apple account,
  then `apps/ios/Scripts/install-iphone.sh` (the phone needs Developer Mode on; the script gives your team its own
  bundle identifier, and has a fallback for a free Apple ID, not yet tried on one). Or sideload the release's `.ipa`
  with AltStore or SideStore and your own Apple ID. With a free Apple ID, either way, the app must be refreshed
  every 7 days.

In the app: **Copy story prompt**, paste it into your AI tool with your idea, paste the reply back, build, send.
Both apps narrate on the phone after a one-time voice model download (about 100 MB compact on both; Android also
offers a 320 MB full model).
Making a release: [docs/RELEASING.md](docs/RELEASING.md).

The first firmware flash is over USB. After that, stories and firmware updates can go over Wi-Fi from the phone,
with the charm on USB power for firmware (send `charm-update.bin` from the firmware zip).

## 🗣️ Narration on a computer (optional)

`apps/core/cli.mjs` asks a local text-to-speech server at `http://127.0.0.1:8880/v1/audio/speech` (the OpenAI
speech format, model name `mlx-community/Kokoro-82M-bf16`, as MLX audio servers offer). Without one, stories
build silently with words on screen.

```bash
node apps/core/cli.mjs build apps/core/stories/hello-charm.md --out out/hello-charm
```

## 🚧 Known gaps

- **Tested on little hardware so far.** One board, one iPhone and one Android phone (a Pixel), on 14 December 2026:
  USB flashing, pairing and updating the firmware from both phones, and sending a story from Android.
- **Android narration** downloads and builds on a phone, but nobody has listened to it on a charm yet.
  Both apps pin sherpa-onnx 1.13.8: version 2 ignores
  the espeak-ng data the voice model needs, and stays silent.
- **Free Apple IDs** cannot provision the Hotspot Configuration entitlement the iPhone app uses to join the charm's
  own Wi-Fi automatically. `install-iphone.sh` retries without it (offering a copy-password join instead); home
  Wi-Fi and Bluetooth do not need it.
- **The espeak-ng licence** (GPL-3.0) covers both apps as distributed: see [THIRD_PARTY.md](THIRD_PARTY.md).

## 🐛 Gotchas we hit

Things that cost us an evening each, so they don't cost you one.

<details>
<summary><b>Open the list</b> (booting, keys, I2C, sensors, memory, phones)</summary>

**Booting and flashing**
- GPIO 0 held at power-on means ROM download mode: a black screen that looks dead. On this board, holding the big
  key 10 s therefore cuts power (it does not restart), and a 2 s hold starts it.
- Resetting through the USB serial lines after an upload could leave the chip in download mode. We reset by
  watchdog instead.
- The USB port disappears during deep sleep. Wake the board before flashing.
- `arduino-cli` reports the maximum sketch size from the board's partition scheme, not from our
  `partitions.csv`. The real limit is 2 MB per app slot.

**Keys and sleep**
- The big key's GPIO read "pressed" with nobody touching it: on battery, when shaken, and for up to 27 s after
  USB was unplugged. The cure: use the power chip's press events as a second opinion, ignore keys that are down
  when the cable changes, and count a hold only while the charm is still.
- The power chip's interrupt pin is not wired, so it is polled, and flags must be cleared.
- The panel stayed lit through deep sleep after the usual off commands. Draw black and hold reset.
- A key still held from waking opened a menu.

**Shared I2C bus**
- A library read could block for a second. Set a short `Wire` timeout.
- A hung touch read held the bus, so the power chip is read on its own task every 5 s. Reading it every second
  cost about 12% of frames.
- A microphone register read-modify-write interleaved with touch wrote `0xFF`. Lock the bus around such
  sequences.

**Sensors**
- Sleeping the motion sensor on every screen change sometimes returned frozen readings. Some reads are all zeros.
- A 1.7 Hz low-pass setting on the motion sensor erased every shake. We use 33 Hz at 250 Hz.
- Children rarely land a second shake. One shake does a job.
- The microphone's first frames after waking climb as it settles. A noise floor taken from them made "blow"
  solve itself. Talk across a room also filled it until the threshold was raised.
- Quick taps closer than about 140 ms merge.

**Memory, storage and time**
- The ROM's one-call inflate keeps about 11 KB of state on the stack and overflowed our task. Use the
  streaming decompressor with its state on the heap.
- Asking LittleFS for used bytes held its lock for 1 to 3.4 s. Cache it.
- `mklittlefs` exits successfully when the image does not fit. Check the size yourself.
- The fuel gauge returned `-1` or `171%`. Fall back to a voltage estimate.
- `configTime` resets the time zone. There is no clock chip, so a full power-off can lose the date.
- Unread USB serial output blocked 2 s per line. Set the transmit timeout to 0.
- Taps queued during a stalled loop replayed on the next screen.
- The panel wants even x positions and widths.

**Phones**
- Some routers block device-to-device traffic. The charm's own Wi-Fi network (offered over Bluetooth) avoids it.
- An iPhone must be named as the build destination once, or it is never added to the signing profile.
- An Ad Hoc signed app still needs Developer Mode on iOS 16 and later.

</details>

<details>
<summary><b>Related problems you may hit</b> (common with this kind of board)</summary>

These are common with this kind of board; we did not necessarily meet them.

| Symptom | Look at |
|---|---|
| Boot loop or `ps_malloc` returning null | PSRAM option (`PSRAM=opi`) and flash size in the build settings |
| Story files vanish after changing partitions | the file system was reformatted: push the story again |
| Board not listed on the computer | cable, USB hub, or hold BOOT while plugging in |
| Phone will not pair after reflashing | remove the old pairing in the phone's Bluetooth settings |
| Charm never joins home Wi-Fi | the ESP32-S3 is 2.4 GHz only; guest networks often isolate devices |
| Faint ghost images over months | AMOLED burn-in: keep static pictures dim and let the screen sleep |
| Resets under load on battery | a weak or aged cell: brownouts show up first with Wi-Fi and loud sound |

</details>

## 🔌 Supported hardware

One board, for now: the **Waveshare ESP32-S3-Touch-AMOLED-1.75C** ([what to buy](docs/HARDWARE.md)). Its sibling
boards have different pins, and the firmware does not run on them.

## 🌱 Where it could go

- A full web or tablet player, so a classroom can use the same stories without hardware.
- New moves from new sensors: light, temperature, distance, NFC tags that open a chapter at a real place.
- Haptics, and two charms that finish a chapter together.
- Other languages. Today text is folded to ASCII and the font and narrator are English.
- Shared, reviewed lesson packs from teachers, and a conformance test for third-party players.
- Recording your own voice for narration, kept on the device.

## ⚠️ Safety

This is a hobby electronics project, not a certified toy. A lithium cell, a cord and small parts need adult
judgement. Supervise young children.

## 📜 Licence

Code: [Apache-2.0](LICENSE). Stories, artwork and documentation: [CC BY 4.0](LICENSE-CONTENT.md).
Bundled libraries and fonts keep their own licences: [THIRD_PARTY.md](THIRD_PARTY.md). Note that the iPhone voice
engine includes a **GPL-3.0** component; read that file before distributing the apps.

## 🤝 Contributing

New stories, fixes and measurements from real boards are all welcome. Start with
[CONTRIBUTING.md](CONTRIBUTING.md), and keep real children out of everything: no names, photos or voices.

<p align="center"><sub>Made with 🌟 for small hands and big imaginations.</sub></p>
