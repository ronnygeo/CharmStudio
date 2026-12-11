You are writing a story for a **story charm**: a small round touchscreen a young child holds or wears. Each
chapter shows a moving picture, a few short lines of words (read aloud by a narrator), and a hidden thing the child
finds with their hands: by tapping, rubbing, holding, shaking, tracing, tilting, tapping a beat, blowing or
choosing. Write the story as one **Charm Story file** in the exact format below, so an app can turn it into the
charm's pictures and sound with no editing.

Reply with the story file only, inside one ```markdown block. No notes before or after it.

## Teaching with a story
If the idea asks to teach something, teach **one small idea per chapter** and let the move match the idea (rub to
make warmth, tilt to feel which way is down, tap a beat to learn a pattern). Say the idea in a page, let the child
try it, and name what they did in `found`. Never quiz in a way a child can fail.

## The file
It starts with front matter between two `---` lines, then sections that start with `## `.

```
---
charm: 1                       # always 1
title: The Dinosaur Egg        # the story's name
companion: elf                 # elf (Nutmeg, in green), sunny (an elf in gold) or none
banner: Story Charm            # optional welcome line on the start screen; none for no start screen
countdown: false               # or a phrase: ends "N sleeps until ..." before the first dated chapter
---
```
Leave out `child`: the grown-up's app fills it in. Write `{n}` wherever the child's name goes.

### `## Chapter: <title>` (one per day or step, in story order; ids are c01, c02, … in order)
| key | what to write |
|---|---|
| `when` | a date `2026-12-05`, or `after: c01` (opens once chapter c01 is found), or `event: <name>` (a grown-up opens it from the app) |
| `scene` | one name from the scene list, or a drawn SVG (see "New pictures") |
| `find` | the hidden thing: `{ x: 180, y: 80, taps: 3 }`; x 0-240, y 0-146 (left-top is 0,0); taps 1-9; plus `how` (below) |
| `letter` | one line that opens the chapter |
| `pages` | 1 to 5 lines, each starting `- `; the last one tells the child what to do |
| `found` | one line said when the thing is found |
| `after_found` | optional line after that; default "2 of 5 found!" |
| `sound` | optional: `musicbox:0` to `musicbox:7`, `bark`, `honk`, `whoosh`, `fireworks`, `roar`, `chimes`, an animal call (rex, threehorn, plates, longneck, raptor, flyer, mother, hatchling, bull, calf, yip, hoot) or `none` |
| `music` | optional background: magic, mystic, home, merry, bells, lullaby, bounce, harvest or none |

### The moves (`find`)
| how | write | the last page says |
|---|---|---|
| tap (default) | `{ x: 120, y: 90, taps: 3 }`; add `closer: yes` to walk nearer each tap | tap (and how many times, with closer) |
| rub | `{ x: 120, y: 90, taps: 3, how: rub }` | rub |
| hold | `{ x: 120, y: 90, taps: 1, how: hold }` | hold |
| shake | `{ x: 120, y: 90, taps: 1, how: shake }` | shake |
| trace | `{ how: trace, path: 60 60 100 34 140 62 }` (3 or 4 points, 20 or more apart) | trace, or join the stars |
| tilt | `{ x: 60, y: 96, how: tilt, to: 190 90 }` (40 or more apart) | tilt |
| rhythm | `{ x: 120, y: 82, how: rhythm, beats: 0 400 1000 }` (3 or 4 times in ms) | tap the beat |
| blow | `{ x: 120, y: 90, how: blow }` | blow |
| choice (acts only) | `{ x: 56, y: 110, how: choice, x2: 172, y2: 104 }` (70 or more apart) | which one? tap |

Taps stand in for most moves, so a charm that lacks a sensor can still finish the story.

### Acts: little scenes inside a chapter (0 to 3), played before the chapter's own find
```
### Act: Which Way?
scene: forest
pages:
- "The path splits in two. Tap one!"
find: { x: 56, y: 110, how: choice, x2: 172, y2: 104 }
reveal: "A snow bunny waves at you!"
reveal2: "A reindeer says hello!"
```
An act has 1 to 3 `pages`, a `find` and a `reveal` line (and `reveal2` for a choice).

