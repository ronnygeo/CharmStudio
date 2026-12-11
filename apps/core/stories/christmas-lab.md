---
charm: 1
title: The Christmas Lab
narrator: bm_george
companion: elf
child: Sam
banner: The Christmas Lab
countdown: off
music: on
---

<!-- Christmas science and math: one idea per chapter, acted out by its move. -->

## Chapter: The Six-Armed Snowflake
when: 2026-11-01
scene: |
  ```svg
  <svg viewBox="0 0 240 146"><rect width="240" height="146" fill="#15204a"/><g stroke="#e6f4ff" stroke-width="4" stroke-linecap="round" fill="none"><path d="M120 50V122M89 68L151 104M89 104L151 68"/><path stroke-width="2.5" d="M111 55L120 64L129 55M111 117L120 108L129 117M90 79L102 76L99 63M150 93L138 96L141 109M99 109L102 96L90 93M141 63L138 76L150 79"/></g><circle cx="120" cy="86" r="6" fill="#e6f4ff"/><g fill="#ffffff" data-anim="twinkle"><circle cx="30" cy="40" r="2"/><circle cx="52" cy="116" r="2.5"/><circle cx="200" cy="34" r="1.8"/><circle cx="212" cy="108" r="2.2"/><circle cx="180" cy="130" r="1.5"/></g></svg>
  ```
find: { x: 120, y: 86, taps: 6 }
letter: "The Six-Armed Snowflake."
pages:
- "Hello, {n}! I'm Nutmeg. Welcome to my lab!"
- "Snow is made of ice, and it grows six arms."
- "Tap six times, once for each arm. Count with me!"
found: "Six arms! Snowflakes love the number six."
sound: musicbox:0

## Chapter: The Frosty Window
when: after: c01
scene: window
find: { x: 120, y: 100, taps: 3, how: rub }
letter: "The Frosty Window."
pages:
- "Frost is water from the air that froze on glass."
- "Rubbing makes heat, and heat melts ice."
- "Rub three times to melt a peephole!"
found: "Three rubs made it warm. The ice became water!"
sound: chimes

## Chapter: The Falling Baubles
when: after: c02
scene: |
  ```svg
  <svg viewBox="0 0 240 146"><rect width="240" height="146" fill="#2a1c3c"/><rect y="124" width="240" height="22" fill="#4a3423"/><g fill="#1f6a3f"><path d="M120 44L150 76H90Z"/><path d="M120 60L164 102H76Z"/><path d="M120 80L176 122H64Z"/></g><rect x="112" y="120" width="16" height="10" fill="#6b4520"/><g data-anim="pulse"><circle cx="112" cy="68" r="7" fill="#e74c3c"/></g><circle cx="134" cy="90" r="7" fill="#f1c40f"/><circle cx="102" cy="94" r="7" fill="#4aa3e8"/><circle cx="90" cy="115" r="7" fill="#f08ab0"/><circle cx="150" cy="113" r="7" fill="#f29b3a"/></svg>
  ```
found_scene: |
  ```svg
  <svg viewBox="0 0 240 146"><rect width="240" height="146" fill="#2a1c3c"/><rect y="124" width="240" height="22" fill="#4a3423"/><g fill="#1f6a3f"><path d="M120 44L150 76H90Z"/><path d="M120 60L164 102H76Z"/><path d="M120 80L176 122H64Z"/></g><rect x="112" y="120" width="16" height="10" fill="#6b4520"/><circle cx="112" cy="68" r="7" fill="#e74c3c"/><circle cx="134" cy="90" r="7" fill="#f1c40f"/><circle cx="102" cy="94" r="7" fill="#4aa3e8"/><circle cx="46" cy="124" r="7" fill="#f08ab0"/><circle cx="196" cy="124" r="7" fill="#f29b3a"/></svg>
  ```
