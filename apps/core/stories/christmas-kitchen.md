---
charm: 1
title: The Christmas Kitchen
narrator: bm_george
companion: elf
child: Sam
banner: The Christmas Kitchen
countdown: off
music: on
---

<!-- Learning by cooking: each chapter introduces one idea, then the Baking Class lets the child do it. -->

## Chapter: The Recipe Book
when: 2026-11-01
scene: library
find: { x: 120, y: 90, taps: 3 }
letter: "The Recipe Book."
pages:
- "Hello, {n}! The Christmas kitchen needs a chef."
- "A recipe is a list of steps, done in order."
- "Tap the red book three times to open it!"
found: "The book is open. First you add, then you mix!"
sound: musicbox:0

## Chapter: Warm and Cold
when: after: c01
scene: hearth
find: { x: 120, y: 100, taps: 1, how: hold }
letter: "Warm and Cold."
pages:
- "Butter is hard when cold and soft when it's warm."
- "Heat can change how things look and feel."
- "Hold the fire to warm up the kitchen."
found: "Cozy and warm! The butter's getting soft."
sound: chimes

## Chapter: Three Gingerbread Friends
when: after: c02
scene: |
  ```svg
  <svg viewBox="0 0 240 146"><rect width="240" height="146" fill="#2a1c3c"/><rect x="24" y="116" width="192" height="12" rx="6" fill="#8a8fa8"/><g fill="#c0804a"><circle cx="64" cy="66" r="13"/><rect x="54" y="78" width="20" height="30" rx="8"/><rect x="40" y="80" width="48" height="9" rx="4"/><circle cx="120" cy="60" r="15"/><rect x="108" y="74" width="24" height="36" rx="9"/><rect x="92" y="77" width="56" height="10" rx="5"/><circle cx="176" cy="66" r="13"/><rect x="166" y="78" width="20" height="30" rx="8"/><rect x="152" y="80" width="48" height="9" rx="4"/></g><g fill="#fff3d0"><circle cx="59" cy="64" r="2"/><circle cx="69" cy="64" r="2"/><circle cx="114" cy="58" r="2.4"/><circle cx="126" cy="58" r="2.4"/><circle cx="171" cy="64" r="2"/><circle cx="181" cy="64" r="2"/><circle cx="120" cy="86" r="3"/><circle cx="120" cy="98" r="3"/></g><g fill="#ffd966" data-anim="twinkle"><circle cx="30" cy="30" r="2"/><circle cx="210" cy="24" r="2.5"/><circle cx="150" cy="18" r="1.6"/></g></svg>
  ```
find: { x: 120, y: 100, taps: 3 }
letter: "Three Gingerbread Friends."
pages:
- "Gingerbread gets its zing from a spicy root."
- "How many friends can you count on the tray?"
- "Tap three times, once for each friend!"
found: "Three friends! You counted every single one."
sound: musicbox:1

## Chapter: The Christmas Feast
when: after: c03
scene: eve
find: { x: 120, y: 60, taps: 3, how: rub }
letter: "The Christmas Feast."
pages:
- "Sharing food is a lovely way to say thank you."
- "Cut a cake into four, and four friends can share."
- "Rub the sky to light the Christmas star!"
found: "Merry Christmas, Chef {n}! Time to eat together."
sound: fireworks

## Home
scene: home
words: "Tap the workshop to go to Baking Class!"

## Place: The Workshop
id: workshop
from: home
zone: [190,120,466,284]
scene: workshop
words: "Tap a bottom room for Baking Class!"

## Place: Baking Class
id: kitchen
from: workshop
zone: [83,142,383,284]
scene: kitchen
words: "It's star cookie day! Tap each one into the bowl."
chore: { how: game, game: cook }
cook: cookies | pancakes | cocoa | pizza | cupcakes | ginger | biscuits
cook_words: "It's star cookie day! Tap each one into the bowl. | It's star cookie day! Tap each one into the bowl. | Shake to sift the flour. Sifting adds air! | Roll it flat! Flat dough bakes evenly. | Tap the dough to cut three stars. | Tap the oven! Heat turns dough into cookies. | It's sprinkle time! Tap the cookies. | Star cookies! Three stars, all made by you. | It's pancake day! Tap each one into the bowl. | It's pancake day! Tap each one into the bowl. | Whisk fast to mix in tiny bubbles. | Press and hold to pour the batter. | Flick up to flip! Each side gets a turn. | Draw a syrup shape. What did you make? | Drop five blueberries. Count them as you go! | Pancakes! You counted all the way to five. | It's cocoa day! Tap each one into the pot. | It's cocoa day! Tap each one into the pot. | Hold the pot. Heat helps the cocoa mix in. | Press and hold to fill the mug. | Drop in five marshmallows. Watch them float! | Blow gently. Moving air carries heat away. | Cocoa! Warm, sweet, and just right to sip. | It's pizza day! Tap each one into the bowl. | It's pizza day! Tap each one into the bowl. | Knead it! Pushing makes the dough stretchy. | Toss it! Flick up to spin the dough wide. | Spread the sauce. Draw big round circles. | Tap on the toppings, as many as you like! | Tap the oven! Watch the crust turn golden. | Pizza! Now cut it so everyone gets a slice. | It's cupcake day! Tap each one into the bowl. | It's cupcake day! Tap each one into the bowl. | Shake to sift the flour, light and soft. | Whisk fast until the batter is smooth. | Fill all three cups the same amount. | Tap the oven! Watch the cupcakes rise. | Three swirls of frosting, then three cherries! | Cupcakes! One each for three good friends. | It's gingerbread day! Tap each one in. | It's gingerbread day! Tap each one in. | Stir! Draw big circles around the bowl. | Roll it flat! Slide the pin side to side. | Tap the dough to cut three gingerbread people. | Tap the oven! Smell that warm spice. | Tap to give them buttons. Count each one! | Gingerbread! They're smiling back at you. | It's reindeer biscuit day! Tap each one in. | It's reindeer biscuit day! Tap each one in. | Knead it well. Strong hands make good dough. | Roll it flat, nice and even. | Tap the dough to cut three little carrots. | Tap the oven! Biscuits like to bake slowly. | Reindeer biscuits! The reindeer say thank you."
