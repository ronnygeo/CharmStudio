import test from "node:test";
import assert from "node:assert/strict";
import { lib, story, TODAY, plain, mini, ch } from "./core.mjs";
import { advent } from "./fixtures.mjs";
const build = name => { const s = lib.checkStory(name === "advent" ? advent() : story(name), { today: TODAY }).story;
  return { s, j: JSON.parse(lib.storyJson(s, () => true, "2026-11-17T09:00:00-05:00")), raw: lib.storyJson(s, () => true, "2026-11-17T09:00:00-05:00") }; };
const WHEN = w => Object.keys(w).length === 1 && (/^\d{4}-\d\d-\d\d$/.test(w.date) || typeof w.after === "string" || typeof w.event === "string");

test("story.json has the shape of CONTRACTS.md §2", () => {
  for (const name of ["advent", "hello-charm.md", "christmas-kitchen.md"]) {
    const { j, raw } = build(name);
    assert.ok(raw.length <= 65536); assert.match(raw, /^[\x20-\x7e]*$/, "ASCII only");
    assert.deepEqual(Object.keys(j).slice(0, 8), ["charm", "title", "built", "banner", "countdown", "chapters", "places", "fx"]);
    assert.equal(j.charm, 1); assert.deepEqual(Object.keys(j.banner), ["words", "clip", "voice", "music"]);   // + music: CONTRACTS §2b
    // §2i: + the countdown scene and its signs
    if (j.countdown) { assert.deepEqual(Object.keys(j.countdown), ["to", "voice", "max", "words", "scene", "sign", "sign_at"]); assert.equal(j.countdown.voice, "/wait/%02d.spa"); assert.match(j.countdown.words, /^%d sleeps until /); }
    for (const c of j.chapters) {
      assert.deepEqual(Object.keys(c).filter(k => !["acts", "finale", "finale_fx"].includes(k)), ["id", "title", "when", "dir", "letter", "pages", "found", "after", "find", "sound", "music", "spots"]);   // acts, finale, finale_fx are optional (§2e)   // + music: §2b, + spots: §2d
      assert.ok(WHEN(c.when)); assert.equal(c.dir, "/c/" + c.id); assert.ok(c.pages.length >= 1 && c.pages.length <= 5);
      assert.deepEqual(Object.keys(c.find).filter(k => !["how", "closer", "path", "to", "beats", "x2", "y2"].includes(k)), ["x", "y", "taps"]);   // the rest belong to one move each assert.ok(c.sound === null || c.sound === c.dir + "/found.wav" || /^\/snd\/musicbox[0-7]\.wav$/.test(c.sound));   // §2: music-box carols are shared files
    }
    assert.equal(j.places[0].id, "home");
    for (const p of j.places) { assert.equal(p.clip, `/pl/${p.id}.spv`); assert.ok(Array.isArray(p.zones));
      for (const z of p.zones) { assert.equal(z.rect.length, 4); assert.ok(("go" in z) !== ("fx" in z)); if (z.fx) z.fx.forEach(id => assert.ok(j.fx[id])); else assert.ok(j.places.some(q => q.id === z.go)); } }
    for (const f of Object.values(j.fx)) assert.deepEqual(Object.keys(f), ["clip", "words", "voice", "sound"]);
  }
});
test("the advent's story.json: lead-up first, countdown to Door 1, {n} filled in", () => {
  const { j } = build("advent");
  assert.equal(j.chapters.length, 6); assert.deepEqual(j.chapters[0].when, { date: "2026-11-28" }); assert.equal(j.countdown.to, "c03");
  assert.equal(j.countdown.words, "%d sleeps until Door 1 opens!");
  assert.equal(j.chapters[2].letter, "Door 1: The First Piece."); assert.equal(j.chapters[3].letter, "Door 2: A Present for Sam.");
  assert.deepEqual(j.places[0].zones[0], { rect: [0, 0, 466, 120], fx: ["shooting-star", "twinkle"] });
});
test("voices are null when not built", () => {
  const s = lib.checkStory(advent(), { today: TODAY }).story, j = JSON.parse(lib.storyJson(s, p => !p.endsWith(".spa"), "x"));
  assert.equal(j.banner.voice, null); assert.equal(j.places[0].voice, null); assert.equal(j.countdown.voice, null);
});
test("jobs: v<k> follow letter, pages, found, after", () => {
  const s = lib.checkStory(advent(), { today: TODAY }).story, J = lib.jobsFor(s, true);
  const v = J.filter(x => x.kind === "voice" && x.path.startsWith("/c/c03/v")); assert.deepEqual(plain(v.map(x => x.path.slice(7))), ["v0.spa", "v1.spa", "v2.spa", "v3.spa", "v4.spa", "v5.spa", "v6.spa"]);
  assert.equal(v[0].id, "c/c03/v0"); assert.equal(v[0].text, "Door 1: The First Piece.");
  const act = J.filter(x => x.kind === "voice" && x.path.startsWith("/c/c03/a1-"));   // Door 1's first act: 3 pages + the reveal
  assert.deepEqual(plain(act.map(x => x.path.slice(7))), ["a1-v0.spa", "a1-v1.spa", "a1-v2.spa", "a1-v3.spa"]);
});

