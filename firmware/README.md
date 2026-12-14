# StoryPin: the charm firmware

A story runtime for one board: the **Waveshare ESP32-S3-Touch-AMOLED-1.75C**
(466 × 466 AMOLED, capacitive touch, speaker, two microphones, motion sensor, 32 MB flash, 8 MB PSRAM).
The story is data: `/story.json` plus clips and sounds on the board's file system (`../apps/CONTRACTS.md` §2),
built from a plain Markdown story by `../apps/core`. The firmware knows nothing about any particular story.

The engine reaches the board only through `StoryPin/src/hal/charm_hal.h` (`../docs/HARDWARE-CONTRACT.md`).

## First time (macOS or Linux)

```bash
../setup.sh
```

or by hand (on Linux, install `arduino-cli` from <https://arduino.github.io/arduino-cli/>):

```bash
brew install arduino-cli
arduino-cli config init
arduino-cli config add board_manager.additional_urls https://espressif.github.io/arduino-esp32/package_esp32_index.json
arduino-cli core update-index
arduino-cli core install esp32:esp32@3.3.11
```

The Arduino libraries are vendored in `libraries/`, so nothing else is installed.

## Put it on the board

Plug the board in with a **USB-C data cable** (some cables only charge), then:

```bash
./install.sh
```

That builds and flashes the firmware, writes a story and sets the clock. With no `STORY=` and no `data/`
folder it builds the sample tour first (needs Node and Chrome). Narration needs a local text-to-speech
service (see the root README); without it the story is built silent, with words on screen.

| Command | When |
|---|---|
| `./package.sh` | the release zip: firmware and sample tour, for people who flash without building |
| `./install.sh --build` | compile only, with no board plugged in (`build/StoryPin.ino.bin`) |
| `./install.sh --code` | after changing the firmware |
| `./install.sh --story` | rewrite only the story files |
| `STORY=<dir> ./install.sh --story` | write a story folder you built with `apps/core/cli.mjs` |
| `./install.sh --clock` | set the date (the board saves it, but a full power-off can lose time) |
| `./push.py <PIN> --data <dir>` | over Wi-Fi, no cable: changed story files and the clock (`--code`, `--all`) |

No board found? Hold **BOOT**, tap **PWR** (or replug), let go of **BOOT**, and run again.

## Using the charm

The two side keys are **small** (BOOT, GPIO 0) and **big** (PWR, read on GPIO 3).

| Press | What happens |
|---|---|
| small, short | back: out of a place, the page before |
| big, short | the main action of the picture |
| either, screen dark | wake |
| either, held 3 s | "Good night", then sleep. Any key press wakes it |
| both, held 3 s | Settings (for a grown-up: hard for small hands on purpose) |
| big, held 10 s | the power chip switches off, whatever the firmware is doing; hold big 2 s to start |

Untouched for 1 minute the screen dims; at 2 minutes it sleeps (deep sleep on battery, screen off on USB).
Settings holds the day, volume, brightness, a preview of chapters, Update (Wi-Fi), Sleep, music on/off, and
under More: touch sensitivity, Start over, game help and Off.

At 20% battery the screen dims and the charm asks to be charged. At 3% it saves the date and switches off.

## Bluetooth and Wi-Fi

The charm advertises as `StoryCharm` while its screen is awake. The first connection shows a 6-digit pairing
code; every characteristic needs an encrypted, authenticated, bonded link. Commands and status are listed in
`../apps/CONTRACTS.md`.

- **Direct link** (works anywhere): the app asks over Bluetooth, the charm opens its own WPA2 network
  `StoryCharm-XXXX` with a fresh password and PIN, and sends both back over the encrypted link.
- **Home Wi-Fi** (optional): the app stores it on the charm; Update then joins it as `storypin.local`.

Wi-Fi is on only during an update, and every request needs the PIN.

**Firmware updates are only accepted on USB power.** From a phone, send `charm-update.bin` (in the release zip) or
`build/StoryPin.ino.bin`, never `charm-firmware.bin`, which is the whole chip for USB flashing. New firmware goes to the spare app slot, is checked,
and runs on trial for 15 seconds; if it crashes or hangs in that time the bootloader goes back to the old one.
A story push that is cut leaves each file old or new, and the next push resends what is missing.

## Logs and tests

```bash
arduino-cli monitor -p /dev/cu.usbmodem* -c baudrate=115200
```

Lines start `StoryPin:`. Send `S` for a status dump. The USB port disappears during deep sleep.

`tools/key_test.py` prints every key level change. `tools/ble_send.py` sends Bluetooth commands from a computer
(`python3 -m venv tools/.venv && tools/.venv/bin/pip install bleak`). `tools/mock_charm.py` stands in for a
charm when testing the apps.

## Layout

| Path | Holds |
|---|---|
| `StoryPin/StoryPin.ino` | setup and the loop: taps, keys, idle, the update trial |
| `StoryPin/story.cpp`, `stage.cpp`, `home.cpp`, `acts.cpp` | the story, chapters, places and surprises |
| `StoryPin/game_*.cpp`, `games.cpp`, `cook*.cpp` | the mini games and the cooking class |
| `StoryPin/spv.cpp`, `caption.cpp`, `sound.cpp`, `magic.cpp` | video clips, word band, audio mix, motion and sparkle effects |
| `StoryPin/ble.cpp`, `link.cpp`, `net.cpp` | Bluetooth service and Wi-Fi update |
| `StoryPin/src/hal/` | the hardware contract |
| `StoryPin/src/boards/` | the board's own code (`waveshare_amoled_175c`) |
| `StoryPin/partitions.csv` | two 2 MB app slots and about 27.9 MB of story space |

Battery, charging and heat: `BATTERY.md`. The caption font is Lora (SIL OFL 1.1, `StoryPin/OFL.txt`).
