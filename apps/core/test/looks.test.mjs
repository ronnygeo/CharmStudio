import test from "node:test";
import assert from "node:assert/strict";
import { lib, TODAY, plain, mini, ch } from "./core.mjs";

// §2aa looks: a game says what is new on each of its next three days; each line is voiced and reaches story.json.
test("looks: three lines on a game, voiced as -look1..3, in the chore; only on a game", () => {
  const place = (chore, extra) => "\n## Place: Star Catch\nid: g-catch\nfrom: home\nzone: [0,120,190,284]\nscene: hall\nwords: Star Catch! Slide to move the basket.\nchore: " + chore + "\n" + extra;
  const game = "{ how: game, game: catch }";
  const three = "looks: A rainbow comet today. | Presents today. | A star shower today.\n";
  const ok = lib.checkStory(mini(ch() + place(game, three)), { today: TODAY });
  assert.deepEqual(plain(ok.errors), []);
  const c = JSON.parse(lib.storyJson(ok.story, () => true, "2026-11-17T09:00:00-05:00")).places.find(p => p.id === "g-catch").chore;
  assert.deepEqual(c.looks, ["A rainbow comet today.", "Presents today.", "A star shower today."]);
  assert.deepEqual(c.looks_voices, ["/pl/g-catch-look1.spa", "/pl/g-catch-look2.spa", "/pl/g-catch-look3.spa"]);
  const said = lib.jobsFor(ok.story, true).filter(j => /-look\d\.spa$/.test(j.path || "")).map(j => j.path).sort();
  assert.deepEqual(plain(said), ["/pl/g-catch-look1.spa", "/pl/g-catch-look2.spa", "/pl/g-catch-look3.spa"]);
  const errs = s => plain(lib.checkStory(mini(ch() + s), { today: TODAY }).errors).map(e => e.message || e.msg || String(e)).join(" ");
  assert.match(errs(place(game, "looks: One. | Two.\n")), /looks needs 3 lines/);
  assert.match(errs(place("{ how: tap, need: 3, every: 60 }", three)), /looks needs chore: \{ how: game/);
  const none = JSON.parse(lib.storyJson(lib.checkStory(mini(ch() + place(game, "")), { today: TODAY }).story, () => true, "2026-11-17T09:00:00-05:00")).places.find(p => p.id === "g-catch").chore;
  assert.ok(!("looks" in none), "no looks: the card says its own words every day");
});
