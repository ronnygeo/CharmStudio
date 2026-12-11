// SPV inspection: frame count, fps, and each JPEG's frame marker (SOF0 baseline / SOF2 progressive) and sampling.
//   node tools/spv.mjs info <file.spv>...        node tools/spv.mjs extract <file.spv> <dir> [frame...]
import fs from "node:fs";
import path from "node:path";
export function readSpv(buf) {
  if (buf.toString("ascii", 0, 4) !== "SPV1") throw new Error("not SPV1");
  const n = buf.readUInt32LE(12), offs = Array.from({ length: n + 1 }, (_, i) => buf.readUInt32LE(16 + 4 * i));
  return { w: buf.readUInt16LE(4), h: buf.readUInt16LE(6), fps: buf.readUInt16LE(8), n, frames: offs.slice(0, n).map((o, i) => buf.subarray(o, offs[i + 1])) };
}
export function sof(j) {
  let i = 2; while (i + 4 < j.length) { if (j[i] !== 0xFF) { i++; continue; } const m = j[i + 1], len = j.readUInt16BE(i + 2);
    if (m >= 0xC0 && m <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(m)) return { sof: "SOF" + (m - 0xC0), h: j.readUInt16BE(i + 5), w: j.readUInt16BE(i + 7), comps: j[i + 9], sampling: j[i + 11].toString(16) };
    i += 2 + len; }
  return null;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const [cmd, ...a] = process.argv.slice(2);
  if (cmd === "info") for (const f of a) { const s = readSpv(fs.readFileSync(f)), kinds = new Set(s.frames.map(j => JSON.stringify(sof(j))));
    console.log(`${f}: ${s.n} frames ${s.w}x${s.h} @${s.fps}`, [...kinds].join(" ")); }
  if (cmd === "extract") { const s = readSpv(fs.readFileSync(a[0])), want = a.slice(2).map(Number); fs.mkdirSync(a[1], { recursive: true });
    (want.length ? want : s.frames.map((_, i) => i)).forEach(i => fs.writeFileSync(path.join(a[1], `f${String(i).padStart(3, "0")}.jpg`), s.frames[Math.min(i, s.n - 1)])); }
}
