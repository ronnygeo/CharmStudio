import test from "node:test";
import assert from "node:assert/strict";
import { lib, TODAY, plain, mini, ch } from "./core.mjs";

// §2n v1.24: trace, tilt, rhythm, blow and choice reach story.json, each counted once, with their own shapes.
const errsOf = md => plain(lib.checkStory(md, { today: TODAY }).errors).map(e => e.message || e.msg || String(e)).join(" ");
const jsonOf = md => JSON.parse(lib.storyJson(lib.checkStory(md, { today: TODAY }).story, () => true, "2026-11-17T09:00:00-05:00"));
const chap = f => mini(ch("find: " + f + "\n"));
const act = (f, extra = "") => mini(ch("find: { x: 120, y: 90 }\n") + `\n### Act: Pick\nscene: cave\npages:\n- Pick one!\nfind: ${f}\nreveal: The left one!\n${extra}`);

test("finds more: trace, tilt, rhythm and blow reach story.json with taps 1", () => {
  const t = jsonOf(chap("{ x: 60, y: 100, taps: 3, how: trace, path: 60 100 120 70 180 100 }")).chapters[0].find;
  assert.deepEqual([t.how, t.taps, t.path], ["trace", 1, [[60, 100], [120, 70], [180, 100]]]);
  const l = jsonOf(chap("{ x: 60, y: 100, how: tilt, to: 180 100 }")).chapters[0].find;
  assert.deepEqual([l.how, l.taps, l.to], ["tilt", 1, [180, 100]]);
  const r = jsonOf(chap("{ x: 120, y: 80, how: rhythm, beats: 0 450 1100 }")).chapters[0].find;
  assert.deepEqual([r.how, r.beats], ["rhythm", [0, 450, 1100]]);
  assert.equal(jsonOf(chap("{ x: 120, y: 80, how: blow }")).chapters[0].find.how, "blow");
});

test("finds more: each kind refuses a shape the charm cannot play", () => {
  assert.match(errsOf(chap("{ x: 60, y: 100, how: trace, path: 60 100 }")), /3 or 4 points/);
  assert.match(errsOf(chap("{ x: 60, y: 100, how: trace, path: 60 100 120 70 300 100 }")), /inside the picture/);
  assert.match(errsOf(chap("{ x: 60, y: 100, how: trace, path: 60 100 70 100 180 100 }")), /20 or more apart/);
  assert.match(errsOf(chap("{ x: 60, y: 100, how: tilt }")), /needs to: x y/);
  assert.match(errsOf(chap("{ x: 60, y: 100, how: tilt, to: 70 100 }")), /too near/);
  assert.match(errsOf(chap("{ x: 60, y: 100, how: rhythm, beats: 0 100 }")), /3 or 4 times/);
  assert.match(errsOf(chap("{ x: 60, y: 100, how: rhythm, beats: 0 450 5000 }")), /up to 3000/);
  assert.match(errsOf(chap("{ x: 60, y: 100, how: choice, x2: 180, y2: 100 }")), /choice is for acts/);
});

test("finds more: a choice act has two spots and a reveal for each, said by its own voice", () => {
  const md = act("{ x: 60, y: 100, how: choice, x2: 180, y2: 100 }", "reveal2: The right one!\n");
  assert.equal(errsOf(md), "");
  const a = jsonOf(md).chapters[0].acts[0];
  assert.deepEqual([a.find.how, a.find.x2, a.find.y2, a.reveal, a.reveal2], ["choice", 180, 100, "The left one!", "The right one!"]);
  assert.match(errsOf(act("{ x: 60, y: 100, how: choice, x2: 180, y2: 100 }")), /needs reveal2/);
  assert.match(errsOf(act("{ x: 60, y: 100, how: choice, x2: 90, y2: 100 }", "reveal2: B\n")), /too close/);
});
