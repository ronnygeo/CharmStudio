// Packed files (CONTRACTS §2f): lossless deflate, "EQZ1" + u32 length; the charm inflates them on open.
import test from "node:test";
import assert from "node:assert/strict";
import zlib from "node:zlib";
import { lib } from "./core.mjs";

const clip = () => { const b = new Uint8Array(60000); for (let i = 0; i < b.length; i++) b[i] = (i % 97) ^ (i >> 9); return b; };

test("a packed file unpacks to exactly the same bytes", async () => {
  const raw = clip(), p = await lib.packFile(raw);
  assert.ok(p.length < raw.length / 2, "repetitive bytes shrink: " + p.length);
  assert.deepEqual([...p.subarray(0, 4)], [0x45, 0x51, 0x5A, 0x31]);
  assert.equal(p[4] | p[5] << 8 | p[6] << 16 | p[7] << 24, raw.length);
  assert.deepEqual(Buffer.from(await lib.unpackFile(p)), Buffer.from(raw));
});

test("the body is raw deflate, as the charm's ROM tinfl reads it", async () => {
  const raw = clip(), p = await lib.packFile(raw);
  assert.deepEqual(zlib.inflateRawSync(Buffer.from(p.subarray(8))), Buffer.from(raw));
});

test("bytes that do not shrink stay plain, and plain bytes unpack to themselves", async () => {
  const noise = new Uint8Array(4096); for (let i = 0, s = 7; i < noise.length; i++) { s = (s * 1103515245 + 12345) >>> 0; noise[i] = s >>> 24; }
  const p = await lib.packFile(noise);
  assert.equal(lib.isPacked(p), false); assert.deepEqual(Buffer.from(await lib.unpackFile(p)), Buffer.from(noise));
});

test("the charm fit counts LittleFS blocks, folders and a 2% margin", () => {
  const f = lib.charmFit([{ path: "/story.json", size: 10 }, { path: "/c/c01/scene.spv", size: 4097 }, { path: "/c/c01/v0.spa", size: 4096 }]);
  // blocks: 1 + 2 + 1 = 4; folders "/", "/c", "/c/c01" = 3 -> 6; superblock 2 -> 12
  assert.equal(f.need, 12); assert.equal(f.blocks, 7136); assert.equal(f.cap, Math.floor(7136 * 0.98));
});
