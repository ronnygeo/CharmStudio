# Charm Studio contracts (v1)

The four parts are **core** (`apps/core/`), **firmware** (`firmware/StoryPin/`), **iOS** (`apps/ios/`) and
**Android** (`apps/android/`). They meet only at the contracts below. Change a contract and every part together.
The `§` numbers are what `REF:` comments in the code point at; the `v1.x` marks say when a rule was added.
Overview of the whole standard: `../docs/CHARM-STANDARD.md`.

## 1. The Charm Story format (core reads it; the apps' "Copy story prompt" teaches it)

A Markdown file with YAML front matter, then `## ` sections. Whitespace-tolerant; unknown keys are warnings.

Front matter:
| Key | Required | Meaning |
|---|---|---|
| `charm` | yes | format version, `1` |
| `title` | yes | shown in the app and on the charm's banner |
| `narrator` | no | Kokoro voice name, default `bm_george` |
| `voices` | no | the cast, `{ Cap: bm_lewis deep }`: a line written `Cap: words` shows only the words and is spoken in that voice. A voice is one of the 11 Kokoro en v0_19 names; `deep` plays it 12% slower and lower (done in the core, so every app sounds the same). A tag not in the cast stays part of the line |
| `companion` | no | `elf` (default: Nutmeg, an elf in green with a lantern), `sunny` (an elf in gold) or `none`; `pup` is the older name for `elf` |
| `child` | no | the child's first name, used for `{n}` in text; default `Friend` |
| `banner` | no | banner line; default `Story Charm`; `none` (v1.16): no start screen and no welcome. |
| `countdown` | no | `true` (default): before the first chapter, the home world shows "N sleeps until …" |

