import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { lib } from "./core.mjs";
const snr = (a, b) => { let s = 0, e = 0; for (let i = 0; i < a.length; i++) { s += a[i] * a[i]; e += (a[i] - b[i]) ** 2; } return 10 * Math.log10(s / e); };
const voiceLike = n => Int16Array.from({ length: n }, (_, i) => Math.round(9000 * Math.sin(i * 0.07) * Math.sin(i * 0.0011) + 4000 * Math.sin(i * 0.31 + Math.sin(i * 0.002))));

test("ADPCM: header, size, and round trip within tolerance", () => {
  const pcm = voiceLike(16001), spa = lib.spaFile(pcm);
  assert.equal(String.fromCharCode(...spa.slice(0, 4)), "SPA1"); assert.equal(Buffer.from(spa).readUInt32LE(4), 16001);
  assert.equal(spa.length, 8 + 8001);
  const back = lib.spaDecode(spa); assert.equal(back.length, pcm.length);
  assert.ok(snr(pcm, back) > 20, "SNR " + snr(pcm, back).toFixed(1));
});
test("ADPCM: silence stays silent and full scale does not wrap", () => {
  assert.ok(lib.spaDecode(lib.spaFile(new Int16Array(400))).every(v => Math.abs(v) < 8));
  const sq = Int16Array.from({ length: 4000 }, (_, i) => (i >> 6) & 1 ? 32767 : -32768), back = lib.spaDecode(lib.spaFile(sq));
  for (let k = 4; k < 62; k++) { let m = 0; for (let i = k * 64 + 32; i < k * 64 + 64; i++) m += back[i] / 32; assert.ok(m * Math.sign(sq[k * 64]) > 30000, "plateau " + k + " mean " + m); }
});
test("SPV writer: header, offsets, frames back out", () => {
  const frames = [Uint8Array.of(0xFF, 0xD8, 1, 2, 0xFF, 0xD9), Uint8Array.of(0xFF, 0xD8, 3, 0xFF, 0xD9)], spv = lib.spvFile(frames, 8), b = Buffer.from(spv);
  assert.equal(b.toString("ascii", 0, 4), "SPV1"); assert.equal(b.readUInt16LE(4), 466); assert.equal(b.readUInt16LE(6), 284);
  assert.equal(b.readUInt16LE(8), 8); assert.equal(b.readUInt16LE(10), 0); assert.equal(b.readUInt32LE(12), 2);
  assert.equal(b.readUInt32LE(16), 28); assert.equal(b.readUInt32LE(20), 34); assert.equal(b.readUInt32LE(24), 39); assert.equal(b.length, 39);
  const r = lib.spvRead(spv); assert.equal(r.n, 2); assert.deepEqual([...r.frames[1]], [...frames[1]]);
});
test("music box: the same bytes every build (pinned)", () => {
  const PIN = ["79c5275a62aeed345a16a057717b819c6845e1ad20ad9ce8aa93f726b88ada3c",
    "29c2613f749c50a698cbbff720aaf4e419e8d5352665f00b4ef4bcae416a442b", "0a9750212d9b71155f98447e35bde9373cc4268f8d9da069e48670ccc0f3a19c"];
  assert.deepEqual([0, 3, 7].map(c => crypto.createHash("sha256").update(Buffer.from(lib.musicBox(4, c, .15))).digest("hex")), PIN);
});
test("bark: 0.8 s 16 kHz WAV, the same bytes every build", () => {
  const a = lib.bark(1), b = Buffer.from(a); assert.equal(b.toString("ascii", 0, 4), "RIFF"); assert.equal(b.readUInt32LE(24), 16000);
  assert.equal(b.readUInt32LE(40), 12800 * 2); assert.equal(Buffer.compare(b, Buffer.from(lib.bark(1))), 0);
});
test("resample 24 kHz -> 16 kHz keeps the pitch", () => {
  const pcm = Int16Array.from({ length: 24000 }, (_, i) => Math.round(10000 * Math.sin(2 * Math.PI * 440 * i / 24000)));
  const r = lib.resample(pcm, 24000, 16000); assert.equal(r.length, 16000);
  let z = 0; for (let i = 1000; i < 15000; i++) if (r[i - 1] < 0 && r[i] >= 0) z++; assert.ok(Math.abs(z - 440 * 14000 / 16000) <= 2, "crossings " + z);
});
test("narration: leading silence dropped, 0.25 s pad, peak 26000 (gain at most 4)", () => {
  const pcm = new Int16Array(24000 + 12000); for (let i = 0; i < 12000; i++) pcm[24000 + i] = Math.round(10000 * Math.sin(i * 0.1));
  const out = lib.narrationPcm(pcm, 24000); assert.ok(Math.abs(out.length - (8000 + 4000)) < 400, "length " + out.length);
  assert.ok(Math.abs(Math.max(...out) - 26000) < 300);
  const quiet = new Int16Array(4800).map((_, i) => Math.round(1000 * Math.sin(i * .1))); assert.ok(Math.max(...lib.narrationPcm(quiet, 24000)) <= 4100);
});
test("sha1 and base64 match Node's", () => {
  for (const n of [0, 1, 55, 56, 64, 1000, 70000]) { const u = crypto.randomBytes(n);
    assert.equal(lib.sha1(new Uint8Array(u)), crypto.createHash("sha1").update(u).digest("hex"));
    assert.equal(lib.b64enc(new Uint8Array(u)), u.toString("base64")); assert.deepEqual(Buffer.from(lib.b64dec(u.toString("base64"))), u); }
});
