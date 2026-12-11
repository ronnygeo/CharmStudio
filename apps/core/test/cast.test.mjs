// The cast (CONTRACTS §1 voices): a line written "Name: words" is spoken by that character's voice.
import test from "node:test";
import assert from "node:assert/strict";
import { lib, TODAY, plain } from "./core.mjs";
import { advent } from "./fixtures.mjs";

const mini = (voices, line) => `---\ncharm: 1\ntitle: Cast\n${voices}\n---\n## Chapter: One\nwhen: 2026-12-01\nscene: window\n` +
  `find: { x: 120, y: 100, taps: 2 }\nletter: Door 1.\npages:\n- ${line}\n- Tap!\nfound: Found it.\n`;

test("a cast line is shown without its tag and spoken by its own voice", () => {
  const s = lib.checkStory(advent(), { today: TODAY }).story, act = s.chapters[2].acts[1];   // Door 1: act 2 is the party hat
  assert.equal(act.pages[1], "Ooh! A new head! Hee hee, your hair tickles!");   // the screen: no tag, no pause marks
  const J = lib.jobsFor(s, true).filter(j => j.kind === "voice" && j.path.startsWith("/c/c03/a2-"));
  assert.deepEqual(plain(J.map(j => [j.voice, j.speed])), [["bm_george", 0], ["af_bella", 0.65], ["bm_george", 0], ["af_bella", 0.65]]);
  assert.deepEqual(plain([J[3].parts, J[3].pauses]), [["Oh-ho!", "So curious!", "And loves the sea,", "Splash!"], [1, 1, 1.6, 0]]);
});

test("a tag that is not in the cast stays part of the line, narrated", () => {
  const r = lib.checkStory(mini("voices: { Cap: bm_lewis }", "Owl: hoo hoo!"), { today: TODAY });
  assert.deepEqual(plain(r.errors), []); assert.equal(r.story.chapters[0].pages[0], "Owl: hoo hoo!");
  assert.equal(lib.jobsFor(r.story, true).find(j => j.path === "/c/c01/v1.spa").voice, "bm_george");
});

test("an unknown voice or extra word is an error", () => {
  assert.match(lib.checkStory(mini("voices: { Cap: xx_nobody }", "Cap: hi"), { today: TODAY }).errors[0].msg, /not one of/);
  assert.match(lib.checkStory(mini("voices: { Cap: bm_lewis loud }", "Cap: hi"), { today: TODAY }).errors[0].msg, /only "deep"/);
  assert.match(lib.checkStory(mini("voices: { Cap: bm_lewis 3 }", "Cap: hi"), { today: TODAY }).errors[0].msg, /speed from 0.5/);
});

test("a narrator line with a pause is said in two parts", () => {
  const r = lib.checkStory(mini("narrator: bm_george", "Look up. (pause) Up!"), { today: TODAY });
  assert.equal(r.story.chapters[0].pages[0], "Look up. Up!");
  const j = lib.jobsFor(r.story, true).find(x => x.path === "/c/c01/v1.spa");
  assert.deepEqual(plain([j.voice, j.parts, j.pauses]), ["bm_george", ["Look up.", "Up!"], [1, 0]]);
});

test("a paused line is voiced part by part and joined with real silence", async () => {
  const asked = [];
  const r = lib.checkStory(mini("voices: { Cap: af_bella 0.65 }", "Cap: Mmm. (long pause) Yes!"), { today: TODAY });
  const j = lib.jobsFor(r.story, true).find(x => x.path === "/c/c01/v1.spa");
  const tone = n => { const b = Buffer.alloc(n * 2); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(8000 * Math.sin(i / 5)), i * 2); return b.toString("base64"); };
  const said = await lib.sayParts({}, j, "bm_george", (B, id, text, voice, speed) => { asked.push([id, text, voice, speed]); return Promise.resolve({ sampleRate: 16000, pcm16: tone(1600) }); }), pcm = said.pcm;
  assert.equal(said.starts[0], 0); assert.ok(said.starts[1] >= 1600 + 16000 * 1.6 - 10, "part 2 starts after part 1 and its pause");
  assert.deepEqual(plain(j.ends), [4, 9]);   // "Mmm. Yes!": part 1 shows "Mmm.", part 2 all nine characters
  assert.deepEqual(asked, [["c/c01/v1~0", "Mmm.", "af_bella", 0.65], ["c/c01/v1~1", "Yes!", "af_bella", 0.65]]);
  assert.ok(pcm.length >= 2 * 1600 + 16000 * 1.6 && pcm.length < 2 * 1600 + 16000 * 2.2, "two parts and a 1.6 s silence: " + pcm.length);
});
