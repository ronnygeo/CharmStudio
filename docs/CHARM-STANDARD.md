# The Charm Standard (v1)

One way to write content, kept apart from the hardware that plays it.

```
story.md ──► core (apps/core) ──► bundle: story.json + pictures + sound ──► player (the firmware)
 authors        one compiler             the portable format
```

A story never names a chip, a pin or a screen size. A device never parses Markdown. The two meet at the bundle.

| Layer | Defined by | Version |
|---|---|---|
| Story source | `apps/core/STORY-PROMPT.md` (the author's guide), `apps/CONTRACTS.md` §1 | front matter `charm: 1` |
| Built bundle | `apps/CONTRACTS.md` §2 | `story.json` `"charm": 1` |
| Hardware (ESP32 + Arduino) | `firmware/StoryPin/src/hal/charm_hal.h`, [HARDWARE-CONTRACT.md](HARDWARE-CONTRACT.md) | `CHARM_HAL_VERSION 1` |

## The logical charm

- A **round screen, 466 × 466**. Stories always use these coordinates.
- Scene pictures fill the **top 466 × 284**. The words go in the band below. Start screens and some others are full screen.
- Authors place things in a **240 × 146** drawing of the picture band: `charm = author × 466 / 240`.
- The top centre of every place is the back arrow. Offer at most four big targets on a screen.
- Two buttons: **small** (back, settings, sleep) and **big** (the main action). Stories never depend on them.

## The moves

Every move says what the child does, which sensor makes it feel right, and what happens without that sensor.

| Move | The child | Wants | Without it |
|---|---|---|---|
| tap | taps a spot (`closer: yes` walks nearer) | touch | — |
| rub | rubs a spot | touch | three taps stand in |
| hold | holds a finger on a spot | touch | three taps stand in |
| shake | shakes the charm | motion | three taps stand in; a little job asks for a rub instead |
| trace | joins 3 or 4 stars | touch | taps light stars; two misses light the next one |
| tilt | tips the charm to roll a light home | motion | a finger carries it, or taps roll it (the third brings it home) |
| rhythm | taps a beat | touch | — |
| blow | blows on the charm | microphone | taps fill the meter |
| choice | taps one of two spots | touch | — |

**Unknown moves still finish.** A player that does not know a `how` must accept three taps instead. A player
that does not know a game shows the place as a plain tap job. New content must never leave an old device stuck.

**No way to lose.** Moves and games have no fail state: help arrives (a gliding hint, a bigger target, a
finger or tap fallback) instead of a "try again".

Touch is the one thing a player cannot do without.

## The bundle

`story.json` is the index: chapters (when they open, pages, the find, sounds), places (clip, words, tap zones,
walk-in clips, jobs and games), surprises, and screen furniture. Beside it:

| Kind | Format |
|---|---|
| Pictures `.spv` | `SPV1`: a header, a frame offset table, baseline JPEG frames. `SPV2`: frame 0 is a full JPEG; later frames may be 16-pixel tile patches over frame 0, so any frame can be shown alone |
| Narration `.spa` | `SPA1`, a sample count, IMA ADPCM, 16 kHz mono |
| Sounds `.wav` | 16 kHz mono PCM |
| Packing | any of the three may be `EQZ1` + length + raw deflate |

The exact byte layouts are in `apps/core/src/31-media.js` (writer and reader) and `apps/CONTRACTS.md` §2.
Every string in `story.json` is ASCII: the core folds curly quotes and the like before writing it.

## What a player does

The firmware is the full player. `apps/core/preview/preview.js` and `demo/` are smaller ones that run in a browser.
A player needs, roughly in this order:

1. Read `story.json`; show a chapter's picture and words; accept a tap on the find.
2. Decode `.spv` (with `EQZ1` and the tile patches).
3. Open chapters by `when` (a date, `after: cNN`, or an event) and remember what has been found.
4. Play `.spa` and `.wav`.
5. Add the other moves, each with its fallback from the table.
6. Add places, surprises and then games. Games are code in the player, not data in the bundle, so each is ported.

There is no conformance test for players yet. `apps/core/test/` checks the producer side, and the sample
stories in `apps/core/stories/` between them use every move: they are the best manual test.

## Changing the standard

Add, don't redefine. A new key must be safe for an old player to ignore, and a new move or game must degrade as
above. A change that cannot do that needs `charm: 2`.
