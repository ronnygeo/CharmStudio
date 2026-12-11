# Contributing

Welcome: new stories, fixes and measurements. One board is supported for now, the Waveshare
ESP32-S3-Touch-AMOLED-1.75C.

## Before you open a pull request

```bash
node apps/core/bundle.mjs
```

```bash
node --test apps/core/test/*.test.mjs
```

- Core changed? Run `apps/ios/Scripts/sync-core.sh` so the iPhone app carries the same build, and commit
  `apps/core/dist`.
- Firmware changed? Compile it (`firmware/install.sh --build` compiles only; `firmware/install.sh --code` builds and
  flashes). Say what you tried on real hardware, and what you did not. Keep pins and chip details inside
  `StoryPin/src/boards/`.
- Format change? Follow [the standard's rules](docs/CHARM-STANDARD.md#changing-the-standard).

## Content for children

- Nothing frightening, and no way to lose.
- Lines of at most 60 characters, as full sentences.
- At most four big targets on a screen; the top centre belongs to the back arrow.
- No characters, names or places from films, books or games.
- **No real children.** Never put a child's name, photo, voice or address in the repository, a test, a log
  or a Bluetooth or network name.

## Style

Keep files under about 300 lines and comments short. Say what you measured and what you guessed.