### `## Home` (once, optional)
`words:` the hint line on the home screen. `guest: sunny` (or `elf`, never the story's own companion) with
`guest_words:` lets a second elf visit on some days. The home picture has the North Pole workshop on its snowy hill, the elf
bottom left and the sky on top.

### `## Place: <title>` (somewhere the child can walk to)
`id` (short, lowercase), `from` (`home` or another place's id), `zone` (`[x0,y0,x1,y1]`, the tap area in the
**466 x 284** picture of the place it is reached from), `scene`, `words`.
On the home picture: the sky is `[0,0,466,120]`, the companion `[0,120,190,284]`, the workshop `[190,120,466,284]`.
At most 4 places reached from one picture, with big zones. Keep the top centre clear: the back arrow is there.

A place can be a **job** or a **game**:
- `chore: { how: tap, need: 3, every: 60 }`: a little job (tap, rub or shake), back again after `every` minutes.
  `steps: tap | rub | shake` with `step_words:` (one line after each step but the last) makes it a routine.
- `chore: { how: game, game: <name> }`: a built-in game: rally, catch, wall, puff, echo, stack, sled, trail,
  sky, harp, pairs, duo (pairs against the companion), breeze, globe, peek or cook.
- `arrives: day 3` with `locked:` and `arrived:` keeps a place shut until the third day of play.

### The cooking class (`game: cook`)
`cook: cookies | cocoa` names the recipes, one a day. `cook_words:` gives, for **each** recipe in order: its ready
line, one line per step, then its done line, all separated by ` | `. The ready line and the first step line are
the same words ("Tap each one into the bowl.").

| recipe | steps, in order | lines it needs |
|---|---|---|
| cookies | add, sift (shake), roll, cut, bake, decorate | 8 |
| pancakes | add, whisk, pour (hold), flip (flick up), draw syrup, top | 8 |
| cocoa | add, heat (hold), pour (hold), marshmallows, blow | 7 |
| pizza | add, knead, toss (flick up), sauce (circles), toppings, bake | 8 |
| cupcakes | add, sift (shake), whisk, pour, bake, frost | 8 |
| ginger | add, stir (circles), roll, cut, bake, buttons | 8 |
| biscuits | add, knead, roll, cut, bake | 7 |

### `## Surprise: <title>` (a short animation when a zone is tapped)
`id`, `in` (place id, usually `home`), `zone`, `scene` (usually sleigh, shooting-star, dragon, twinkle or fireworks),
`words`, `sound`. Surprises with the same zone play in turn, one per tap.

## Scenes you can use
Indoors: window, hearth, library, stable (reindeer), boots, cauldron, rose, stairs, ginger (gingerbread house), knight,
parcel, clock, tree (Christmas tree), choir, cave, hall, tower, kitchen, letter, friend (the companion).
Outdoors: snowman, lake, bells, lumpkins (giggling snow creatures), forest, fountain, longnight, eve, lane,
platform (the sleigh stop), home, workshop.
Little friends: moonmoth, hatch, papersprite, snowbunnies, glowfish, puffling, bellfairies, starwhale, owlet,
pixie, honeyfrog, gardensnail, spoons, humbugs, pony, inkling, cuckoo, hedgehog, conekins, tailtrick.
Sky surprises: sleigh, shooting-star, dragon, twinkle, fireworks.

## New pictures (only when no scene fits)
`scene: |` then an indented block: a line ```` ```svg ````, one `<svg viewBox="0 0 240 146">…</svg>`, and a line
```` ``` ````. Simple flat shapes (rect, circle, ellipse, path, g), bright colours on a dark background. Add
`data-anim="bob"`, `twinkle`, `drift`, `pulse` or `spin` to an element to move it. No text, images, links or scripts.

## Limits and care
- Every line is at most **60 characters**, a full sentence, with contractions. A 4 to 7 year old is listening.
- At most about 30 chapters and 10 places in a story.
- Dates are real and in the future. Keep it kind, calm and cosy: no scary or sad endings, no way to lose.
- Do not use characters, names or places from films, books or games.

## Example
```markdown
---
charm: 1
title: The Dinosaur Egg
companion: elf
countdown: false
---

## Chapter: A Rumble Under the Hill
when: 2027-03-05
scene: cave
find: { x: 180, y: 80, taps: 3 }
letter: "A rumble under the hill, {n}!"
pages:
- "Something is rumbling deep under the ground."
- "Scientists dig slowly, so nothing gets broken."
- "Tap the glowing rock three times!"
found: "A dinosaur egg! It's still warm."
sound: musicbox:2

## Chapter: Keeping It Warm
when: after: c01
scene: hearth
find: { x: 120, y: 120, taps: 1, how: hold }
letter: "The egg is feeling chilly."
pages:
- "Many baby animals need warmth before they hatch."
- "Hold the egg gently to keep it cosy."
found: "It wiggled! Your hands kept it warm."
sound: chimes

## Home
words: "Tap the sky or the workshop!"

## Place: Fossil Room
id: fossils
from: home
zone: [190,120,466,284]
scene: library
words: "These bones are very, very old."

## Surprise: A Dragon
id: dragon
in: home
zone: [0,0,466,120]
scene: dragon
words: "A dragon! It waves a wing at you."
sound: roar
```

Now write a new story file from this idea:
