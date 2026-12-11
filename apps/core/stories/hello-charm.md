---
charm: 1
title: Nutmeg's North Pole Tour
narrator: bm_george
companion: elf
child: Sam
banner: Story Charm
countdown: off
---

<!-- A tour of every action the charm knows. Each chapter teaches one, and one small idea with it. -->

## Chapter: The Welcome Letter
when: 2026-11-01
scene: friend
find: { x: 150, y: 124, taps: 3 }
letter: "A letter has arrived for you!"
pages:
- "Hello, {n}! I'm Nutmeg, and this is your story charm."
- "Every chapter hides something. You can find it!"
- "Tap the glowing letter three times. Count with me!"
found: "One, two, three! You've found the first star."
sound: musicbox:0

## Chapter: The Frosty Window
when: after: c01
scene: window
find: { x: 120, y: 124, taps: 3, how: rub }
letter: "The Frosty Window."
pages:
- "Frost has covered the whole window tonight."
- "Rubbing makes warmth. Try it with your hands!"
- "Now rub the glass with your finger to melt it."
found: "The frost melted away, and a star was waiting!"
sound: chimes

## Chapter: The Sleepy Lantern
when: after: c02
scene: cave
find: { x: 180, y: 80, taps: 1, how: hold }
letter: "The Sleepy Lantern."
pages:
- "A lantern is dozing in the dark little cave."
- "Some things need time. We can wait quietly."
- "Press and hold the lantern while you count to three."
found: "It's awake! Waiting patiently worked."
sound: musicbox:1

## Chapter: The Snowy Branches
when: after: c03
scene: forest
find: { x: 120, y: 70, taps: 1, how: shake }
letter: "The Snowy Branches."
pages:
- "A star is stuck high up in the snowy branches."
- "When a branch shakes, things fall down. That's gravity!"
- "Give the charm a gentle shake!"
found: "Down it tumbles, as soft as a snowflake!"
sound: chimes

## Chapter: The Little Door
when: after: c04
scene: library
find: { x: 120, y: 90, taps: 4, closer: yes }
letter: "The Little Door."
pages:
- "There's something tiny between the library books."
- "Looking closely helps us notice small things."
- "Tap four times to walk closer and closer!"
found: "A tiny golden bookmark! What a sharp eye."
sound: musicbox:2

## Chapter: Join the Stars
when: after: c05
scene: longnight
find: { x: 60, y: 60, taps: 1, how: trace, path: 60 60 100 34 140 62 180 36 }
letter: "Join the Stars."
pages:
- "Long ago, people drew pictures between the stars."
- "Those star pictures are called constellations."
- "Slide your finger from star to star, in order."
found: "You drew a zigzag across the whole sky!"
sound: chimes

## Chapter: The Rolling Light
when: after: c06
scene: hall
find: { x: 60, y: 96, taps: 1, how: tilt, to: 190 90 }
letter: "The Rolling Light."
pages:
- "A little ball of light is rolling around the hall."
- "Things roll downhill. Which way is down now?"
- "Tilt the charm to roll the light to the lamp."
found: "It rolled right home. You're a great balancer!"
sound: chimes

## Chapter: The Clock's Song
when: after: c07
scene: clock
find: { x: 120, y: 82, taps: 1, how: rhythm, beats: 0 400 1000 }
letter: "The Clock's Song."
pages:
- "The big clock is humming a pattern to you."
- "A pattern repeats. Listen, and then copy it."
- "Tap the clock face to play the pattern back."
found: "Tick, tick, tock! You copied it perfectly."
sound: musicbox:3

## Chapter: The Birthday Wish
when: after: c08
scene: ginger
find: { x: 120, y: 90, taps: 1, how: blow }
letter: "The Birthday Wish."
pages:
- "Someone has left a candle by the gingerbread house."
- "Your breath is moving air, just like a little wind."
- "Blow softly on the charm. Taps work too!"
found: "Whoosh! Your wish floats up like warm smoke."
sound: whoosh

