import test from "node:test";
import assert from "node:assert/strict";
import { lib, mini, ch } from "./core.mjs";

test("front matter, sections, lists, flow maps and line numbers", () => {
  const p = lib.parseStory(mini(ch("find: { x: 180, y: 80, taps: 3 }  # a comment\n"), "charm: 1\ntitle: The Egg\nnarrator: bm_george   # a voice"));
  assert.equal(p.errors.length, 0);
  assert.equal(p.meta.title.v, "The Egg"); assert.equal(p.meta.narrator.v, "bm_george");
  const s = p.sections[0]; assert.equal(s.kind, "chapter"); assert.equal(s.title, "One"); assert.equal(s.line, 6);
  assert.deepEqual([...s.keys.pages.v], ["A page."]); assert.equal(s.keys.pages.items[0].line, 11);
  assert.equal(s.keys.find.v.x, "180"); assert.equal(s.keys.find.v.taps, "3"); assert.equal(s.keys.when.line, 7);
});
test("text keys keep # and colons; zone is a flow list", () => {
  const p = lib.parseStory(mini("## Place: Room\nzone: [0, 120, 190, 284]\nwords: Tap #3: the door!\n"));
  const k = p.sections[0].keys; assert.deepEqual([...k.zone.v], ["0", "120", "190", "284"]); assert.equal(k.words.v, "Tap #3: the door!");
});
test("a fenced svg block after scene: | and after scene:", () => {
  for (const lead of ["scene: |\n  ```svg\n  <svg viewBox=\"0 0 240 146\"><rect/></svg>\n  ```\n", "scene:\n```svg\n<svg><rect/></svg>\n```\n"]) {
    const p = lib.parseStory(mini("## Place: Room\n" + lead + "words: hi\n"));
    assert.equal(p.errors.length, 0); assert.match(p.sections[0].keys.scene.v, /^<svg/); assert.equal(p.sections[0].keys.scene.fenced, "svg"); assert.equal(p.sections[0].keys.words.v, "hi");
  }
});
test("a whole file wrapped in ```markdown is unwrapped", () => {
  const p = lib.parseStory("```markdown\n" + mini(ch()) + "\n```\n"); assert.equal(p.errors.length, 0); assert.equal(p.sections.length, 1);
});
test("quoted values lose their quotes; a key given twice is an error", () => {
  const p = lib.parseStory(mini("## Home\nwords: \"Hello there\"\nwords: again\n"));
  assert.equal(p.errors.length, 1); assert.match(p.errors[0].msg, /twice/); assert.equal(p.errors[0].line, 7);
});
test("no front matter is an error on line 1", () => {
  const p = lib.parseStory("## Chapter: x\n"); assert.equal(p.errors[0].line, 1); assert.match(p.errors[0].msg, /front matter/);
});
