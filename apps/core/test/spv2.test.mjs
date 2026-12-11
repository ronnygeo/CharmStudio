import test from "node:test";
import assert from "node:assert/strict";
import { lib } from "./core.mjs";

// SPV2 (CONTRACTS v1.22): a key JPEG, then frames as tile patches over it, or whole JPEGs.
const J = (...b) => Uint8Array.of(0xFF, 0xD8, ...b, 0xFF, 0xD9);

test("SPV2: patches and whole frames round trip; a clip with no patch stays SPV1", () => {
  const f = [J(1), { cols: 2, tiles: [3, 40], jpg: J(7, 7) }, { cols: 0, tiles: [], jpg: null }, J(9)];
  const u8 = lib.spvFile(f, 10, 466, 284), r = lib.spvRead(u8);
  assert.equal(String.fromCharCode(...u8.slice(0, 4)), "SPV2"); assert.equal(r.delta, true); assert.equal(r.n, 4);
  assert.deepEqual([...r.frames[0]], [...f[0]]); assert.deepEqual([...r.frames[3]], [...f[3]]);
  assert.equal(r.frames[1].cols, 2); assert.deepEqual([...r.frames[1].tiles], [3, 40]); assert.deepEqual([...r.frames[1].jpg], [...f[1].jpg]);
  assert.deepEqual([...r.frames[2].tiles], []); assert.equal(r.frames[2].jpg, null);
  const b = Buffer.from(u8), o2 = b.readUInt32LE(16 + 8), o3 = b.readUInt32LE(16 + 12);
  assert.equal(o3 - o2, 4, "an unchanged frame is 4 bytes"); assert.equal(b[o2], 84);
  assert.equal(String.fromCharCode(...lib.spvFile([J(1), J(2)], 8).slice(0, 4)), "SPV1");
});

test("SPV2: tilesChanged finds only the 16-px tiles past the tolerance, edge tiles included", () => {
  const w = 40, h = 20, key = new Uint8ClampedArray(w * h * 4), cur = key.slice();
  const set = (x, y, v) => { cur[(y * w + x) * 4 + 1] = v; };
  set(3, 3, 5);     // within tolerance: not a change
  set(20, 2, 50);   // tile (1,0)
  set(39, 19, 90);  // the clipped corner tile (2,1)
  assert.deepEqual([...lib.tilesChanged(key, cur, w, h)], [1, 5]);
  assert.deepEqual([...lib.tilesChanged(key, key, w, h)], []);
});

test("narration: the voice's trailing silence is dropped, the 0.25 s pad kept", () => {
  const pcm = new Int16Array(12000 + 24000); for (let i = 0; i < 12000; i++) pcm[i] = Math.round(10000 * Math.sin(i * 0.1));
  const out = lib.narrationPcm(pcm, 24000); assert.ok(Math.abs(out.length - (8000 + 4000 + 960)) < 400, "length " + out.length);
});
