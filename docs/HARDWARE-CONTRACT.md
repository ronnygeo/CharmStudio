# The hardware contract (v1)

One board is supported: the **Waveshare ESP32-S3-Touch-AMOLED-1.75C** ([HARDWARE.md](HARDWARE.md)). This page
describes how the firmware keeps that board's details in one place.

Everything the story engine needs from the board is declared in
[`firmware/StoryPin/src/hal/charm_hal.h`](../firmware/StoryPin/src/hal/charm_hal.h) and implemented in
`firmware/StoryPin/src/boards/waveshare_amoled_175c/`. The engine never touches a pin.

| Needs | Used here |
|---|---|
| Chip | ESP32-S3 |
| Arduino core | `esp32:esp32` 3.3.11 |
| PSRAM | 8 MB, octal: frame buffers and unpacked clips live there |
| Flash | 32 MB, laid out by `StoryPin/partitions.csv`; the story's size limit is `STORY_BYTES` in `apps/core/src/12-validate.js` |
| Screen | 466 × 466 round AMOLED (CO5300) |
| Touch | CST9217 |

## The sections

| Section | Must do |
|---|---|
| Start | `halBegin` sets up shared buses; `halDiag` prints board facts for the USB `S` command |
| Screen | `halScreen()` returns the 466 × 466 `Arduino_GFX` surface, never null. `halScreenSleep` leaves the panel black and keeps it so through deep sleep |
| Touch | returns the fingers down right now; may block briefly |
| Keys | the raw level now (the engine debounces). `halKeyEdges` is the power chip's second opinion |
| Deep sleep | say why the board woke, arm the wake keys, hold risky outputs off |
| Motion | acceleration in g |
| Sound | signed 16-bit interleaved stereo; `halAudioWrite` blocks while the buffer is full; the microphone shares the rate |
| Power | battery level, charging, low and empty, a safe-to-update answer |

`halCaps()` reports what really started. A `false` there turns off the feature, never the story: taps stand in for
motion and the microphone, and words on screen stand in for sound.

`halPowerSafeForFirmware()` must be true only when an update cannot lose power half way. Here that means "USB is
connected": battery percentage was not reliable enough.

## Shared bus

Touch, motion, codec and power chip share one I2C bus. Set `i2cHold` around any multi-step register sequence: the
touch and motion tasks wait while it is true.