## Chapter: Two Paths
when: after: c09
scene: lane
find: { x: 120, y: 100, taps: 3 }
letter: "Two Paths."
pages:
- "You've learned every trick. Time to celebrate!"
- "Tap the lantern three times to light the street."
found: "The whole lane is glowing. Well done, {n}!"
sound: fireworks

### Act: Which Way?
scene: forest
pages:
- "The path splits in two. Both ways are good ways."
- "Choosing is part of every adventure. Tap one!"
find: { x: 56, y: 110, taps: 1, how: choice, x2: 172, y2: 104 }
reveal: "The left path has a snow bunny waving at you!"
reveal2: "The right path has a reindeer who says hello!"

## Home
scene: home
words: "Tap Nutmeg, the sky, or the workshop!"
guest: sunny
guest_words: "Sunny is visiting today! Tap the workshop to play."

## Place: The Workshop
id: workshop
from: home
zone: [190,120,466,284]
scene: workshop
words: "Games, Kitchen, Nook, or the Stable?"

## Place: Nutmeg's Nook
id: den
from: workshop
zone: [0,142,233,284]
scene: boots
words: "Nutmeg's tummy is rumbling. Tap for a snack!"
chore: { how: tap, need: 4, every: 60 }
steps: tap | tap | rub | shake
step_fx: crunch | crunch | whisk | ding
step_words: "Yum! One more cookie, please. Tap again. | All full! Now rub to stir some warm cocoa. | Mmm! Shake to ring the supper bell."
rest: "Elves rest too, just like you do. | Sleep helps your brain keep what you learned."

## Place: Game Room
id: games
from: workshop
zone: [0,0,233,142]
scene: hall
words: "Catch, Pairs, Echo, or Snow Puff?"

## Place: Star Catch
id: catch
from: games
zone: [0,0,233,142]
scene: window
words: "Slide the basket to catch the falling stars!"
chore: { how: game, game: catch }

## Place: Matching Pairs
id: pairs
from: games
zone: [233,0,466,142]
scene: library
words: "Turn two cards. Can you remember the matches?"
chore: { how: game, game: pairs }

## Place: Echo Lights
id: echo
from: games
zone: [0,142,233,284]
scene: choir
words: "Watch the lights, then tap them back in order."
chore: { how: game, game: echo }

## Place: Snow Puff
id: puff
from: games
zone: [233,142,466,284]
scene: snowman
words: "Aim with your finger and puff the snow clouds!"
chore: { how: game, game: puff }

## Place: The Stable
id: tower
from: workshop
zone: [233,0,466,142]
scene: stable
words: "Tap the big reindeer to go sledding!"

## Place: Sled Ride
id: sled
from: tower
zone: [120,60,346,240]
scene: snowman
words: "Tilt or tap to steer your sled down the hill!"
chore: { how: game, game: sled }

## Place: Baking Class
id: kitchen
from: workshop
zone: [233,142,466,284]
scene: kitchen
words: "It's star cookie day! Tap each one into the bowl."
chore: { how: game, game: cook }
cook: cookies | cocoa
cook_words: "It's star cookie day! Tap each one into the bowl. | It's star cookie day! Tap each one into the bowl. | Shake to sift the flour, like snow! | Roll it flat! Slide the pin side to side. | Tap the dough three times to cut it! | Tap the oven! Watch it turn gold. | It's sprinkle time! Tap the cookies. | Star cookies! Nutmeg is doing a happy little dance. | It's cocoa day! Tap each one into the pot. | It's cocoa day! Tap each one into the pot. | Hold the pot to warm the milk up slowly. | Press and hold to pour it into the mug! | Drop in five fluffy marshmallows. | Blow gently to cool your cocoa down. | Cozy cocoa! You made it all by yourself."

## Surprise: The Sleigh
id: sleigh
in: home
zone: [0,0,233,120]
scene: sleigh
words: "Look up! The sleigh is out on a test flight."
sound: whoosh

## Surprise: Star Pictures
id: stars
in: home
zone: [0,0,233,120]
scene: twinkle
words: "Look! The stars are joining into a picture."
sound: chimes
