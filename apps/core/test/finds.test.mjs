import test from "node:test";
import assert from "node:assert/strict";
import { lib, TODAY, plain, mini, ch } from "./core.mjs";

// §2n v1.20: a find may be held (how: hold) or walked up to (closer: yes, taps only); both reach story.json.
test("finds: hold and closer reach story.json; closer only on taps", () => {
  const json = f => JSON.parse(lib.storyJson(lib.checkStory(mini(ch("find: " + f + "\n")), { today: TODAY }).story, () => true, "2026-11-17T09:00:00-05:00")).chapters[0].find;
  const errs = f => plain(lib.checkStory(mini(ch("find: " + f + "\n")), { today: TODAY }).errors).map(e => e.message || e.msg || String(e)).join(" ");
  assert.equal(errs("{ x: 120, y: 90, taps: 1, how: hold }"), "");
  assert.equal(json("{ x: 120, y: 90, taps: 1, how: hold }").how, "hold");
  assert.equal(json("{ x: 37, y: 108, taps: 4, closer: yes }").closer, true);
  assert.ok(!("closer" in json("{ x: 37, y: 108, taps: 4 }")), "no closer: the picture stays whole");
  assert.match(errs("{ x: 37, y: 108, taps: 4, how: rub, closer: yes }"), /closer is for taps only/);
  assert.match(errs("{ x: 37, y: 108, taps: 4, how: swipe }"), /find how is tap, shake, rub or hold/);
});