find: { x: 120, y: 86, taps: 1, how: shake }
letter: "The Falling Baubles."
pages:
- "Count the shiny baubles. I can see five!"
- "Gravity pulls things down toward the ground."
- "Two are loose. Give the charm a gentle shake!"
found: "Five take away two leaves three. You did it!"
sound: musicbox:1

## Chapter: The Bell Pattern
when: after: c03
scene: bells
find: { x: 102, y: 94, taps: 1, how: rhythm, beats: 0 400 1000 }
letter: "The Bell Pattern."
pages:
- "A bell shakes the air, and your ears catch it."
- "A pattern has an order. Listen closely!"
- "Tap the bell back: quick, quick, then slower."
found: "You copied the pattern. Your ears did great!"
sound: musicbox:2

## Chapter: The Triangle of Stars
when: after: c04
scene: longnight
find: { x: 120, y: 50, taps: 1, how: trace, path: 120 50 170 112 70 112 120 50 }
letter: "The Triangle of Stars."
pages:
- "Stars are suns that are very, very far away."
- "A triangle has three sides and three corners."
- "Slide from star to star to draw all three sides."
found: "A triangle! It looks like the top of a tree."
sound: chimes

## Chapter: Cocoa Science
when: after: c05
scene: hearth
find: { x: 120, y: 100, taps: 1, how: blow }
letter: "Cocoa Science."
pages:
- "Your cocoa is too hot to sip just yet."
- "Moving air carries heat away from it."
- "Blow gently to cool it. Taps work too!"
found: "Just right! Merry Christmas, scientist {n}."
sound: fireworks

### Act: Make a Guess
scene: |
  ```svg
  <svg viewBox="0 0 240 146"><rect width="240" height="146" fill="#33241a"/><rect y="122" width="240" height="24" fill="#6b4a30"/><rect x="36" y="100" width="64" height="22" rx="8" fill="#e9dcc3"/><ellipse cx="68" cy="102" rx="28" ry="5" fill="#6e3f28"/><rect x="160" y="70" width="28" height="52" rx="7" fill="#7fa8e0"/><ellipse cx="174" cy="73" rx="11" ry="3" fill="#6e3f28"/><g stroke="#fff" stroke-opacity=".6" stroke-width="3" fill="none" stroke-linecap="round" data-anim="bob"><path d="M56 90q-6-9 0-17M74 92q6-10 0-19M174 61q-5-8 0-15"/></g></svg>
  ```
pages:
- "A wide bowl and a tall cup hold the same cocoa."
- "Which one will cool first? Tap your guess!"
find: { x: 68, y: 108, taps: 1, how: choice, x2: 174, y2: 94 }
reveal: "Great guess! The wide one cools first. More air!"
reveal2: "Let's test it! The wide one cools first. More air!"

## Home
scene: home
words: "Tap the workshop to visit the Cookie Lab!"

## Place: The Workshop
id: workshop
from: home
zone: [190,120,466,284]
scene: workshop
words: "Tap a bottom room for the Cookie Lab!"

## Place: Cookie Lab
id: kitchen
from: workshop
zone: [83,142,383,284]
scene: kitchen
words: "It's cookie lab day! Tap each one into the bowl."
chore: { how: game, game: cook }
cook: cookies | cocoa
cook_words: "It's cookie lab day! Tap each one into the bowl. | Three things go in. Count them: one, two, three! | Shake to sift. Sifting mixes air into the flour. | Roll it flat! Even dough bakes evenly. | Tap to cut three stars. Each one has five points! | Tap the oven! Heat changes soft dough to cookies. | Add six sprinkles. That's two for each star! | Three stars and six sprinkles. Great math! | It's cocoa lab day! Tap each one into the pot. | Milk, cocoa and sugar. That's three things! | Hold the pot. Warmth helps the cocoa mix in. | Press and hold. Watch the mug fill to the top. | Five marshmallows! They're light, so they float. | Blow gently. Moving air carries heat away. | Warm cocoa, made with science. Well done!"
