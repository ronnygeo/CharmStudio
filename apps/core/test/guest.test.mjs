// §2ad (v1.27): a guest companion visits the home world on some days.
import test from "node:test";
import assert from "node:assert/strict";
import { lib, story, plain } from "./core.mjs";
const TODAY = new Date("2026-11-30T12:00");
const mini = home => `---\ncharm: 1\ntitle: T\ncompanion: pup\n---\n## Home\nscene: home\nwords: Hi.\n${home}\n## Chapter: One\nwhen: 2026-12-05\nscene: cave\nletter: Hi.\npages:\n- A page.\nfound: Yes!\n`;

test("a home guest gets its own home clip, drawn with that companion, and its own line", () => {
  const v = lib.checkStory(mini("guest: sunny\nguest_words: Sunny is here!\n"), { today: TODAY });
  assert.deepEqual(plain(v.errors), []);
  assert.equal(v.story.home.guest, "sunny");
  const J = plain(lib.jobsFor(v.story, true)), g = J.find(j => j.path === "/pl/home-guest.spv");
  assert.ok(g, "the guest home clip");
  assert.equal(g.spec.env.companion, "sunny");
  assert.ok(J.find(j => j.path === "/pl/home-guest.spa" && /Sunny is here/.test(j.text)), "the guest's line");
  assert.equal(J.find(j => j.path === "/pl/home.spv").spec.env.companion, "pup", "the own home keeps the pup");
});

test("a guest must be pup or sunny, and not the story's own companion", () => {
  assert.match(plain(lib.checkStory(mini("guest: dragon\n"), { today: TODAY }).errors)[0].msg, /guest is/);
  assert.match(plain(lib.checkStory(mini("guest: pup\n"), { today: TODAY }).errors)[0].msg, /own companion/);
});

test("the sample tour: Sunny visits Pip's home world", () => {
  const v = lib.checkStory(story("hello-charm.md"), { today: TODAY });
  assert.deepEqual(plain(v.errors), []);
  assert.equal(v.story.companion, "pup"); assert.equal(v.story.home.guest, "sunny");
});
