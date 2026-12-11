// The v1.23 friends: each act scene opens (a found clip), has spots, and the sample stories keep the writing rules.
import test from "node:test";
import assert from "node:assert/strict";
import { lib, story, plain } from "./core.mjs";
const TODAY = new Date("2026-11-30T12:00");
const FRIENDS = ["owlet", "pixie", "honeyfrog", "gardensnail", "spoons", "humbugs", "pony", "inkling", "cuckoo", "hedgehog", "conekins", "tailtrick"];
const mini = (scene, extra = "") => `---\ncharm: 1\ntitle: T\ncompanion: pup\n---\n## Chapter: One\nwhen: 2026-12-05\nscene: cave\nletter: Hi.\npages:\n- A page.\nfound: Yes!\n\n### Act: A\nscene: ${scene}\npages:\n- Tap it!\nfind: { x: 10, y: 140, taps: 1 }\nreveal: Oh!\n${extra}`;

test("every new friend is a scene with a found state: its act gets a 1.5 s found clip and spots", () => {
  for (const n of FRIENDS) {
    const v = lib.checkStory(mini(n), { today: TODAY }); assert.deepEqual(plain(v.errors), [], n);
    const J = plain(lib.jobsFor(v.story, false)), open = J.find(j => j.path === "/c/c01/a1-found.spv");
    assert.ok(open, n + " has a found clip"); assert.equal(open.spec.secs, 1.5); assert.equal(open.spec.fps, 12);
    const a = JSON.parse(lib.storyJson(v.story, () => true, "x")).chapters[0].acts[0];
    assert.equal(a.found, "/c/c01/a1-found.spv"); assert.ok(a.spots.length >= 2 && a.spots.length <= 4, n + " spots");
    for (const s of a.spots) assert.ok(!(s.x >= 100 && s.x <= 140 && s.y < 42), n + ": a spot under the back arrow");
  }
});

test("an act's own music is written, and lullaby and bounce are tracks", () => {
  const v = lib.checkStory(mini("owlet", "music: lullaby\n"), { today: TODAY }); assert.deepEqual(plain(v.errors), []);
  const J = plain(lib.jobsFor(v.story, false));
  assert.ok(J.some(j => j.kind === "music" && j.path === "/music/lullaby.spa"));
  assert.equal(JSON.parse(lib.storyJson(v.story, () => true, "x")).chapters[0].acts[0].music, "/music/lullaby.spa");
  assert.deepEqual(plain(lib.checkStory(mini("spoons", "music: bounce\n"), { today: TODAY }).errors), []);
  assert.match(plain(lib.checkStory(mini("spoons", "music: polka\n"), { today: TODAY }).errors)[0].msg, /music is/);
});

test("the sample stories keep the writing rules: 3 acts a day at most, 3 pages an act, the last page names the move", () => {
  let acts = 0;
  for (const name of ["hello-charm.md", "christmas-kitchen.md"]) {
  const v = lib.checkStory(story(name), { today: TODAY }); assert.deepEqual(plain(v.errors), [], name);
  for (const c of plain(v.story.chapters)) {
    assert.ok(c.acts.length <= 3, c.title);
    for (const a of c.acts) { acts++;
      assert.ok(a.pages.length <= 3, c.title + ": " + a.pages[0]);
      const last = a.pages[a.pages.length - 1], how = a.find.how || "tap";
      // v1.24 (2026-11-30): the five new kinds name their move too.
      const word = { tap: /\b(tap|boop)\b/i, rub: /\brub\b/i, shake: /\bshake\b/i, hold: /\bhold\b/i,
        trace: /\b(join|trace|finger)\b/i, tilt: /\b(tip|tilt|lean)\b/i, rhythm: /\b(knock|tap|beat)\b/i, blow: /\bblow\b/i, choice: /\b(tap|which|pick)\b/i }[how];
      assert.match(last, word, c.title + ": \"" + last + "\" should say " + how);
      for (const l of a.pages.concat([a.reveal])) assert.ok(l.replace(/\((long )?pause\)/g, "").replace(/^\w+: /, "").length <= 60, l);
      if (a.find.closer) assert.match(last, /\b(once|twice|two|three|four|five) times|twice\b/i, "a closer find says how many taps: " + last);
    }
  }
  }
  assert.ok(acts >= 1, "acts: " + acts);
});
