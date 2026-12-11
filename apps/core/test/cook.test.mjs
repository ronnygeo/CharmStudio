// REF: CONTRACTS §2ab — the cooking class: recipes by id, and for each its ready line, a line per step, its done line.
import test from "node:test";
import fs from "node:fs";
import assert from "node:assert/strict";
import { lib, mini, ch, story, plain, TODAY } from "./core.mjs";

const place = extra => "\n## Home\nscene: home\nwords: Hi.\n\n## Place: Kitchen\nid: k\nfrom: home\nzone: [0,0,200,200]\nscene: cave\nwords: Cook!\n" + extra;
const lines = n => Array.from({ length: n }, (_, k) => "Line " + k + ".").join(" | ");

test("a cooking class names its recipes and gives each its lines, which reach story.json with voices", () => {
  const md = mini(ch() + place("chore: { how: game, game: cook }\ncook: cocoa | biscuits\ncook_words: " + lines(7 + 7) + "\n"));
  const v = lib.checkStory(md, { today: TODAY }); assert.deepEqual(plain(v.errors), []);
  const j = JSON.parse(lib.storyJson(v.story, () => true, "2026-11-30T09:00:00-05:00")), c = j.places.find(p => p.id === "k").chore;
  assert.equal(c.game, "cook");
  assert.deepEqual(c.cook.map(r => r.id), ["cocoa", "biscuits"]);
  assert.equal(c.cook[0].ready, "Line 0."); assert.equal(c.cook[0].steps.length, 5); assert.equal(c.cook[0].done, "Line 6.");
  assert.equal(c.cook[1].ready, "Line 7."); assert.equal(c.cook[1].done, "Line 13.");
  assert.equal(c.cook[0].step_voices.length, 5); assert.ok(c.cook[1].done_voice);
});

test("a cooking class says what is wrong: a recipe the charm lacks, the wrong count of lines, no cook game", () => {
  const bad = x => plain(lib.checkStory(mini(ch() + place(x)), { today: TODAY }).errors).map(e => e.msg).join(" | ");
  assert.match(bad("chore: { how: game, game: cook }\ncook: soup\ncook_words: " + lines(3) + "\n"), /each recipe is one of: cookies, pancakes/);
  assert.match(bad("chore: { how: game, game: cook }\ncook: cookies\ncook_words: " + lines(5) + "\n"), /cook_words needs 8 lines/);
  assert.match(bad("chore: { how: tap, need: 3, every: 60 }\ncook: cookies\ncook_words: " + lines(8) + "\n"), /cook needs chore: \{ how: game, game: cook \}/);
});

test("The Christmas Kitchen cooks seven recipes, a line for every step, and the card's line is step one", () => {
  const v = lib.checkStory(story("christmas-kitchen.md"), { today: TODAY }), k = plain(v.story.places).find(p => p.id === "kitchen");
  const STEPS = { cookies: 6, pancakes: 6, cocoa: 5, pizza: 6, cupcakes: 6, ginger: 6, biscuits: 5 };   // firmware/StoryPin/cook_recipes.cpp
  assert.equal(k.chore.game, "cook");
  assert.deepEqual(k.chore.cook.map(r => r.id), Object.keys(STEPS));
  for (const r of k.chore.cook) { assert.equal(r.steps.length, STEPS[r.id], r.id); assert.equal(r.steps[0], r.ready, r.id); }
  // The charm's own table must say the same: a recipe with a line too few would cook in silence.
  const src = fs.readFileSync(new URL("../../../firmware/StoryPin/cook_recipes.cpp", import.meta.url), "utf8"), fw = {};
  for (const m of src.matchAll(/\{"(\w+)",[\s\S]*?,\s*(\d+),\s*\{(ADD[^}]*)\}/g)) { fw[m[1]] = +m[2]; assert.equal(m[3].split(",").length, +m[2], m[1]); }
  assert.deepEqual(fw, STEPS);
});