Sections, in story order:
- `## Chapter: <title>` with keys `id` (optional, else `c01`, `c02`… by order), `when` (`2026-12-01` |
  `after: <chapter id>` | `event: <name>`), `scene` (library name or a fenced ```svg block), `find`
  (`{x, y, taps}` in the 240-px picture space, default `{x:120, y:90, taps:3}`), `letter` (one line), `pages`
  (list of 1-5 lines, each ≤ 60 characters), `found` (one line), `after_found` (one line, default
  "<n> of <total> found!"), `sound` (`musicbox:<0-7>` | `bark` | `honk` | `whoosh` | `fireworks` | `roar` | `chimes` | an animal call (§2z) | `none`, default `musicbox:<index mod 8>`).
- `## Place: <title>` with keys `id`, `from` (the place it is reached from; the first place is `home`),
  `zone` (`[x0,y0,x1,y1]` in the 466-px picture of the place it is reached from), `scene`, `words`.
- `## Surprise: <title>` with keys `id`, `in` (place id), `zone`, `scene` (an animation played once), `words`,
  `sound`. Surprises sharing a zone play in turn, one per tap.
- `## Home` (optional, once): `scene` (default `home`), `words` (the hint line).

Scene library names: window hearth library stable snowman boots lake cauldron rose stairs ginger bells lumpkins
cave choir knight forest parcel clock fountain longnight tree friend lane platform eve home workshop hall tower kitchen
letter moonmoth hatch papersprite snowbunnies glowfish puffling bellfairies starwhale owlet pixie honeyfrog
gardensnail spoons humbugs pony inkling cuckoo hedgehog conekins tailtrick, and sky surprises sleigh shooting-star dragon
twinkle fireworks. Inline SVG: `viewBox="0 0 240 146"`; elements may carry `data-anim="bob|twinkle|drift|pulse|spin"`.

The older names still work: `castle` draws the workshop and `owlery` the stable.

`apps/core/stories/hello-charm.md` shows every move; `christmas-kitchen.md` shows the cooking class.

## 2. Files on the charm (core writes them; firmware v2 reads them)

| Path | What |
|---|---|
| `/story.json` | the index below |
| `/c/<id>/scene.spv`, `found.spv`, `done.spv` | a chapter's clips (SPV, as today: top 466×284) |
| `/snd/musicbox<k>.wav`, `/c/<id>/found.wav` | the find sound (16 kHz mono WAV): a music-box carol is one shared file per carol; any other sound is the chapter's own. Play the path in `sound`, never build it |
| `/c/<id>/v<k>.spa` | narration, page k (SPA = "SPA1" + IMA ADPCM, as today) |
| `/pl/<id>.spv`, `/pl/<id>.spa`, `/pl/to_<id>.spv` | a place's loop, its words read aloud, the walk-in clip |
| `/fx/<id>.spv`, `.spa`, `.wav` | a surprise |
| `/home/banner.spv`, `banner.spa` | the banner |
| `/wait/NN.spa` | "NN sleeps until …" read aloud, NN = 01-45 |
| `/manifest.txt` | `/<path> <sha1>` per line (the apps maintain it, as `push.py` does) |

`/story.json` (UTF-8, ≤ 96 KB since v1.21, was 64 KB; every string ASCII after the core's folding):
```json
{"charm": 1, "title": "The Winter Hunt", "built": "2026-11-17T09:00:00-05:00",
 "banner": {"words": "Story Charm", "clip": "/home/banner.spv", "voice": "/home/banner.spa"},
 "countdown": {"to": "c01", "voice": "/wait/%02d.spa", "max": 45, "words": "%d sleeps until Door 1 opens!"},
 "chapters": [
   {"id": "c01", "title": "The First Piece", "when": {"date": "2026-12-01"},
    "dir": "/c/c01", "letter": "...", "pages": ["...", "..."], "found": "...", "after": "...",
    "find": {"x": 120, "y": 124, "taps": 3}, "sound": "/c/c01/found.wav"}],
 "places": [
   {"id": "home", "clip": "/pl/home.spv", "words": "...", "voice": "/pl/home.spa",
    "zones": [{"rect": [0,0,466,120], "fx": ["shooting-star","twinkle"]},
              {"rect": [0,120,190,284], "go": "den"}]}],
 "fx": {"twinkle": {"clip": "/fx/twinkle.spv", "words": "...", "voice": "/fx/twinkle.spa", "sound": null}}}
```
`when` is one of `{"date": "YYYY-MM-DD"}`, `{"after": "<id>"}`, `{"event": "<name>"}`.
**Today's chapter** = the last chapter, in list order, that is open: a `date` chapter opens on that local date;
an `after` chapter once that chapter's find is done; an `event` chapter once the app sent `unlock <name>`.
Found and unlocked state lives in NVS. Before any chapter is open: the home world, with the countdown.
Pages shown in a chapter: `[letter, ...pages]`, then after the find `[found, after]` (as today's 7 lines).
Narration `v<k>.spa` numbers follow that order: v0 = letter, v1.. = pages, then found, then after.

### 2a. Agreed additions (v1.1, from the core build; firmware and apps follow these)
- Each place may carry `"walk": "/pl/to_<id>.spv"` (played when walking in; absent = go straight there) and
  `"sound": "/pl/<id>.wav" | null` (played on entering, before its words; the companion's own sound is `/pl/friend.wav`).
- `countdown.to` is the **first chapter that collects a shard**, not necessarily c01: a story may open
  with lead-up days before Door 1. The countdown shows only before **any**
  chapter is open; once a lead-up chapter opens, that chapter is today's.
- Front matter `countdown:` may be a phrase ("Door 1 opens!") instead of `true`; story.json then carries
  `"words": "%d sleeps until Door 1 opens!"`.
- A chapter's `letter` holds its title line where the story wants it ("Door 1: The First Piece."), so the
  seven lines stay exactly as today.

### 2b. Background music (v1.3)
- Story front matter `music: on|off` (default on). Home, places and chapters may set `music: <track>`;
  tracks are `home`, `mystic`, `merry`, `bells`, or `none`. Defaults: the banner `bells`; home, workshop, friend,
  letter, hall and library `home`; tower and dark scenes (cave, longnight, eve, stable) `mystic`; the lane,
  the kitchen, the platform and the hearth `merry`; other chapters `home`.
  Since v1.23 an act's own `music:` is written too (before, only a track a chapter or place also used reached the
  charm), and two short original loops can be asked for by name: `lullaby` (a cradle waltz, 12 s) for small sleepy
  friends and `bounce` (a hopping tune, 12.8 s) for bouncy ones. No scene has either by default.
- Files: `/music/<track>.spa` (SPA = "SPA1" + IMA ADPCM, 16 kHz mono, as narration), each a seamless loop of
  about 40 s, mastered about 14 dB below narration. Only the tracks a story uses are written.
- story.json: `"music": "/music/home.spa"` (or absent) on `banner`, each place and each chapter.
- The charm loops the current scene's track under everything else: on voice, a sound effect or the music box it
  ducks the music by about 12 dB and brings it back after; a scene with another track crossfades (~0.5 s);
  no music while the screen is dark, asleep, in Settings or in update mode. Settings gains **Music: on/off**
  (NVS), and BLE `music on|off` sets it.

### 2c. Tap feedback (v1.4)
- Files: `/snd/tap1.wav`, `/snd/tap2.wav` (16 kHz mono WAV, ~0.35 s each): soft rising "tinks" for the hunt's
  1st and 2nd tap (a story with `taps: 4+` reuses tap2 for the middle taps). The last tap plays the find as before.
- The charm draws the in-between animation itself, over the playing scene, for ~0.9 s, centred on the
  chapter's `find` point (240-px space → ×466/240): tap 1 a ripple ring from the finger and a brighter,
  wiggling glow at the find point; tap 2 a star-sparkle burst and a bigger pulsing glow ("peeking"); later
  middle taps grow it further. Anywhere else (home world, places, the letter) any tap gets a small sparkle
  ripple at the finger. Nothing is stored for these animations.

### 2d. Everyday magic (v1.5): wisps, secret spots, shake, spell trails
All drawn by the charm over the playing clip; only small shared sounds are stored.
- **Sounds** (16 kHz mono WAV, < 0.6 s): `/snd/pop.wav` (a wisp caught), `/snd/swirl.wav` (shake storm),
  `/snd/bubbles.wav`, `/snd/shing.wav` (a spell / secret spot). Absent = silent.
- **Spots**: chapters and places may carry `"spots": [{"x":180,"y":60,"fx":"bubbles","sound":"/snd/bubbles.wav"}, …]`
  (0-4 spots; x,y in the 240-px picture space). `fx` is one of `sparkle` (a star burst), `bubbles` (rising),
  `snow` (a swirl of flakes), `notes` (music notes floating up), `hearts`, `stars` (shooting sparks upward).
  A tap within ~28 px (240-space) of a spot plays its fx (~1.2 s) and sound; in a hunt a spot tap does not
  count toward the find. Story format: `spots: [x, y, fx]; [x, y, fx]` on a chapter/place; the core adds
  2-3 defaults per library scene when absent.
- **Wisps**: 2-3 soft glowing motes drift slowly through the picture in every scene (hunt, places, home);
  a tap on one bursts it into sparkles with `/snd/pop.wav`; a new one drifts in a few seconds later.
- **Shake**: a shake of the charm (QMI8658 accelerometer, ~1.6 g peak above rest, debounced 2 s) swirls a
  sparkle storm across the picture for ~1.5 s with `/snd/swirl.wav`; in a hunt it does not count as a tap.
  A gentle tilt nudges the wisps' drift. The IMU sleeps with the screen.
- **Spell trail**: while a finger drags across the picture, a fading glitter trail follows it.

### 2e. A growing story (v1.6): acts, the finale, lighter builds
- **`done.spv` is optional.** When a chapter has none, after the find the charm holds the last frame of
  `found.spv` and keeps it alive with its own glow, wisps and the §2d magic. The core stops writing it.
- **Acts.** A chapter may have `"acts"`: an ordered list of extra scenes played **before** the chapter's own
  find, each `{"clip": "/c/c12/a1.spv", "pages": ["…", "…"], "voice": "/c/c12/a1-v%d.spa", "find": {"x","y","taps"},
  "reveal": "…", "music": "…"|null, "spots": […]}`. The child does each act's find in turn (tap feedback as §2c);
  an act's find is revealed by the charm itself (a procedural sparkle burst at the find point and `/snd/shing.wav`,
  no found clip) with the `reveal` line read from `…-v<n>.spa` where n = pages+0; then the next act, then the
  chapter's own scene and find as today. Pages and narration: an act's pages are numbered from 0 in its own voice
  pattern. Progress (which act) is kept for the day in NVS; Back steps to the previous act's last page.
- **The finale** is a chapter with acts and `"finale": true`: after its find, the charm plays every place's and
  surprise's sounds/clips it names in `"finale_fx": ["fireworks", …]` in turn, then holds the whole star.
- **Countdown voices**: the core writes `/wait/NN.spa` only up to `countdown.max` (now 21, or the real number of
  days from the build date to the first chapter, whichever is smaller); the charm shows the words without voice
  beyond that.
- Story format: a chapter's `### Act: <title>` sub-sections, each with `scene`, `pages`, `find`, `reveal`
  (and optional `music`, `spots`). `finale: true` and `finale_fx: [fireworks, shooting-star]` on the chapter.

### 2f. Packed files

Any `.spv`, `.spa` or `.wav` may be packed: `"EQZ1"`, then u32 LE unpacked length, then a **raw deflate** stream (no zlib
header). Packing is lossless; a file that would not shrink stays plain, and a plain file has no magic. The core packs
with the WebView's `CompressionStream("deflate-raw")` (none there: everything stays plain; `--no-pack` on the Mac
CLI). The charm inflates a packed file whole into PSRAM when it opens it, with the S3 ROM's
`tinfl_decompress_mem_to_mem` (flags 0), checks the length, and plays from memory. A file that fails to inflate is
skipped like a missing one: the words show without voice, the scene without that clip. Measured on a 28-chapter story:
26.4 MB of clips and voices pack to 19.7 MB (spv 27%, spa 27% smaller).

### 2g. Caption cues

A line written with `(pause)` is voiced in parts with real silence between them, so its words should appear as they
are said, not all at once. `story.json` then has a top-level `"cues"`: `{"/c/c04/a1-v1.spa": [[0, 4], [1850, 16],
[3900, 44]]}`. Each pair is `[ms, chars]`: from `ms` after the voice starts, show the first `chars` characters of
that page's words (UTF-8 aware; the last pair always reaches the end). A voice with no entry shows its words at once,
as today. With voice off or the file missing, show the words at once.

### 2h. Full-screen clips

An SPV whose height is 466 (not 284) is **full screen**: it fills the whole round display, and the charm draws no
words box under it while it plays (taps, sparkles and the tap overlays still draw over it). Today only the banner,
`/home/banner.spv`, is full screen; its title is part of the picture, on a gold ribbon, and its voice still plays.
Any clip may be full screen later, so key it on the SPV height, never on the path. Firmware that cannot show a
466-tall clip skips it like a missing one.

### 2j. The morning door

With `door: on` in the front matter, each chapter may carry `magic_word: <words>` (at most 24 characters). The word
is for **the grown-up's app only**: `validate` returns `door` and `days: [{id, title, date, word}]`, and the word never goes
into `story.json` or onto the charm. `story.json` gets `"door"`: `{idle, open, words, voice, yes_words, yes,
keyhole: [x, y] px, listen: {min_ms, max_ms, db, tries}}`. `idle` is a picture-band loop (a sleeping door),
`open` a one-shot clip (it swings open), `voice` and `yes` the two lines.

The charm, the first time a dated chapter opens on its day (NVS: one door per date):
1. It plays `idle` with `words` in the band and the voice, and opens the mics (ES7210). Sparkles at `keyhole` grow
   with the live mic level, so the child sees they are heard.
2. It listens for a **word-length sound**: `min_ms`..`max_ms` long (300..2500 ms), at least `db` above the room level measured in
   the same window. It never tries to recognise the word.
3. On a hit, or after `tries` misses (it then opens anyway, so it never traps the child), it plays `open`, the `yes` line
   and a chime, closes the mics and goes on to the chapter (its acts first).
4. BLE `door open` opens it at once (the grown-up's "Open it" button). Sent before the door shows, it marks today's door open.
   Reply `ok door opened`, `ok door already` or `ok door none` (the usual `ok <cmd> <payload>`).
Preview (`chapter <id>`) skips the door. No `door` block, or `door: off`: chapters open as before.

### 2k. Phased walks (into a place from a walking loop)

When the place a zone leads from loops a walk (home, where the companion trots: a 4 s loop of 40 frames), its walk into
the next place is drawn once per phase: `"walks": [{"clip": "/pl/to_den_p0.spv", "at": 0, "lands": 12}, ...]`
(at = the from-loop frame the clip starts on; lands = the place-loop frame to continue on, 0 for a place that does
not walk). `"walk"` stays, pointing at phase 0, for older firmware. On a tap, keep playing the from-loop until its
frame index equals the next `at` (at most 9 frames; the tap sparkle answers at once), play that clip from frame 0,
then start the place at frame `lands` instead of 0. Prefetch all phases of the likely walks. A place without
`walks` behaves as before.

### 2l. Farm jobs (v1.9): things to do through the day

A place may carry a job: story format `chore: { how: tap|shake|rub, need: 1-9, every: 1-1440 }`, `rest: a | b | c`
(lines said in turn while it rests) and `more_words: b | c` (more ready lines, after `words`) on a `## Place`. `story.json` gets `"chore": {how, need, every, ready: [..], ready_voices: [..], rest: [..], rest_voices: [..]}`
on that place (`every` in minutes). The charm takes the next line each visit (times done + visits since power-on). The job's surprises are the place's own (`in: <place>`), played one per time in turn.

The charm:
- **Ready** (never done, or `every` minutes since it was last done, or no clock yet): the place shows its own `words`.
  Each move of the right kind counts with the hunt's tap feedback (§2c): a picture tap, a shake (§2d), or a drag of
  24 px or more ("rub"). At `need` it plays the next surprise, then returns to the place. A shake job is done by the first shake the charm
  detects, whatever `need` says: two in a row are rarely both caught.
- **Resting**: the place shows `rest` and reads `rest_voice`; moves do nothing. A picture tap in a job's place never
  plays its surprise directly.
- A place whose zone leads to a ready job draws a breathing gold ring at that zone's centre.
- When every job has been done once today, the surprise with id `farm-done` plays once (if the story has one).
- NVS, per story: `j<place>` the time it was last done (UTC seconds), `n<place>` how many times, `afarm` the day
  the all-done surprise last played. USB `Gchore` makes every job ready again, `Mrub` and `Mshake` report one rub or one shake, `Gfresh` makes today's chapter new again, `Gsettings` opens settings (tests).

Older firmware ignores `chore`: a tap in the place plays its surprises in turn, so the story still works.

### 2m. The story's companion in a drawn picture

In an inline SVG scene, `<g data-char="companion" data-at="x y s [flip]"/>` stands the story's companion there, whichever `companion` names: feet at
(x, y) in the 240-px space, scale `s` (0.3 is small, 0.4 large), facing left unless `flip`. An older core draws
nothing for it. Since v1.13 the same tag may carry `data-bare="1"` (no letter in its mouth), `data-happy="1"` (its
tongue out) and `data-wear="scarf hat cape wand"` (any of the four: what the child has earned). `music: harvest` (§2b) is an original sunny folk tune for farm and harvest scenes.

### 2n. A find that wants a rub or a shake (v1.10)

`find: { x, y, taps, how }` on a chapter or an act: `how` is `tap` (default), `rub` (a drag of 24 px or more) or
`shake`. `story.json` carries `"how"` only when it is not `tap`. When it is missing, the charm reads the scene's last
page: "Rub …" or "Shake …" there means that move, else taps (so a story built by an older app still works;
a tap scene must not tell the child to rub or shake). The charm counts only that move, `taps` times, with
the same feedback and the same reveal; a picture tap on a rub or shake find just ripples. A shake counts only after
the narrator has finished. Older firmware counts taps.

**Five more ways (v1.24).** Each counts once (`taps` is written as 1), waits for the
page's voice to end, draws its own marks and hint, and can always be done with taps, so no child is ever stuck:

| `how` | Extra keys in `find` | What the child does | Taps instead |
|---|---|---|---|
| `trace` | `path: x y x y x y [x y]` (3 or 4 stars; `x, y` become the first) | slides a finger over the glowing stars in any order; a lifted finger keeps the lit ones | a tap lights the nearest star; two taps away from any light the next |
| `tilt` | `to: x y` (40 or more from `x, y`) | leans the charm to roll a light from `x, y` home to `to`; the lean is read against how it was held when the voice ended; a finger may carry the light | each tap rolls it part way; the third brings it home |
| `rhythm` | `beats: 0 450 1100` (3 or 4 times in ms, ≥200 apart, ≤3000) | hears the beat chimed at the spot, then taps it back; ±40% or ±350 ms; a miss plays it again 20% slower; the third try always passes | (it is taps) |
| `blow` | none | blows on the charm: breath 14 dB over the room's own sound fills a ring (1 s in all; pauses drain it slowly; steady talk nearby can fill it too); the music is held and the mic is on only while it listens | each tap fills a third |
| `choice` | `x2, y2` (70 or more from `x, y`); the act's `reveal2:` | taps one of two glowing spots; both are right; the second spot's reveal is `reveal2`, said by voice `v<pages+1>` | (any tap picks the nearer spot) |

`choice` is for acts only. An older charm reads an unknown `how` as taps.

## 3. BLE (firmware v2 serves it; the apps use it)

Name `StoryCharm`. One service, UUID `deb240e4-5429-4c07-a4e2-4fbbbcaaac39`.
| Characteristic | UUID (service UUID with the 4th group changed) | Props | Content |
|---|---|---|---|
| status | `deb240e4-5429-4c07-0001-4fbbbcaaac39` | read, notify (encrypted) | JSON ≤ 180 B: `{"fw":"<build>","story":"<title>","ch":"c05","mode":"home|hunt|found|done|place|banner|settings|update","bat":82,"usb":1,"used":…,"total":…}` plus `"ip"` and `"pin"` while update mode is open. Stats for the app's card (all optional, read leniently): `"mv":4158` battery mV, `"chg":0|1|2` (not charging, charging, full), `"tc":31` power-chip °C, `"found":12` chapters found in this story, `"up":42` minutes awake since the last start. To fit 180 B, `fw` is compact (`2611182318`, YYMMDDHHMM) and storage goes as `"uk"`/`"tk"` in KB instead of `used`/`total` in bytes (apps read either). Still over 180 B (update mode), drop `up`, then `tc` |
| command | `deb240e4-5429-4c07-0002-4fbbbcaaac39` | write (encrypted) | one UTF-8 line, see below |
| reply | `deb240e4-5429-4c07-0003-4fbbbcaaac39` | notify (encrypted) | `ok <cmd>` or `err <cmd> <reason>` |
| now | `deb240e4-5429-4c07-0004-4fbbbcaaac39` | read, notify (encrypted) | what is on screen, for the app's live mirror (below) |

**Now playing** (the `now` characteristic): one JSON line, sent on every change of clip or page, never per frame:
`{"clip":"/c/c05/a1.spv","t":1712,"loop":1,"pg":2,"of":4,"words":"<the caption, ≤ 120 B>","door":0}` where `t` is
milliseconds since that clip started (so the app can join in step), `loop` 1 if the clip loops, `pg`/`of` the page,
`words` the caption being shown (cut to 120 bytes; empty for a full-screen clip), `door` 1 while the morning door
listens. Banner, countdown (`clip` is today's still, plus `"sign":"/wait/s09.jpg"`), places, walks, acts, finds and
surprises all report their clip. The app plays the same clip from its own copy of the build when it has one (the
story title and build match), and shows the words either way. ≤ 180 B; the app may also read it once on connect.

Commands: `fx <id>` · `place <id>` · `chapter <id>` (show it now, as a preview) · `unlock <event>` · `door open` (§2j) · `pin <id>|off|?` (make a chapter today's story until `pin off`, kept in NVS through sleep and restarts; `?` asks; replies `ok pin <id>` / `ok pin off`; a pinned chapter opens with no door; the countdown and date logic resume on `pin off`) ·
`sound bark|<path>` (bark is `/pl/friend.wav`, else `/fx/bark.wav`, a short sleigh-bell jingle (sound id `yip`) that every build with a companion carries; `no-such-sound` otherwise) · `wake` · `update on|off` (opens or closes Wi-Fi update mode; status then carries ip + pin) ·
`time <utc>,<offset>` · `volume <0-100>` · `ping`.
Pairing: LE Secure Connections, the charm displays a 6-digit passkey on screen (IO capability DisplayOnly),
bonded once per phone. Unbonded links can read nothing and write nothing.

**v1.20: hold and closer.** `how: hold` — a finger kept within 86 px of the spot for 1.1 s counts one move; a gold
ring fills round the spot while it stays, and the guide acts it out the same way. Letting go before it fills costs
nothing. `closer: yes` (taps only) — each tap walks the picture in toward the spot (to 1.7x at the last), scaled
about the spot so it stays under the finger; a new scene starts whole again. Both are drawn from the frame on show
(`findfx.cpp`). Story format: `find: { x, y, taps, how: hold }`, `find: { x, y, taps, closer: yes }`.

**v1.20: a soft cross-fade.** When the hunt, an act or a reveal starts a new scene, the last picture fades into the
new one over 340 ms instead of cutting.


**SPV2: frames as tiles (v1.22).** A clip may start "SPV2" instead of "SPV1"; the header and offsets are the same.
Frame 0 is a baseline JPEG, the key. A later frame is either a baseline JPEG (it begins FF D8; drawn whole) or a
tile patch: "T", u8 cols, u16 count, u16 tiles[count] (tile = ty × ceil(w/16) + tx), then one baseline JPEG
atlas cols × 16 wide holding those 16-px tiles in order, row by row (count 0: no atlas; the frame is the key).
Every frame is the key with its own tiles laid over it, so any frame shows alone (pong loops, held frames, jumps).
The core writes a patch only when it is smaller than the whole JPEG, and SPV1 when no frame is a patch. Firmware
before v1.22, and apps before it, show no picture for an SPV2 clip: flash the charm before sending such a story.
Clips run at 15 fps (finds 12) since v1.22, and a loop's last 0.5 s fades into its first frame: no jump at the wrap.
The charm pushes only the 16-row strips that changed (a whole frame after any pause over 250 ms, and every 40).

**Creatures (v1.22).** Library scenes that draw a friendly creature over a chapter's own picture, for acts:
`moonmoth` (window), `hatch` (hearth), `papersprite` (library), `snowbunnies` (snowman), `glowfish` (lake),
`puffling` (stairs), `bellfairies` (bells), `starwhale` (twinkle). Each has a found state (above) and spots.

**More friends (v1.23).** Twelve more, each over its day's picture held still (so the clip stores little more than the
friend): `owlet` (stable), `pixie` (boots), `honeyfrog` (cauldron), `gardensnail` (rose), `spoons` (ginger), `humbugs`
(window), `pony` (knight), `inkling` (parcel), `cuckoo` (clock), `hedgehog` (longnight), `conekins` (tree) and
`tailtrick` (the companion on the hill; no base). Each has a found state and spots. Core only: no firmware change.

**An act's find, opening (v1.21).** An act whose library scene draws a found state (`wands`, and since v1.22 the
creatures below) gets `found: "/c/<id>/a<k>-found.spv"` (1.5 s at 12 fps). On the reveal
the charm plays it once with no dream spiral and holds its last frame until the tap that goes on. No `found`:
the act's picture stays, with the tap burst, as before.

**A game's demo (v1.21).** Before the 3-2-1, a ghost finger acts out the game's move on its empty board (its
backdrop and fixed things, none of its moving pieces): 2.6 s a loop, twice for the first five rounds of that game
(NVS `t<game id>`), then once; a tap after 1.2 s skips to the 3-2-1. `game_demo.cpp` has one per game.

**A walk-through (v1.21).** Settings → Preview opens chapter 1 (it went on from today's before); a tap at a chapter's
end opens the next, round again after the last; Settings → Done leaves Preview for today's chapter or the home world.
Nothing in Preview counts as found.

**Elf mode (v1.21).** `game: duo` is Winter Pairs against the companion: two boards of six cards, turns, a pair
earns another go, a miss passes the turn; who goes first is a coin. The elf knows only cards it has seen turned and
recalls one right with a chance drawn per game from 0.80 to 0.95. A glowing badge shows whose go it is, with both
scores; the result shows both, with stars round the winner. `GameDef.rival` is the elf's score.

**A job's surprises (v1.21).** When a job is done, one of its place's surprises plays, picked at random and never
the same one twice running (NVS `r<place>`: the last pick + 1). Before v1.21 they went in turn.

**A pet that breathes (v1.21).** In a place with `alive`, a rub plays `/snd/fx-purr.wav` (a soft rumble, never a
bark; the core ships it whenever a place has `alive`) unless something is already speaking. While a job rests, a tap
still answers with a burst of stars, and the pet purrs.

**Taps in a story (v1.21).** A tap anywhere counts, the words band included; a wisp under the finger pops and
the tap still counts. A tap on a page before the one that asks turns the page at once; a tap while a find is shown
goes on at once. Three taps stand in for a rub, hold or shake, and a hold counts anywhere on the picture. Once a
chapter is read, a tap anywhere goes home, and after its last page it goes home by itself (when there is a home
world). In a game's or job's place the words band acts as the picture does; the back arrow is the way out. The
charm keeps a tap up to 900 ms old (was 400) and ignores taps for 300 ms after a screen changes (was 500).

### 3a. Finding and linking the charm (v1.2, like AirDrop)

**Finding.** The apps scan for the service UUID above and list every charm in range with its signal
strength, nearest first; a charm this phone has bonded with is connected to automatically. The charm
advertises whenever it is awake. Scan response carries the name `StoryCharm`; the advertising data carries
the service UUID. Apps ask for an ATT MTU of 185 or more (Android: `requestMtu(185)`; iOS negotiates itself);
replies can be longer than 20 bytes.

**Direct link** (the default for every transfer, works anywhere):
1. App writes `link on`.
2. The charm starts its own WPA2 access point: SSID `StoryCharm-XXXX` (XXXX = the last 4 hex digits of its
   Wi-Fi MAC), a new random 16-character password each time, IP `192.168.4.1`, the HTTP API on port 80
   (`firmware/StoryPin/net.cpp`) with a new 6-digit PIN. The screen shows "Connecting to the app…".
3. Reply: `ok link {"ssid":"StoryCharm-A1B2","pass":"…","ip":"192.168.4.1","pin":"123456"}` (one notify).
   The password and PIN never appear on the screen or in advertising; they only travel over the encrypted link.
4. The app joins that network itself (iOS `NEHotspotConfiguration(ssid:passphrase:isWEP:false)` with
   `joinOnce = true`; Android `WifiNetworkSpecifier` + `ConnectivityManager.requestNetwork`, then all charm
   HTTP is bound to that `Network` so the phone keeps its own internet). If the join fails or is not
   allowed, the app shows the SSID and a Copy-password button for the parent to join in Settings.
5. App sends as today (the HTTP API is unchanged), then writes `link off`. The charm also closes the link by
   itself after 2 minutes without a request, or when the screen goes dark.

**Home Wi-Fi** (optional, faster at home):
- `wifi set <ssid><TAB><password>`: stored on the charm (NVS). Reply `ok wifi` or `err wifi <reason>`.
  The charm tries to join once to check, then returns to idle; reply `err wifi join` if it couldn't.
- `wifi forget` · status gains `"wifi":"none|set"`.
- `update on` (unchanged) joins home Wi-Fi; status carries `ip` + `pin`. With no home Wi-Fi set,
  `update on` replies `err update no-wifi` and the app uses the direct link instead.

The open `StoryPin-Setup` network and its web form are removed (they sent the home password unencrypted).
Settings › Update on the charm keeps working without the app: it joins home Wi-Fi if set; otherwise it
offers the direct link and shows its SSID, password and PIN on screen for a phone without the app.

### 3b. The always-on face and the low battery warning (v1.7)

**Always-on face.** `aod on|off|?` turns it on or off, or asks; replies `ok aod on` / `ok aod off`; kept in NVS
through sleep and restarts; off by default. Status gains `"aod":0|1` (absent on firmware without it, and the apps
then show the switch as unavailable).
- With it on, where the screen would go dark after its idle time, the charm shows the always-on face instead: a
  mostly black picture at low brightness (the panel's own brightness setting), redrawn at most once a second (1 Hz).
  The processor stays awake between redraws on this hardware (light sleep would drop the USB console and needs
  Bluetooth modem sleep, which the build lacks), so the face costs about what a dark screen costs plus the lit
  pixels: it is a burn-in-safe display, not a power saver. It shows the sleeps left (or the door number on a story day) and a small star, and never a caption.
- The face moves a few pixels every minute, so no pixel stays lit in one place (AMOLED burn-in).
- A tap or a press wakes the charm fully, exactly as from dark. BLE stays as it is when dark.
- Below 10% on battery the face gives way to a dark screen by itself, and comes back above 15% or on USB power.
- Hours of face per charge are not measured yet (the power chip has no battery-current reading); timing a
  full charge to empty, unplugged, would give the number.
- Status size: to stay within 180 B with `aod` and `low`, the charm drops fields in this order when it must: `up`,
  then `tc`, then in update mode `uk`/`tk`, and last it shortens the story title. Apps read all of them leniently.

**Low battery.** Below 20% and not on USB power, the charm is low. Status gains `"low":1` (0 or absent otherwise).
- The charm shows a small low-battery mark over the picture band while awake, and on the always-on face.
- The apps warn once per discharge: an in-app line on the battery card and a local notification
  ("The charm's battery is low (18%). Plug it in tonight."). They warn again only after the charm has been on USB
  power or back at 25% or more. The apps learn the level only while connected, so the notification can be late.

### 3c. Deep sleep by itself (v1.8)

Dark for 30 minutes with nothing touching it, the charm goes into deep sleep by itself, as if the small button had
been held 3 s but with no "Good night" screen. Either side button wakes it to the banner.
- Only on battery. On USB power it stays up (dark), so it charges in reach of the app.
- Not while a phone is linked over BLE, a Wi-Fi update or pairing is open, or a sound is playing.
- Not while the always-on face is showing: that is the parent's choice to stay lit. Once the face has given way
  to dark below 10% (§3b), the 30 minutes apply.
- In deep sleep there is no BLE: the app cannot find or wake the charm until a button is pressed.
- The clock is saved first and keeps running; the day's progress is already in NVS.

### 2o. A closer look (v1.10)

In an enclosure (a place with a job), a finger held still on the picture for 0.9 s zooms in 2x on that spot; a drag
moves the view; a quick tap zooms back out, as do leaving the place and 20 s without a touch. While zoomed, a tap
does not count for the job (it zooms back out); a rub does (v1.11). The charm magnifies the frame it has: nothing is stored.

### 2p. The guide (v1.10)

After 6 s with no touch, and 5.5 s after the voice ended (v1.16; it was 2.5 s and talked over a child still reading), sparkles act out the move the scene wants: a star that drops on the spot and rings
(tap), a star sweeping back and forth with a tail (rub), a cluster that jolts side to side (shake). In a hunt it is
at the find point; in an enclosure with a job waiting, at the middle. It stops at the first touch.

### 2q. The dream spiral (v1.10)

Each time a different band clip starts (a new scene, act, place or surprise; not a walk-in clip, and not within
2.5 s of the last one), a two-armed spiral turns over the new picture for 0.9 s, lifting it toward pale lilac and
fading in three steps. Drawn by the charm from a per-pixel angle table built once; nothing stored.

### 2r. After the day's story, the home world (v1.10)

In a story where some place has a job (§2l), the home world is where the child spends the day. So: once today's
chapter is found, a tap on the picture in the done state goes to the home world instead of replaying the find; and
on waking, a day whose chapter is already found opens on the home world. A story with no jobs behaves as before.
A chapter may carry `found_scene:` (a drawn SVG): the picture shown once the thing is found (the gate, open),
in the found clip. It changes nothing in `story.json`.

**v1.20: once a day, then home.** The first open of a day plays today's chapter (as before). Any open after that,
the same day, starts at the home world even when the find is not done; the big star on the home picture glows and
a tap on it opens today's chapter again. NVS `s.seen` holds the day the story was last shown. With no clock, the
story opens every time as before. **v1.25:** on a day whose story is found, the star starts it again from page one
of its first act (the day's act progress is forgotten); on a day still under way it carries on where it was left. **v1.26:**
on a day whose story is found, the star starts the story so far instead (§2ac).

**Home hints.** On the home picture, once the voice is done and 2.5 s pass untouched, a bouncing gold arrow and a
spreading ring take turns on the companion and the workshop (and the star, while today's story waits), 1.7 s each. The
spots follow the core's `home` scene (`homehint.cpp`); the den's tap area is the companion itself, x 110-268.

### 2s. Still scenes (v1.10)

A drawn scene whose `<svg>` carries `data-still="1"` is one picture, not a loop: its clip has a single frame
(a photo repeated 20 times cost 20 times the space). The charm already redraws a one-frame clip at 10 fps with its
live layers on top (sparkles, the guide, tap feedback). A still place gets no walk-in clip: the charm goes straight
there. A still surprise is held 3.2 s, and until its line has been read. An SVG may embed a picture as a `data:`
JPEG `<image>`; nothing may be fetched.

### 2t. Living photos (v1.10)

A still place (§2s) may carry `alive: { x, y, rx, ry, mode, air }`: where the animal is in the picture (240-px
space), `mode` `breathe` (default), `bob` or `glow`, and `air` `none`, `pollen`, `dust`, `water` or `bubbles`.
`story.json` carries it on the place. While that place shows, the charm redraws its one photo every frame:
- a slow camera: zoom 1.03 to 1.06 over 7 s and a few pixels of pan, so the edges never show;
- the body: `breathe` stretches the animal up to ~2.4% from its feet on a 3.4 s breath; `bob` moves it up and
  down about 3 px (flying, swimming); `glow` leaves it still under a pulsing light;
- the air: twelve motes (drifting pollen or dust, glints on water, rising bubbles).
A still surprise in such a story gets the slow camera only. Nothing more is stored. Older firmware shows the
plain photo.

### 2u. Video places and there-and-back loops (v1.10)

The SPV header's fourth u16 is `flags`. Bit 0: in a place, the clip plays forwards then backwards (frames
0..n-1..1), so any short video is a seamless loop twice as long as it is stored. Older firmware ignores it and
loops forwards. A built place's still can be replaced by hand with such a clip made from a real
video (466 x 284, 8 fps, the same round mask, the companion laid on top); no tool for that is included. The air of §2t is still drawn over it.

### 2v. A job in steps, and a video that plays one stretch per move (v1.11)

A place with a job (§2l) may give its moves in order: story format `steps: shake | tap | tap | tap` (2 to 9, each
`tap`, `shake` or `rub`) and `step_words: a | b | c` (one line after each step but the last: what to do next).
`story.json`: `"chore": {…, "how": <the first step>, "need": <the steps>, "steps": [..], "step_words": [..],
"step_voices": [..]}`. The ready lines (`words`, `more_words`) ask for step one. The charm counts one move of
each step's kind, in order; after each but the last it shows that step's line and reads its voice. Every visit
starts at step one. Older firmware reads `how` and `need` only.

**`step_fx` (v1.19): a real noise and a little show for each step, never the voice saying it.** Story format
`step_fx: crunch | crunch | pant | fetch`, one name per step, each one of `crunch` (a biscuit flies in, three
bites, crumbs), `pant` (happy panting, hearts float up), `fetch` (a ball thrown high and caught, sparkles), `whisk`
(a spoon round a bowl, flour whirls) and `cut` (a cutter and a pop, a star cookie rises). The core makes each
sound once at `/snd/fx-<name>.wav` (`34-sfx-steps.js`, synthesised, deterministic); the same names are plain
`sound:` values for a surprise, with `ding` (the oven timer). The charm plays the step's sound in place of the
tap click and draws its show over the picture (`stepfx.cpp`, about 1.5 s, nothing stored) at the top of the
place's `alive` area (the pet's mouth), else the middle. A step's show replaces the generic tap burst, and a shake that
starts one gets no storm swirl over it. After the last step the show and its sound play out first (1.7 s), then
the surprise starts; a story whose last step already makes the catch sound gives that surprise `sound: none`.
Without `step_fx` (older stories, older firmware) the steps click as before. Lines no longer say the noise
("Crunch, crunch", "Ding!", "Honk honk!"): the sound is played instead.

When the place's clip is a video and the job carries `"cuts": [c0, c1, …, cS]` (S steps; rising frame numbers,
added by hand with the video, never written by the app), the video plays once, one stretch per move:
- waiting: frames 0..c0 there and back;
- after step k (k < S): forwards to frame ck, then held there (a move made while it plays is kept);
- after the last step: forwards to the last frame, then the job is done. Its surprise's words, sound and voice
  come over the video (the surprise's own clip is not shown), and the frames cS..end play there and back;
- resting: the place opens on frame cS and plays cS..end there and back. The egg's glow (§2t) is drawn only
  while the job waits at step one.
The SPV's there-and-back flag is off for such a clip. No `cuts` (a photo, a story built by the app): the same
steps and lines over the still, and the surprise plays as in §2l. The all-done surprise of a job finished this
way plays when the child steps out of the place.

### 2w. Pets (v1.12): moods, sad lines, the call, and growing up

Every place with a job (§2l) is a pet: the charm reads its mood from the time the job was last done.
- **Mood**: three hearts while it rests (within `every`); two for the first third of `misses` hours; one until
  `misses` hours (default 36); none after that ("sad"). Never cared for, or no clock: two. Nothing gets worse than
  sad, and one visit puts it right.
- **In its place**: three hearts across the top, filled to the mood; they jump when the job is done. A sad pet's
  picture loses most of its colour and a small rain cloud stands over the animal (`alive` x, y) until the job is done.
- **On a map**: a tile that leads to a happy pet carries a small heart; to a sad one, a small cloud and a blue ring
  instead of the gold one. A tile that leads to an area shows the lowest mood inside it.
- Story format, on a place with a `chore`: `sad: a | b` (lines said in turn, in place of the ready lines, while it is
  sad; each must still say what to do), `call: line` (what a map says for it) and `misses: 6-240` (hours).
  `story.json`: `chore.sad`, `chore.sad_voices` (`/pl/<id>-sad<k>.spa`), `chore.call`, `chore.call_voice`
  (`/pl/<id>-call.spa`), `chore.sad_after` (hours, when given).
- **The call**: walking into a place with no job, the charm looks one and two steps below it for pets down to one
  heart or none that have a `call`; the one that has waited longest has its line shown and read in place of the
  place's own words. Not on the way back out.
- **Growing**: `grows: { into: <place id>, after: N }` and `grown: line` on a pet's place. Once its job has been done
  on `after` different local days and a night has passed (`after: 0`: once it has been done at all; no clock: `after`
  times), the pet has moved into `into`: every way into the old place leads to the new one, from any map, through
  any number of stages. The first arrival there plays `/snd/shing.wav` and a burst, and shows and reads `grown`
  (which should say what to do) in place of the ready line. `story.json`: `chore.grows: {into, after, words, voice}`
  (`/pl/<id>-grown.spa`). A later stage is a place like any other; reach it `from` the stage before with a zone of
  `[0,0,2,2]`. The all-done surprise (§2l) counts a pet at the stage it is at.
- NVS, per story: `c<place>` days cared for at this stage, `d<place>` the last such day, `g<place>` outgrown.
  USB `Gpet sad` leaves every pet alone for two days, `Gpet grow` makes the next stage due, `Gpet new` starts
  every pet over, `Kshot` sends the picture band as it is on screen, half size, as rows of hex RGB565
  between `SHOT w h` and `SHOT END` (tests).

**Start pets over** (until v1.25; v1.26 replaced it with Start over, §2ac). In a story with jobs, Settings → More carried a "Start pets over" pill. A first tap asks
("Sure? Tap again"); a second within 4 s sets every pet to day one: moods, counts, stages (§2w), arrivals and
the job count (§2y), and every job ready (§2l). Chapters are not touched. Done then leads to the home scene.

Older firmware ignores all of it: each stage is still reached through the one before only if its zone is tapped,
so a story for older charms should not use `grows`.

**Gentle pets (v1.13).** A pet with no `sad` lines is never sad: no grey picture, no cloud, no blue ring, whatever
the clock says. Its three hearts show how far today's job has come (none, then one per third of the moves, all
three while it rests), and jump as each fills. This is the default for a child's story; write `sad` lines only on
purpose.

**The way back (v1.16).** In every place the charm draws a round arrow button at the **top centre** of the picture
(centre 233, 40 px; 48 px across; a tap within 40 px of it steps out). Keep the top centre of a place's picture
clear (in the 240-px design space about x 100-140, y 0-42). The small side button also steps out. (v1.13 had it at
the bottom left, 30 px; NN/g found a 5 mm button failed 7-year-olds, and a thumb holding the edge lands there.)

**Tap the words to hear them (v1.16).** The words band is never a control: a tap on it reads the line on show again
(in a place, the last line said there; on a story page, that page). Story pages turn by themselves once their
voice has finished and 1.8 s have passed (at least 3 s on the page), up to the page that asks for an action;
a find's reveal moves on the same way. The small button still goes back a page.

**Kids' screens (v1.16).** Rules for every story's maps, from NN/g, Google's Designing for Kids and Wear OS for kids:
at most **four** things to tap on a map, each at least about 12 x 9 mm (130 x 95 px on the charm), clear of the round edge and of the way back; a tapped tile lights at once (a bright ring, 400 ms, a
click); hints (§2p) wait until 6 s untouched and 5.5 s after the voice ended; the screen stays on 45 s untouched.

**A tap is for the picture that was seen (v1.14).** The charm stamps each tap when the finger lands and drops it if it is
more than 0.4 s old when the charm gets to it, or if it landed before the screen it would act on had been up for
0.5 s (a new place, chapter, mode or panel; a surprise playing over the same place is not a new screen). A press
that flickers within 140 ms is one tap. A second finger landing while one rests on the glass is its own tap, at its
own spot. A tap up to 26 px outside a tile opens the nearest tile. Each tap is logged: `[tap] x= y= age= ok|drop=…`.

### 2x. A deal (v1.12): a place that shows a different hand each visit

`deal: N` (1 to 6) on a place: the places reached `from` it are a deck, and it shows `N` of them at a time. Give
deck place `k` the zone of slot `k mod N`. `story.json` carries `"deal": N` on the place; its `zones` list every
deck place in order, so the first `N` rects are the slots. Each time the child walks in (not on the way back
out of a deck place) the slots lead to the next `N` of the deck; when the deck has been through, it is shuffled
anew. NVS: `k<place>` how many have been dealt. Older firmware shows the first six, always.

### 2y. New arrivals (v1.12): pets that move in as the jobs are done

`arrives: N` (1 to 999) on a pet's place, with `locked: line` and `arrived: line`. `story.json`:
`chore.arrives: {after, locked, locked_voice, words, voice}` (`/pl/<id>-locked.spa`, `/pl/<id>-arrived.spa`).
The charm keeps one count per story, `sstars` in NVS: every job finished adds one. Until the count reaches `after`:
- the tile that leads to the pet is dimmed, with a wrapped present on it (v1.13; a padlock before) and a bar that
  shows how far the count has come;
- a tap on it shows and reads `locked` and goes nowhere;
- the pet has no mood, never calls, and does not count for the all-done surprise (§2l).
Once it has: the first time the child walks into a map one or two steps above it, that map shows and reads
`arrived` with `/snd/shing.wav` and a burst (NVS `w<place>`), and its tile sparkles twice over until its job has
been done once. It never leaves. USB `Gpet star` adds one to the count; `Gpet new` sets it to zero (tests).
Older firmware shows the pet from the start.

### 2z. Animal calls, and files stored once (v1.12)

`sound:` on a surprise may also name an animal call, made by the core like its other sounds (16 kHz, about a
second): `rex`, `threehorn`, `plates`, `longneck`, `armour`, `crest`, `bonehead`, `raptor`, `sailback`, `compy`, `flyer`, `sealizard`, `seaneck`, `mother`, `hatchling`, `youngster`, `bigpurr`, `bull`, `fishlizard`, `seaturtle`, `calf`, and (v1.13) `yip` (the elf, glad: two shakes of sleigh bells; the id is older)
and `hoot` (a soft owl).

A surprise's sound and voice, and a place's voices, whose bytes are already in the pack are not stored again:
`story.json` names the file that holds them (so `fx.<id>.sound` need not be `/fx/<id>.wav`). `/fx/bark.wav`, the
chapters' files and the countdown's are always their own. The charm plays whatever path it is given.

### 3d. Holding to wake (v1.10)

**For the child, one rule (v1.16): press a button and it wakes.** Either side button, one press, from a dark screen
or from deep sleep. Holding either one 3 seconds says "Good night" (deep sleep). **Held on to 7 seconds (v1.17)** a
ring fills under "Keep holding to switch off", then "Bye bye": once the button is let go the power chip cuts every rail (v1.19). From off only the big
button held 2 seconds starts it (the small one is the chip's GPIO and has no power then), and the clock is lost
until the phone sets it. (v1.18 tried a deep-sleep "off" either button could end; it woke by itself.) A wake goes straight to the day:
with `banner: none` there is no start screen and no spoken welcome. The Off button in Settings > More (Advanced)
switches it off the same way, and so does a flat battery. A charger plugged in starts it and it then sleeps while
it charges.

**What counts as a rub (v1.11).** The touch task counts rubs itself, every 8 ms: the first after the finger has slid
24 px, then one more for every 90 px it slides on without lifting (petting back and forth counts each stroke; it
used to count once per touch). Rubs count while zoomed too. Settings > More > Touch sets how easily a touch counts:
Low 36/130 px, Normal 24/90, High 14/56 (NVS `touch`, 1 to 3). In a place with a waiting job, a tap that pops a
wisp still counts for the job. A clock set from the phone on the same day leaves the child where they are.

From deep sleep (by itself, or a key held 3 s), **one press of either key starts the charm** (v1.16; it was a
3-second hold, which showed nothing while held and left the screen black for many seconds after, so a child let go
and it slept again). A star and "Waking up" are on the glass as soon as the panel is up, before the story is read.
A bump in a bag is handled the other way round: woken by a key and then never touched, it goes back to deep sleep
within about a minute. A dark screen wakes the moment a button goes down, and that press does nothing else (it used
to wake on letting go, so a held button opened settings and then said "Good night").
**Off, v1.26.** The 7 s hold and Settings > More > Off no longer use the power chip's off. They use a deep sleep
that **one press of either button** ends (`boardOff`, `offCheck`). A bump in a bag that wakes it sleeps again within
a minute untouched (`napCheck`). It was first a 2-second hold, but nothing shows while a key is held through a
deep-sleep wake, so a child let go early and it slept again. The v1.18 problem (it woke by itself) is gone because
the big button's line is held low in sleep (2026-11-27). The clock keeps running. The power chip's own off is left
for a battery that is truly flat: 3% or less on the gauge **and** under 3.5 V (a gauge that read 0% once at 84% cut
the power), or too weak to start. From there only the big button held 2 s starts it. Two brownouts at start with a
good voltage use the deep sleep instead. **Off by the power chip, v1.27:** the big button held 10 s makes the power chip switch
everything off (AXP2101 reg 0x22 = 0x06: long press acts, as an off; `S` prints it as `pwrkey`); the big button held
2 s starts it. That is the way out of any stuck state, including the ROM's USB download mode (`boot:0x23`), which no
firmware code can leave. Until v1.26 it was a restart (0x07). GOT (2026-12-01): unplugged and held to switch off, the
charm went black for good: the chip's registers read reset cause 0x01 (power-on) with GPIO 0 low (`boot:0x23`).
The restart powered up while the small button was still squeezed, and the ROM read that as "download". An off waits
for a separate press, so that grip no longer lands in download mode. Download mode can't be switched off: the eFuse
that does it is permanent and would end USB flashing, and Wi-Fi updates don't reach the charm at home. **A hold from
a dark screen or a key wake counts (v1.27):** the press wakes it and does nothing else, but held on it reaches Good
night at 3 s, so the power chip's 10 s is never the first answer to "hold to switch off". `install.sh` ends with a
watchdog reset, because the upload's RTS reset sometimes left the chip in download mode.

**A wake comes back to the same place, v1.27.** Every frame notes the screen on show (mode, chapter, place) in RTC
memory (`resume.cpp`). After a deep-sleep wake on the same day, the first open puts it back: a story chapter (at
its act), or the home world and the same room (the pet's den, the Games Room or a game's card, the kitchen, the
Riddle Shelf). A game round is not resumed; its card is. A dark-screen wake (on USB) keeps the room too
(`endBanner`). A new day, a restart, a power-on, a Preview or the story so far start as usual. The first open after
a Start over is always clean (`'s' "clean"`), so the grown-up's look never replaces the chosen start. **Sleep from
Settings** is a tap: it never takes the hold-to-switch-off path (`goodNight(0, false)`); it waits up to 10 s for the
keys to be free, then sleeps. WHY (2026-12-01): Settings > Sleep showed "Bye bye" with no key pressed.

**One hold, a shake is not a hold, a brownout is not "off" (v1.27, 2026-12-01).**
Shaken on battery with no key pressed, the charm went to sleep with no Good night: the start that followed was a
deep-sleep wake, and the only silent deep sleep was the start-up guard "two brownouts in a row -> deep sleep". The
swirl sound and storm at full volume, or a jiggled cell lead, can dip the rail on battery (never on USB). Now:
- a brownout with a good cell (>= 3.5 V) never sleeps: that start caps volume at 60 and brightness at 110; only a
  weak cell or 4 brownouts in a row take the tired-star power-off;
- either key held 3 s is the one hold (Good night, then deep sleep once the keys are let go, 15 s at most); the 7 s
  "Bye bye" tier is gone (the same sleep, nearer the power chip's 10 s off). Settings > More > Off stays;
- a hold counts only while the charm has been still 1 s and no voice or effect plays (`magicHoldOk`); a key held
  through a deep-sleep wake counts for nothing until let go. GOT (same day, the black box): shaken on battery with no
  finger on it, the big key read pressed (gpio3=1) for 3 s and Good night came. The PWRON line is read through a
  BSS138 (§1.3), so on battery a sound surge (or a jolted cap) can look like a press; on USB it never did. Every
  press of 1 s or more is now noted (`[key] pin=3 down Nms, counted Mms`) to tell a finger from a glitch;
- the cable in or out makes the big key's line lie: the box then showed `[key] pin=3 down 26979ms` right after an
  unplug with no shake and no finger, and the power chip saw no press (no 10 s off). So on a USB edge (polled every
  100 ms, `powerVbusNow`) any key reading pressed, or pressed within 2 s, counts for nothing until let go;
- and GPIO 3 lies on battery at other times too (the box: `pin=3 down 25860ms` while only the small key was held,
  so the small key's hold opened Settings instead of Good night). The power chip reads the key on its own pin and has
  never acted on a phantom, so its PWRON edges (INTSTS2 0x49: bit 1 pressed, bit 0 let go; IRQ pin not wired, so
  polled every 20 ms, `powerKeyEdges`) now decide: a big-key hold, the both-keys combo and "a key is still down"
  (`sleepKeyDown`) need the chip to have seen a press and no let-go since. Until a first real press proves the edges
  work (NVS `pwr/edges`), GPIO 3 rules as before. Short presses still read GPIO 3 alone. At sleep, a GPIO 3 that reads
  high is not armed as a wake (it would wake at once): the small key wakes it, and a quiet 30 s timer looks again
  before the panel starts (`sleepRecheckDue`, nothing shown or noted); the box notes `big=armed` or `big=phantom`;
- the black box (`blackbox.cpp`, NVS namespace `bbox`, 16 lines): every start (reset, wake, on/off source, mV),
  Good night, Off, nap, deep sleep (mV, uptime), brownout and battery level change; `S` prints it oldest first.
Not taken from the review: small key tap-only, wake on the big key only, Settings off the both-keys hold.

**Sleep blanks the panel, v1.27.** Before any deep sleep (Good night, Off, the nap) the frame is painted
black, the panel gets DISPOFF + SLPIN, and its reset line (GPIO 1) is held low through the sleep (`screenSleep`,
`board.cpp`); `boardBegin` lets it go before the panel starts. WHY (2026-12-01): "Bye bye" stayed lit after the
chip was asleep (the log shows the deep sleep 2.8 s after "Bye bye"). The off screens now say "Press a button to
start me". **Keys after a start:** presses count from 1 s after start (was 2.5 s, which felt slow); a key already
down at start still waits for its release.

**Idle, v1.26.** Untouched for 60 s, the screen dims to a quarter (`screenIdleDim`); at 120 s it goes dark, and on
battery it deep-sleeps at the same moment (`napMs` 120 s, checked every 5 s). On USB it stays dark and awake, so it
keeps charging and stays reachable. A line being read counts as busy, so a story that plays itself never dims. A
touch or press brings the full brightness back. (Was: dark at 45 s, deep sleep after 10 dark minutes.)

**Settings are the grown-up's (v1.16): both side buttons held together 3 s** (pressed within 0.6 s of each other). One button held does nothing until 3 s, when it sleeps; while it is held a moon ring fills under the words from 1 s. The day is set from the settings' Day row. (Until v1.15 either button held 1.5 s opened settings, which a child found by accident.) From off (the power chip's shutdown), the big button must be held 2 seconds, the chip's longest.
The power chip starts the charm by itself when a charger is plugged in. If the charm was switched off by hand and
the charger alone started it (no key), it goes to deep sleep and charges there; a press starts it.

**v1.20 (2026-11-27).** Settings from sleep: both keys held while they wake the charm count from the press, so one
3 s hold opens settings even from deep sleep; a white ring fills at the bottom while both are held. Sleep: the big
key's line (GPIO 3) is pulled down in deep sleep, because it drifted high and every sleep ended at once (the nap
never slept). "S" reports the last wake's cause and the wakes since power-on.

### 2aa. Games (v1.15): mini-games built into the charm

A place whose job is `chore: { how: game, game: <name> }` is a game. Its picture is the game's card; its words are
the spoken intro (`words`, `more_words`); a tap on the card starts a round; when the round ends the job is done, so
the place's surprise plays (the well-done card and line). The games are code in the firmware, drawn in the picture
band: a game costs the story no pictures and no sounds. An older charm, or one that does not know the name, treats
the place as a one-tap job.

| `game` | What the child does | Round | Score |
|---|---|---|---|
| `rally` | slides a cushion to bat a spark back to the companion's cushion, which never misses and always aims at the child's (v1.19: a wide cushion, a slow, big spark, a generous edge and a gentle pull toward the spark, for a 1.75" screen) | 35 s | returns made |
| `catch` | slides a basket under falling stars; a gold one counts three | 35 s | stars caught |
| `wall` | bounces a spark off a cushion to light a wall of lanterns; all lit: +5 and a new wall | 35 s | lanterns lit |
| `puff` | points a wand with a finger; its sparks turn snow clouds into smaller ones, then snowflakes | 35 s | 1, 2, 3 by size |
| `echo` | plays back a tune four bells played; it grows by one each time | 45 s | longest tune |
| `stack` | taps to drop a gliding biscuit on a plate; dead centre scores two; six high is served (+3) | 35 s | points |
| `sled` | a toy sled runs down a hill in three lanes: tilt the charm (v1.20: lean left or right of how it was held at the start, level for the middle; it acts only when the lean changes, so a swipe is never undone), swipe left and right or tap a lane to steer, swipe up or tap its own lane to hop (v1.22); stars score, gold three; a snowdrift is a soft bump that slows it | 40 s | stars, hops |
| `trail` | a golden ribbon follows the finger and strings stars into a garland; crossing its own tail ties a bow (+3) and starts a short one | 35 s | stars and bows |
| `sky` | lanterns drift across three heights; a tap low on the screen sends a spark straight up to light one; higher lanterns score more | 35 s | 1, 2, 3 by height |
| `harp` | snowflakes fall down three lanes to three chime pads; a tap as one lands plays the next note of a tune; a missed note still plays softly | 35 s | 2 on time, 1 near |
| `pairs` | six cards, three pairs of winter pictures; tap two to turn them; a non-pair turns back after 1 s; a new set deals when all are found | 45 s | pairs found |

| `breeze` | (v1.24) a wish-seed floats over a flower; the child's breath on the charm, or a finger held low, lifts it; a lean or the finger steers it through rings: sides 1, the high middle 3, a rainbow ring 5; two misses widen the rings; the mic is on only for the round | 35 s | points |
| `globe` | (v1.24) a snow globe: a shake, a rub or three taps on the fog swirls up 3 or 4 charms; tap them before the snow settles (6.5 s, 8.5 s after a missed swirl): star 1, bell 3, comet 5, all of a swirl +3 | 35 s | points |
| `peek` | (v1.24) four hiding spots; a friend peeks out of one (sometimes two); tap it: 1, 2 within 0.7 s, 3 for the elf's gold peek; an empty spot rustles; peeks shorten on a streak (2.2 s to 1.25 s), and after two missed last 2.4 s with a gold halo | 35 s | points |

A long story (v1.17) can open two games on the first day of play and one more each day after (`arrives: day N`),
three to a Games Room page with a "More games" door as the fourth tile.

**`looks` (v1.20): a new look each day.** Each day a game has been open (day 0 is the day it opened) it shows the
next of four looks, round and round: look 0 is the game as it opened; looks 1-3 each paint a new sky behind it (a
moon, the northern lights, a ringed planet, at the rim, clear of the play) and add one new thing to the game itself:

| `game` | look 1 | look 2 | look 3 |
|---|---|---|---|
| `catch` | a rainbow comet (5) | presents (2) | a shower: two at a time |
| `stack` | pancakes | slices of cake | jam biscuits |
| `rally` | the spark changes colour each hit | three bubbles to pop (+1) | a gold star to hit (+3) |
| `sled` | presents (+2) | gold hoops to hop through (+2) | a rare rainbow star (+5) |
| `echo` | tiny high bells | big low bells | new bells on a five-note scale |
| `pairs` | six new pictures | old and new, mixed | the other mix |
| `sky` | rainbow lanterns | a gold lantern (5) | a little firework from each lit |
| `harp` | a new tune | another | another |
| `trail` | a rainbow ribbon | icy, to snowflakes | pink, to hearts |
| `wall` | rainbow lanterns | hung in an arch | three gold lanterns (3) |
| `puff` | pink morning clouds | a rainbow cloud (+2, bursts into colours) | three sparks at once |

A game place may carry `looks:` (exactly three lines, `|`-separated): what is new on looks 1-3. On a day with a new
look the card says that line (voiced `/pl/<id>-look<k>.spa`; story.json `chore.looks`, `chore.looks_voices`) in
place of its ready lines. Tests: `Qlook N` forces look N on every game, `Qlook -1` the day's own again.

**The rules every game keeps** (a child plays these; see the story's own rules): no "game over" and no lives; nothing
is hurt, hit or broken; a miss costs nothing but the point; a round always ends on the clock with the score and
the best so far (kept per place, NVS `b<place>`, also when a game is left early). `echo`: a wrong bell still rings, the
right one shows, the tune plays again slower, and after two slips running it is one note shorter.

**On the charm.** A round opens with three soft beats (3, 2, 1). The score is at the top with the time left under
it. The way back is a small arrow at the left edge (50, 150 px), not the usual corner, because a finger sliding a
cushion lands there; a side button also leaves. A cushion (paddle, basket) glides to the finger's column from a touch at any
height (v1.21), with a little gain (1.25× about the centre) so a small hand need not reach the rim. Moving it by the
slide instead was tried and dropped: the cushion hit the wall before the finger, the two drifted apart and the finger had to lift.
It sits under the finger within a frame (a glide of dt × 16 trailed a quick swipe by 80 px). Star Sled's tilt (v1.21):
a lean of 0.15 g (about 9°) moves a lane; easing back to half the lean, or under 0.08 g, is the middle, and where
the hand eases back to becomes the new level. Swipes made during a game never come back later as rubs.
The touch chip loses a light finger for 0.5–2 s and finds it again only on a firmer press (measured 2026-11-28; it
has no documented sensitivity setting), so a finger the chip loses is followed 0.4 s more (it flickers), and only then does the cushion drift toward the
spark or the lowest star, at most 160 px/s. Following the finger is capped at 900 px/s, so the cushion never jumps. At the end the words band shows the score ("14! That is a new best!").
A game is never a duty: it is not counted for the all-done surprise, has no hearts and brings no arrival closer.

**`arrives: day N`** (on any job's place, with `locked:` and `arrived:` as in §2y): the place is a wrapped present
until the Nth different day the child has played (day 1 is the first). The present shows one small moon for each
sleep still to come (three at most). The count only goes up; with no clock it stands still at two days at least, so
a charm that lost its date never shuts a game already played.

story.json: `chore.game: "<name>"` beside `how: "tap", need: 1, every: 1`; `chore.arrives: { day: N, locked, locked_voice, words, voice }`.
Tests over USB: `Qgame <name>` starts one where the charm is; `Qfinger x,y` holds a finger there (`y` 999: the
game plays itself); `Qfinger off`; `Gpet day` is tomorrow.

**Round luck, v1.26.** Each round draws its own luck (0.6 to 1.6, logged as `[game] luck=`), which scales how often
the bonuses come: Star Catch's gold stars, Lantern Sparks' gold lanterns and uneven sky, Peek-a-Puff's gold peeks,
Star Sled's gold stars, Wish Breeze's 5-point rings, Star Globe's bells and comets. Biscuit Stack gains golden
biscuits (+2) and Snow Chimes golden flakes (+2). WHY: a child who catches everything scored the same top mark every
round; now a best score is something to chase.

**Game help, v1.26.** Settings > More carries a "Game help: off/on" pill, **off by default** (NVS `help`). On, it
is the help v1.21 gave everyone: in Star Catch, Spark Rally and Lantern Wall the paddle drifts to the ball while the
finger is lost (`gAssist`), and Spark Rally also pulls it a little toward a falling spark. Off, the paddle moves only
with the finger. WHY off: touch is fixed (2026-11), and a paddle that moves itself reads as the charm playing by
itself. The no-fail rules are not part of it and stay on: the generous edges, Snow Chimes' wider windows after misses,
Wish Breeze's widening rings, no game over.

### 2ab. The cooking class (v1.25): a recipe a day, cooked by hand

A place whose job is `{ how: game, game: cook }` is a kitchen. A tap on its card starts a **calm game** (a
`GameDef` with `calm`): no demo, no 3-2-1, no clock, no score. It ends when the dish is served, and then the job
is done as any game's is (§2l, §2y). Story format, on that place:

```
chore: { how: game, game: cook }
cook: cookies | pancakes | cocoa | pizza | cupcakes | ginger | biscuits
cook_words: <ready> | <step 1> | … | <step n> | <done> | <ready> | …
```

`cook` names the recipes, one a day in that order. Each recipe is in the firmware (`cook_recipes.cpp`), and so are
its steps; the core's `RECIPES` table in `12-validate.js` must say the same counts (a test reads both).
`cook_words` holds, for each recipe in turn, its ready line, one line per step, then its done line. A line the same
as another is one recording (§2z), so a story makes each card line its step one too.

| recipe | steps (the move) |
|---|---|
| cookies | add, stir, roll, cut, bake, top (sprinkles) |
| pancakes | add, stir, pour, flip, trace (syrup), top (blueberries) |
| cocoa | add, stir, heat, pour, top (marshmallows) |
| pizza | add, stir, roll, trace (sauce), top (cheese, peppers, olives), bake |
| cupcakes | add, stir, pour, bake, top (icing), top (a cherry) |
| ginger | add, stir, roll, cut, bake, top (buttons) |
| biscuits | add, stir, roll, cut, bake |

The moves: **add** tap each of three ingredients and it arcs into the bowl; **stir** circle a finger round the
bowl (2.5 turns); **roll** slide the rolling pin side to side; **cut** tap the dough three times; **bake** tap the
oven, then 4.5 s of timer and glow; **pour** and **heat** press and hold; **flip** flick up (twice); **trace** draw
on the food; **top** tap the food to drop toppings. A shake or a tap always moves a step on too, so no step can
stall the child. After 5.5 s with no touch a ghost finger acts out the move. Each step answers every touch at once,
ends with a chime and a hop from the elf, and lights five stars at the bottom as it fills.

`story.json`: `"chore": {…, "game": "cook", "cook": [{"id", "ready", "ready_voice", "steps": [..],
"step_voices": [..], "done", "done_voice"}]}`. The charm cooks the next recipe on each new cooking day (NVS
`k|day`, `k|idx`; with no clock, times done mod n). The card says that recipe's ready line. Once it has been
served today it says the done line instead, and says nothing for 20 s after the finale has said it. Tests: `Qcook N`
cooks recipe N from then on; `Qcook -1` goes back to the day's own. Older firmware does not know `cook` and treats
the place as a one-tap job (§2aa).

**v1.26 (2026-12-01): each day its own moves.** New steps, each with a tap and a
shake that always help, so none can stall: SIFT (slide or shake the sieve; flour snows into the bowl), KNEAD (push
the dough back and forth; it smooths), WHISK (swish fast; it froths), BLOW (blow on the cocoa through the mic, or
tap; the steam bends and fades). An egg takes two taps: a crack, then it splits over the bowl. Pizza tosses its
dough with the FLIP flick. Cupcakes frost all three, then add a cherry to each, in one six-tap TOP. The days:
cookies ADD SIFT ROLL CUT BAKE TOP; pancakes ADD WHISK POUR FLIP TRACE TOP; cocoa ADD HEAT POUR TOP BLOW; pizza ADD
KNEAD FLIP TRACE TOP BAKE; cupcakes ADD SIFT WHISK POUR BAKE TOP; gingerbread ADD STIR ROLL CUT BAKE TOP; biscuits
ADD KNEAD ROLL CUT BAKE (the step counts are unchanged). The elf wears a chef's hat, watches the food, and swings a
lantern harder as a step fills. The oven glows, the food rises, and the tray comes out in a puff of steam. At the
end the fairy lights twinkle, and a tap on the dish gives a crunch. Older firmware would say the new lines over
its old steps, so flash the firmware and the story together.

### 2ac. The story so far and Start over (v1.26, v1.27)

**The story so far.** On a day whose story is found, the big star on the home picture plays the whole story from
the first open chapter, one chapter after another up to today's (a pinned day counts as today), then goes home as
the day left it. It runs with `preview` on, so nothing it shows is saved: today's act and finds stay as they were,
and each chapter starts at its first act (`actRestore` keeps none in a walk-through). Pages turn by themselves as in
a story. The big button goes on: the next page, past a find on its ask page (as if it were done), and from a
chapter's end to the next chapter. The small button goes back a page, then into the act before, then to the chapter
before; back from the very first page goes home. A chapter that is not open (`when.after` or `when.event` not met)
is skipped. Settings' Preview is unchanged (every chapter, in list order). Tests: `Bkey big`, `Bkey small` press
a side button.

**Back a day (v1.26).** On the first page of a story's first act, the small button (or the back arrow) opens the
open chapter before it, played for real: its finds count and it is marked found. When it ends it goes on to the next
day's chapter, up to today's, then home. On the first chapter, back goes home as before. WHY: after a start-over on
a later day, the first chapter (the letter) was never seen.

**Start over.** Settings → More carries "Start over" in every story (it replaces "Start pets over", §2w). A first tap
asks ("Sure? Tap again"); a second within 4 s clears all progress, exactly as the USB `Gstart` does: every find,
pet, job, game day and dish (the story store), the act, the pinned day and the door day. Settings stay. The charm
then restarts, and the day's first open plays today's story from page one.

**Start over, v1.27: a choice.** The pill no longer asks "Sure? Tap again". It opens a screen with three big pills
(`startover.cpp`): **Today's story** (as above), **From the top**, and **Cancel** (back to More). Picking one is the
confirm. Both choices clear everything the same way. With From the top, `'s' "top"` is set beside `"fresh"`, and the child's
first open walks the story from the first open chapter, one chapter after another as in the story so far (preview,
nothing saved), up to the chapter before today's. Today's chapter then plays **for real**: its finds count and it
is marked found (`retellToToday`, `walk.cpp`). The grown-up's open right after the restart shows day 1 and does not
use the flag up; the child's first open does. If today's chapter is the first open one, it just plays. Back from day 1's
first page goes home, as in the story so far. WHY: a replay often wants the whole story up to today's, not
today's alone.

### 2ad. A guest at home (v1.27)

The `## Home` section may name a guest companion: `guest: sunny` (or `elf`; never the story's own companion) and
`guest_words:` (its home line; else the home's words). The core renders `/pl/home-guest.spv` with that companion and
`/pl/home-guest.spa`, and story.json's home place gets `"guest": {clip, words, voice, companion}`. The charm
(`guest.cpp`) picks, from the date, whether the guest walks the home world today (about 4 days in 10, the same all
day; a mixing hash, since a plain multiply nearly alternated) and swaps the home's clip, words and voice. On a guest
day the walk-in clips out of home are skipped (they show the own companion walking): a tap goes straight in.
A picture's companion may name its friend: `<g data-char="companion" data-who="sunny" .../>` draws that one whatever
the story's companion is.

## 4. The core ↔ app bridge (core implements; the apps host it)

The core is plain JavaScript in `apps/core/dist/` (`index.html` + `charm-core.js`, no network, no CDN). The app
loads it in a hidden WebView (WKWebView / Android WebView) and talks through one message channel.

App → core: call `window.charmCore.<method>(json)`:
- `validate({story})` → resolves `{ok, errors:[{line,msg}], warnings:[…], plan:{chapters, places, fx, lines, frames, bytes}}`
- `build({story, voice: true|false})` → starts a build; progress and output arrive as messages.
- `voiceResult({id, sampleRate, pcm16})` (base64 little-endian PCM16 mono) answers a `voice` request.
  `voiceResult({id, error})` says that line could not be voiced: it stays silent and the build carries on.
  The `done` message then lists those lines: `{"type":"done","pack":{…},"silent":["c/c01/v2", …]}`.
- `cancel()`.

Core → app: `window.charmNative.post(JSON string)`; the app provides it as
`webkit.messageHandlers.charm.postMessage(s)` (iOS) or a `@JavascriptInterface` named `CharmNative.post(s)`
(Android). The core detects which is present. Messages:
- `{"type":"progress","phase":"validate|render|voice|pack","done":12,"total":340}`
- `{"type":"voice","id":"c/c01/v0","text":"...","voice":"bm_george"}` (`voice` is per line: the narrator, or a cast member's voice): the app synthesises (sherpa-onnx Kokoro,
  any sample rate) and answers with `voiceResult`. The core resamples, normalises and encodes SPA.
- `{"type":"file","path":"/c/c01/scene.spv","b64":"..."}`: the app writes it into the build folder.
- `{"type":"done","pack":{"format":1,"name":"...","full":true,"files":[{"path","sha1","size"}]}}`
- `{"type":"error","message":"..."}`

The app then sends the build folder to the charm exactly as `firmware/push.py` does (manifest diff, files,
deletions only for a full pack, `/manifest.txt` last, then the clock). The HTTP API is in
`firmware/StoryPin/net.cpp` and `firmware/tools/mock_charm.py`.

For tests on the Mac, `apps/core/cli.mjs build <story.md> --out <dir>` runs the same core in headless Chrome
and gets voices from the Kokoro service at `http://127.0.0.1:8880/v1/audio/speech`.
