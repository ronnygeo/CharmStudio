import test from "node:test";
import assert from "node:assert/strict";
import { lib, TODAY, plain, mini, ch } from "./core.mjs";

// v1.21: a place with a pet that breathes (`alive`) ships /snd/fx-purr.wav once; a story with none ships no purr.
test("purr: shipped once for a story with an alive pet, never without one", () => {
  const den = (alive) => "\n## Place: Den\nid: den\nfrom: home\nzone: [0,120,190,284]\nscene: hall\nwords: Pip is here.\n" + alive + "chore: { how: tap, need: 3, every: 60 }\n";
  const purrs = s => {
    const ok = lib.checkStory(mini(ch() + s), { today: TODAY });
    assert.deepEqual(plain(ok.errors), []);
    return lib.jobsFor(ok.story, true).filter(j => j.path === "/snd/fx-purr.wav");
  };
  const got = purrs(den("alive: { x: 120, y: 98, rx: 38, ry: 42, mode: breathe, air: none }\n"));
  assert.equal(got.length, 1);
  assert.equal(got[0].sound, "purr");
  assert.equal(purrs(den("")).length, 0);
});