test("the banner is a full-screen clip with its welcome voice (§2h)", () => {
  const s = lib.checkStory(story("hello-charm.md"), { today: TODAY }).story, J = lib.jobsFor(s, true);
  const clip = J.find(j => j.path === "/home/banner.spv"), voice = J.find(j => j.path === "/home/banner.spa");
  assert.equal(clip.spec.full, true); assert.equal(clip.spec.title, "Story Charm");
  assert.ok(voice, "the banner keeps its voice"); assert.equal(voice.text, "Welcome to Story Charm!");
});

test("a Christmas Day epilogue adds no piece, and carries the finale", () => {
  const s = lib.checkStory(advent(), { today: TODAY }).story, eve = s.chapters[4], day = s.chapters[5];
  assert.equal(eve.collect.last, true); assert.equal(eve.collect.total, 3); assert.equal(!!eve.finale, false);
  assert.equal(day.epilogue, true); assert.equal(day.collect, null); assert.equal(day.finale, true);
  assert.equal(day.when.date, "2026-12-25");
});

test("the countdown covers only the sleeps left from the build day (§2e, §2i)", () => {
  const at = d => lib.checkStory(advent(), { today: new Date(d + "T12:00") }).story;
  assert.equal(at("2026-11-18").waitMax, 13); assert.equal(at("2026-10-01").waitMax, 21); assert.equal(at("2026-11-30").waitMax, 1);
  const J = lib.jobsFor(at("2026-11-18"), true);
  assert.equal(J.filter(j => j.kind === "sign").length, 13); assert.equal(J.filter(j => /^\/wait\/\d\d\.spa$/.test(j.path)).length, 13);
  const stills = J.filter(j => /^\/wait\/v\d\d\.spv$/.test(j.path));   // one still per sleep, the castle nearer each day
  assert.equal(stills.length, 13); assert.ok(stills.every(j => j.spec.full && j.spec.secs * j.spec.fps === 1)); assert.ok(J.find(j => j.path === "/ui/band.jpg"));
});

test("the morning door (§2j): clips, lines and listening rules in story.json; the words stay in the app", async () => {
  const { core } = await import("./core.mjs");
  const text = advent(), s = lib.checkStory(text, { today: TODAY }).story, J = lib.jobsFor(s, true);
  assert.equal(s.door, true);
  for (const p of ["/ui/door.spv", "/ui/door-open.spv", "/ui/door.spa", "/ui/door-yes.spa"]) assert.ok(J.find(j => j.path === p), p);
  const j = JSON.parse(lib.storyJson(s, () => true, "2026-11-17T12:00:00-05:00"));
  assert.deepEqual(Object.keys(j.door), ["idle", "open", "words", "voice", "yes_words", "yes", "keyhole", "listen"]);
  assert.deepEqual(plain(j.door.listen), { min_ms: 300, max_ms: 2500, db: 10, tries: 3 });   // 2.5 s after the first door test (a 2.12 s whisper missed); 3 tries, about 30 s
  // A word that appears nowhere else in the story must not reach story.json (the charm never knows the word).
  const odd = lib.checkStory(text.replace("magic_word: red mitten", "magic_word: zebracorn"), { today: TODAY }).story;
  assert.equal(odd.chapters.find(c => c.id === "c04").word, "zebracorn");
  assert.ok(!lib.storyJson(odd, () => true, "x").includes("zebracorn"), "magic words never go to the charm");
  const r = await core.validate(JSON.stringify({ story: text, today: "2026-11-17" }));
  assert.equal(r.door, true); assert.equal(r.days.length, 6);
  assert.deepEqual(plain(r.days.find(d => d.date === "2026-12-02")), { id: "c04", title: "A Present", date: "2026-12-02", word: "red mitten" });
});

