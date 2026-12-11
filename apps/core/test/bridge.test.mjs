import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { ROOT, mini, ch } from "./core.mjs";
// A WebView-like global: window.webkit.messageHandlers.charm (iOS) or window.CharmNative (Android).
function webview(kind) {
  const got = [], ctx = { TextEncoder, console, setTimeout, clearTimeout };
  ctx.window = ctx;
  if (kind === "ios") ctx.webkit = { messageHandlers: { charm: { postMessage: s => got.push(JSON.parse(s)) } } };
  else ctx.CharmNative = { post: s => got.push(JSON.parse(s)) };
  vm.createContext(ctx); vm.runInContext(fs.readFileSync(ROOT + "dist/charm-core.js", "utf8"), ctx);
  return { core: ctx.charmCore, got };
}
for (const kind of ["ios", "android"]) test(`${kind}: a build of a broken story posts progress, then one error`, async () => {
  const { core, got } = webview(kind);
  await assert.rejects(core.build(JSON.stringify({ story: mini(ch().replace("scene: cave", "scene: nowhere")), voice: false })));
  assert.deepEqual(got.map(m => m.type), ["progress", "progress", "error"]);
  assert.equal(got[0].phase, "validate"); assert.match(got[2].message, /line 7: unknown scene "nowhere"/);
});
test("voiceResult with no build waiting returns false; cancel is safe", () => {
  const { core } = webview("ios");
  assert.equal(core.voiceResult({ id: "c/c01/v0", sampleRate: 24000, pcm16: "" }), false); assert.equal(core.cancel(), true);
});
test("text keeps a # unless two spaces come before it", async () => {
  const { lib } = await import("./core.mjs");
  const p = lib.parseStory(mini("## Home\nwords: Tap #1 now   # a note\n", "charm: 1\ntitle: T  # the title"));
  assert.equal(p.sections[0].keys.words.v, "Tap #1 now"); assert.equal(p.meta.title.v, "T");
});
