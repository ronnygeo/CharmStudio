---
charm: 1
title: The Dinosaur Egg
child: Sam
---

## Chapter: A Rumble Under the Workshop
when: 2026-12-05
scene: cave
find: { x: 180, y: 80, taps: 3 }
letter: Nutmeg says: bring a lantern!
pages:
- Something is rumbling under the workshop.
- Pip sniffs. Pip wants to go and look.
- Tap the glowing rock three times!
found: A dinosaur egg! It is warm.
sound: musicbox:2

## Chapter: The Egg Wobbles
when: after: c01
scene: hearth
letter: The egg is wobbling.
pages:
- The egg is wobbling by the fire.
- Crack! Something small is looking out.
found: A baby dinosaur!

## Chapter: A Letter by Reindeer
when: event: letter
scene: stable
letter: A reindeer brings a letter.
pages:
- A reindeer brings a letter from a friend.
found: It says: well done, explorer!