test("a job in steps (§2v): each step's move, the line after each step, need = the steps", () => {
  const place = extra => mini(ch() + "\n## Place: Egg\nid: egg\nfrom: home\nzone: [0,120,190,284]\nscene: hall\nwords: Shake the charm!\nchore: { how: tap, need: 3, every: 60 }\n" + extra);
  const ok = lib.checkStory(place("steps: shake | tap | tap\nstep_words: It wobbled! Now tap. | Tap again!\n"), { today: TODAY });
  assert.deepEqual(plain(ok.errors), []);
  const c = JSON.parse(lib.storyJson(ok.story, () => true, "2026-11-17T09:00:00-05:00")).places.find(p => p.id === "egg").chore;
  assert.deepEqual(c.steps, ["shake", "tap", "tap"]); assert.equal(c.need, 3); assert.equal(c.how, "shake");
  assert.deepEqual(c.step_words, ["It wobbled! Now tap.", "Tap again!"]); assert.deepEqual(c.step_voices, ["/pl/egg-s1.spa", "/pl/egg-s2.spa"]);
  const errs = s => plain(lib.checkStory(place(s), { today: TODAY }).errors).map(e => e.message || e.msg || String(e));
  assert.match(errs("steps: shake | hop\nstep_words: One.\n").join(" "), /each step is tap, shake or rub/);
  assert.match(errs("steps: shake | tap | tap\nstep_words: One.\n").join(" "), /step_words needs 2 lines/);
  const plainJob = JSON.parse(lib.storyJson(lib.checkStory(place(""), { today: TODAY }).story, () => true, "2026-11-17T09:00:00-05:00")).places.find(p => p.id === "egg").chore;
  assert.ok(!("steps" in plainJob));
});

test("a pet (§2w): sad lines, the call, and the place it grows into", () => {
  const P = (id, extra) => "\n## Place: " + id + "\nid: " + id + "\nfrom: home\nzone: [0,120,190,284]\nscene: hall\nwords: Tap to feed him!\nchore: { how: tap, need: 3, every: 60 }\nrest: He is full.\n" + extra;
  const src = extra => mini(ch() + P("baby", extra) + P("big", ""));
  const ok = lib.checkStory(src("sad: He missed you. Tap to feed him! | He is sad. Tap!\ncall: Baby misses you!\nmisses: 48\ngrows: { into: big, after: 2 }\ngrown: He grew! Tap to feed him.\n"), { today: TODAY });
  assert.deepEqual(plain(ok.errors), []);
  const j = JSON.parse(lib.storyJson(ok.story, () => true, "2026-11-17T09:00:00-05:00")), c = j.places.find(p => p.id === "baby").chore;
  assert.deepEqual(c.sad, ["He missed you. Tap to feed him!", "He is sad. Tap!"]); assert.deepEqual(c.sad_voices, ["/pl/baby-sad0.spa", "/pl/baby-sad1.spa"]);
  assert.equal(c.call, "Baby misses you!"); assert.equal(c.call_voice, "/pl/baby-call.spa"); assert.equal(c.sad_after, 48);
  assert.deepEqual(c.grows, { into: "big", after: 2, words: "He grew! Tap to feed him.", voice: "/pl/baby-grown.spa" });
  const big = j.places.find(p => p.id === "big").chore;
  assert.ok(!("sad" in big) && !("call" in big) && !("grows" in big));
  const errs = extra => lib.checkStory(src(extra), { today: TODAY }).errors.map(e => e.msg);
  assert.match(errs("grows: { into: nowhere, after: 1 }\n").join(" "), /is not another place with a chore/);
  assert.match(errs("grows: { into: baby }\n").join(" "), /is not another place with a chore/);
  assert.match(errs("grown: He grew!\n").join(" "), /grown needs grows/);
  assert.match(errs("grows: { into: big, after: 99 }\n").join(" "), /0 to 30 days/);
  assert.match(errs("misses: 2\n").join(" "), /6 to 240/);
});

