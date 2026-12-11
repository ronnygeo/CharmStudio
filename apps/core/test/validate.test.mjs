import test from "node:test";
import assert from "node:assert/strict";
import { lib, mini, ch, story, TODAY, plain } from "./core.mjs";
const check = s => lib.checkStory(s, { today: TODAY });
const errs = s => check(s).errors.map(e => `${e.line}: ${e.msg}`);

test("the sample tour is valid: ten chapters, one per action", () => {
  const r = check(story("hello-charm.md"));
  assert.deepEqual(plain(r.errors), []); assert.equal(r.ok, true);
  assert.equal(r.plan.chapters, 10); assert.equal(r.plan.places, 11); assert.equal(r.plan.fx, 2);
  assert.ok(r.plan.bytes > 1e6 && r.plan.bytes < 0x1BE0000);
  const hows = new Set(r.story.chapters.flatMap(c => [c.find, ...c.acts.map(a => a.find)]).map(f => f.how || "tap"));
  for (const how of ["tap", "rub", "hold", "shake", "trace", "tilt", "rhythm", "blow", "choice"]) assert.ok(hows.has(how), how);
  assert.ok(r.story.chapters.some(c => c.find.closer), "a closer find");
});
test("the Christmas Kitchen is valid", () => { const r = check(story("christmas-kitchen.md")); assert.deepEqual(plain(r.errors), []); assert.equal(r.plan.chapters, 4); });
test("unknown scene, with its line", () => assert.match(errs(mini(ch().replace("scene: cave", "scene: volcano")))[0], /^7: unknown scene "volcano"/));
test("over-long page and too many pages", () => {
  const long = "x".repeat(61);
  assert.match(errs(mini(ch().replace("- A page.", "- " + long)))[0], /^10: page is 61 characters/);
  assert.match(errs(mini(ch().replace("- A page.", "- a\n- b\n- c\n- d\n- e\n- f")))[0], /pages has 6 lines/);
});
test("{n} is the child's name when lines are measured", () => {
  const body = ch().replace("- A page.", "- " + "y".repeat(55) + " {n}");
  assert.equal(errs(mini(body, "charm: 1\ntitle: T\nchild: Al")).length, 0);
  assert.match(errs(mini(body, "charm: 1\ntitle: T\nchild: Alexandria"))[0], /66 characters/);
});
test("missing pages, letter and found", () => {
  const e = errs(mini("## Chapter: One\nwhen: 2026-12-05\nscene: cave\n"));
  assert.ok(e.some(x => /needs letter/.test(x)) && e.some(x => /needs pages/.test(x)) && e.some(x => /needs found/.test(x)));
});
test("dates: not real is an error, past is a warning", () => {
  assert.match(errs(mini(ch().replace("2026-12-05", "2026-02-30")))[0], /not a real date/);
  const r = check(mini(ch().replace("2026-12-05", "2025-12-05"))); assert.equal(r.ok, true); assert.match(r.warnings[0].msg, /already past/);
});
test("after: an unknown chapter; event names", () => {
  assert.match(errs(mini(ch().replace("when: 2026-12-05", "when: after: c09")))[0], /not a chapter id/);
  const r = check(mini(ch().replace("when: 2026-12-05", "when: event: moon-night"))); assert.equal(r.ok, true); assert.deepEqual({ ...r.story.chapters[0].when }, { event: "moon-night" });
});
test("zones, from and in", () => {
  assert.match(errs(mini(ch() + "\n## Place: Room\nzone: [0,0,500,10]\nscene: hall\n"))[0], /inside the 466 x 284/);
  assert.match(errs(mini(ch() + "\n## Place: Room\nfrom: attic\nzone: [0,0,10,10]\nscene: hall\n"))[0], /"attic" is not a place/);
  assert.match(errs(mini(ch() + "\n## Surprise: Boo\nin: attic\nzone: [0,0,10,10]\nscene: dragon\n"))[0], /"attic" is not a place/);
});
test("sound, find, version, svg safety", () => {
  assert.match(errs(mini(ch("sound: trumpet\n")))[0], /musicbox:0-7, bark or none/);
  assert.match(errs(mini(ch("find: { x: 300, y: 10 }\n")))[0], /find x must be 0-240/);
  assert.match(errs(mini(ch(), "charm: 2\ntitle: T"))[0], /not a format/);
  assert.match(errs(mini(ch().replace("scene: cave", "scene: |\n  ```svg\n  <svg><image href=\"https://x.y/a.png\"/></svg>\n  ```")))[0], /network/);
});
test("unknown keys and sections are warnings, not errors", () => {
  const r = check(mini(ch("colour: red\n") + "\n## Song: La\n", "charm: 1\ntitle: T\nmood: happy"));
  assert.equal(r.ok, true); assert.equal(r.warnings.length, 3);
});
test("defaults: ids, find, after line, sound, countdown target", () => {
  const s = check(mini(ch() + "\n" + ch().replace("One", "Two").replace("2026-12-05", "after: c01"))).story;
  assert.deepEqual(plain(s.chapters.map(c => c.id)), ["c01", "c02"]); assert.deepEqual({ ...s.chapters[0].find }, { x: 120, y: 90, taps: 3 });
  assert.equal(s.chapters[1].after, "2 of 2 found!"); assert.equal(s.chapters[1].sound, "musicbox:1"); assert.equal(s.countdownTo, "c01");
});
test("the validate bridge call resolves the contract shape", async () => {
  const { core } = await import("./core.mjs");
  const r = await core.validate(JSON.stringify({ story: mini(ch()) }));
  // §2j: + door (is the morning door on) and days (dated chapters with their magic words, for the grown-up's app)
  assert.deepEqual(plain(Object.keys(r).sort()), ["days", "door", "errors", "ok", "plan", "warnings"]);
  assert.deepEqual(plain(Object.keys(r.plan).sort()), ["bytes", "chapters", "frames", "fx", "lines", "places"]);
});
