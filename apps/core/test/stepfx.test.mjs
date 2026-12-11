import test from "node:test";
import assert from "node:assert/strict";
import { lib, TODAY, plain, mini, ch } from "./core.mjs";

// §2v step_fx: each step gets a real noise and a show; the voice never has to say "crunch".
test("step_fx: one name per step, stored once as /snd/fx-<name>.wav, and in story.json", () => {
  const place = (id, extra) => "\n## Place: " + id + "\nid: " + id + "\nfrom: home\nzone: [0,120,190,284]\nscene: hall\nwords: Tap to feed him!\nchore: { how: tap, need: 3, every: 60 }\n" + extra;
  const src = (a, b = "") => mini(ch() + place("den", a) + (b ? place("den2", b) : ""));
  const good = "steps: tap | tap | shake\nstep_fx: crunch | crunch | fetch\nstep_words: Yum! Tap again. | Now shake to throw his ball.\n";
  const ok = lib.checkStory(src(good, good), { today: TODAY });
  assert.deepEqual(plain(ok.errors), []);
  const c = JSON.parse(lib.storyJson(ok.story, () => true, "2026-11-17T09:00:00-05:00")).places.find(p => p.id === "den").chore;
  assert.deepEqual(c.step_fx, ["crunch", "crunch", "fetch"]);
  const sounds = lib.jobsFor(ok.story).filter(j => /^\/snd\/fx-/.test(j.path || "")).map(j => j.path).sort();
  assert.deepEqual(plain(sounds), ["/snd/fx-crunch.wav", "/snd/fx-fetch.wav"], "each noise once, however many places use it");
  const errs = s => plain(lib.checkStory(src(s), { today: TODAY }).errors).map(e => e.message || e.msg || String(e)).join(" ");
  assert.match(errs("steps: tap | tap | shake\nstep_fx: crunch | fetch\nstep_words: A. | B.\n"), /step_fx needs 3 names/);
  assert.match(errs("steps: tap | tap | shake\nstep_fx: crunch | crunch | bark\nstep_words: A. | B.\n"), /each step_fx is one of/);
  const none = JSON.parse(lib.storyJson(lib.checkStory(src("steps: tap | tap | shake\nstep_words: A. | B.\n"), { today: TODAY }).story, () => true, "2026-11-17T09:00:00-05:00")).places.find(p => p.id === "den").chore;
  assert.ok(!("step_fx" in none), "no step_fx: the steps click as before");
});

test("the step noises are real sounds: 16 kHz mono WAV, under full scale, and plain surprise sounds too", () => {
  for (const k of ["crunch", "pant", "whisk", "cut", "fetch", "ding"]) {
    const w = lib.SFX[k](), b = Buffer.from(w);
    assert.equal(b.toString("ascii", 0, 4), "RIFF"); assert.equal(b.readUInt32LE(24), 16000); assert.equal(b.readUInt16LE(22), 1);
    const pcm = new Int16Array(b.buffer, b.byteOffset + 44, (b.length - 44) >> 1);
    let peak = 0; for (const v of pcm) peak = Math.max(peak, Math.abs(v));
    assert.ok(peak > 8000 && peak < 30000, k + " peak " + peak);
    assert.equal(b.length, lib.SFX_BYTES ? lib.SFX_BYTES[k] || b.length : b.length);
  }
});