test("a deal (§2x): a place shows some of the places reached from it at a time", () => {
  const Q = k => "\n## Place: Q" + k + "\nid: q" + k + "\nfrom: quiz\nzone: [" + (k % 2 ? "0,0,200,284" : "240,0,466,284") + "]\nscene: hall\nwords: Question " + k + "\n";
  const src = n => mini(ch() + "\n## Place: Quiz\nid: quiz\nfrom: home\nzone: [0,120,190,284]\nscene: hall\nwords: Tap one!\ndeal: " + n + "\n" + [1, 2, 3, 4].map(Q).join(""));
  const ok = lib.checkStory(src(2), { today: TODAY });
  assert.deepEqual(plain(ok.errors), []);
  const p = JSON.parse(lib.storyJson(ok.story, () => true, "2026-11-17T09:00:00-05:00")).places.find(p => p.id === "quiz");
  assert.equal(p.deal, 2); assert.deepEqual(p.zones.map(z => z.go), ["q1", "q2", "q3", "q4"]);
  assert.match(lib.checkStory(src(9), { today: TODAY }).errors.map(e => e.msg).join(" "), /deal is how many to show/);
  assert.match(lib.checkStory(src(5), { today: TODAY }).errors.map(e => e.msg).join(" "), /needs at least 5 places/);
});

test("a sound or voice that another file already holds is named by that file", () => {
  const src = mini(ch() + "\n## Surprise: One\nid: one\nin: home\nzone: [0,0,200,120]\nscene: fireworks\nwords: Boom!\nsound: fireworks\n\n## Surprise: Two\nid: two\nin: home\nzone: [240,0,466,120]\nscene: fireworks\nwords: Boom!\nsound: fireworks\n");
  const ok = lib.checkStory(src, { today: TODAY });
  assert.deepEqual(plain(ok.errors), []);
  const have = p => p === "/fx/two.wav" ? "/fx/one.wav" : p === "/fx/two.spa" ? "/fx/one.spa" : true;
  const fx = JSON.parse(lib.storyJson(ok.story, have, "2026-11-17T09:00:00-05:00")).fx;
  assert.equal(fx.one.sound, "/fx/one.wav"); assert.equal(fx.two.sound, "/fx/one.wav"); assert.equal(fx.two.voice, "/fx/one.spa"); assert.equal(fx.two.clip, "/fx/two.spv");
});

test("a new arrival (§2y): shut until enough jobs are done, with a line while shut and one when it comes", () => {
  const P = extra => mini(ch() + "\n## Place: Horns\nid: horns\nfrom: home\nzone: [0,120,190,284]\nscene: hall\nwords: Tap him!\nchore: { how: tap, need: 3, every: 60 }\nrest: He is full.\n" + extra);
  const ok = lib.checkStory(P("arrives: 4\nlocked: Somebody new is coming. Keep caring!\narrived: A new friend! Horns is here.\n"), { today: TODAY });
  assert.deepEqual(plain(ok.errors), []);
  const c = JSON.parse(lib.storyJson(ok.story, () => true, "2026-11-17T09:00:00-05:00")).places.find(p => p.id === "horns").chore;
  assert.deepEqual(c.arrives, { after: 4, locked: "Somebody new is coming. Keep caring!", locked_voice: "/pl/horns-locked.spa", words: "A new friend! Horns is here.", voice: "/pl/horns-arrived.spa" });
  const errs = extra => lib.checkStory(P(extra), { today: TODAY }).errors.map(e => e.msg).join(" ");
  assert.match(errs("arrives: 0\n"), /1 to 999/); assert.match(errs("locked: Soon!\n"), /locked needs arrives/);
});

test("animal calls: every one is a short, quiet, repeatable sound a story may name", async () => {
  const names = ["rex", "threehorn", "plates", "longneck", "armour", "crest", "bonehead", "raptor", "sailback", "compy", "flyer", "sealizard", "seaneck", "mother", "hatchling", "youngster", "bigpurr", "bull", "fishlizard", "seaturtle", "calf", "yip", "hoot"];
  for (const k of names) {
    const src = mini(ch() + "\n## Surprise: One\nid: one\nin: home\nzone: [0,0,200,120]\nscene: fireworks\nwords: Boom!\nsound: " + k + "\n");
    assert.deepEqual(plain(lib.checkStory(src, { today: TODAY }).errors), [], k);
    const a = lib.soundBytes(k, 1), b = lib.soundBytes(k, 1), pcm = new Int16Array(a.buffer.slice(a.byteOffset + 44, a.byteOffset + a.length));
    assert.deepEqual(plain(Array.from(a.slice(0, 64))), plain(Array.from(b.slice(0, 64)))); assert.equal(a.length, b.length);
    const secs = pcm.length / 16000; let peak = 0, loud = 0;
    for (const v of pcm) { peak = Math.max(peak, Math.abs(v)); if (Math.abs(v) > 1500) loud++; }
    assert.ok(secs >= .7 && secs <= 1.8, k + " lasts " + secs); assert.ok(peak <= 17600 && peak >= 17000, k + " peaks at " + peak); assert.ok(loud / pcm.length > .12, k + " is mostly silence");
  }
});

test("companion (§1): pup by default, sunny or none; the app sound is the soft yip", () => {
  const ok = fm => lib.checkStory(mini(ch(), "charm: 1\ntitle: T\ncompanion: " + fm), { today: TODAY });
  for (const c of ["pup", "sunny", "none"]) { assert.deepEqual(plain(ok(c).errors), [], c); assert.equal(ok(c).story.companion, c); }
  assert.match(plain(ok("cat").errors)[0].msg, /"pup", "sunny" or "none"/);
  assert.equal(lib.checkStory(mini(ch()), { today: TODAY }).story.companion, "pup");
  const bark = name => plain(lib.jobsFor(lib.checkStory(name, { today: TODAY }).story)).find(j => j.path === "/fx/bark.wav");
  assert.equal(bark(mini(ch())).sound, "yip");
  assert.equal(bark(mini(ch(), "charm: 1\ntitle: T\ncompanion: sunny")).sound, "yip");
  assert.equal(bark(mini(ch(), "charm: 1\ntitle: T\ncompanion: none")), undefined);
});

test("a game (§2aa): a job the charm plays, and a present that opens on the Nth day played", () => {
  const md = extra => mini(ch() + "\n## Home\nscene: home\nwords: Hi.\n\n## Place: Game\nid: g\nfrom: home\nzone: [0,0,200,200]\nscene: cave\nwords: Play!\n" + extra);
  const ok = lib.checkStory(md("chore: { how: game, game: rally }\narrives: day 3\nlocked: Still wrapped.\narrived: A new game!\n"), { today: TODAY });
  assert.deepEqual(plain(ok.errors), []);
  const j = JSON.parse(lib.storyJson(ok.story, () => true, "2026-11-17T09:00:00-05:00")), c = j.places.find(p => p.id === "g").chore;
  assert.equal(c.game, "rally"); assert.equal(c.how, "tap"); assert.equal(c.need, 1);          // an older charm: one tap
  assert.deepEqual(Object.keys(c.arrives).slice(0, 2), ["day", "locked"]); assert.equal(c.arrives.day, 3); assert.equal(c.arrives.after, undefined);
  const bad = x => plain(lib.checkStory(md(x), { today: TODAY }).errors).map(e => e.msg).join(" | ");
  assert.match(bad("chore: { how: game, game: chess }\n"), /chore game is one of: rally, catch, wall, puff, echo, stack, sled, trail, sky, harp, pairs/);
  assert.match(bad("chore: { how: tap, game: rally }\n"), /game needs how: game/);
  assert.match(bad("chore: { how: game, game: rally }\narrives: day 1\n"), /day 2 to 60/);
  const tour = lib.checkStory(story("hello-charm.md"), { today: TODAY }).story, gs = tour.places.filter(p => p.chore && p.chore.game);
  assert.deepEqual(plain(gs.map(p => p.chore.game)), ["catch", "pairs", "echo", "puff", "sled", "cook"]);
  assert.deepEqual(plain(gs.map(p => p.chore.arrives ? p.chore.arrives.day : 1)), [1, 1, 1, 1, 1, 1]);
});
