// Charm Studio core on the Mac: the same dist/ the apps load, in headless Chrome; voices from Kokoro on this Mac.
//   node cli.mjs validate <story.md> [--today 2026-11-17]
//   node cli.mjs build <story.md> --out <dir> [--no-voice] [--no-pack] [--q 0.52] [--today 2026-11-17]
// Writes the pack summary (path, sha1, size per file) to <dir>.pack.json, outside the folder the charm gets.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { openPage } from "./tools/chrome.mjs";
import { decodeWav } from "./tools/wav.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), DIST = path.join(HERE, "dist");
const [cmd, file, ...rest] = process.argv.slice(2), A = {};
for (let i = 0; i < rest.length; i++) if (rest[i].startsWith("--")) A[rest[i].slice(2)] = rest[i + 1] && !rest[i + 1].startsWith("--") ? rest[++i] : true;
if (!cmd || !file || !["validate", "build"].includes(cmd)) { console.error("usage: node cli.mjs validate|build <story.md> [--out dir] [--no-voice]"); process.exit(2); }
const story = fs.readFileSync(file, "utf8");

function core() {                       // validation needs no DOM: run the bundle in Node
  const ctx = { console, TextEncoder }; vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(DIST, "charm-core.js"), "utf8"), ctx); return ctx.charmLib;
}
const kb = b => (b / 1048576).toFixed(1) + " MB";
const v = core().checkStory(story, { today: A.today ? new Date(A.today + "T12:00") : undefined });
for (const e of v.errors) console.log(`${file}:${e.line}: error: ${e.msg}`);
for (const w of v.warnings) console.log(`${file}:${w.line}: warning: ${w.msg}`);
const P = v.plan;
console.log(`plan: ${P.chapters} chapters, ${P.places} places, ${P.fx} surprises, ${P.lines} spoken lines, ${P.frames} frames, about ${kb(P.bytes)} of ${kb(0x1BE0000)}`);
if (cmd === "validate" || !v.ok) process.exit(v.ok ? 0 : 1);

// ---------- build ----------
if (!A.out) { console.error("build needs --out <dir>"); process.exit(2); }
const OUT = path.resolve(A.out);
if (fs.existsSync(OUT) && fs.readdirSync(OUT).length && !fs.existsSync(path.join(OUT, "story.json"))) { console.error(`${OUT} is not empty and not a build folder; refusing to clear it`); process.exit(2); }
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const VOICE_SPEED = 0.9, TTS = "http://127.0.0.1:8880/v1/audio/speech";
const CACHES = [path.join(HERE, ".voice-cache"), path.resolve(HERE, "../../out/voice-cache")]; fs.mkdirSync(CACHES[0], { recursive: true });
let ttsUp = true;
async function speak(text, voice, speed) {     // -> {sampleRate, pcm16 b64} or null; cached by voice, speed and text
  const name = crypto.createHash("sha1").update(voice + (speed || VOICE_SPEED) + text).digest("hex") + ".wav";
  let hit = CACHES.map(d => path.join(d, name)).find(f => fs.existsSync(f));
  if (!hit && ttsUp) {
    try {
      const r = await fetch(TTS, { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: "mlx-community/Kokoro-82M-bf16", input: text, voice, speed: speed || VOICE_SPEED, response_format: "wav" }) });
      if (!r.ok) throw new Error("HTTP " + r.status);
      hit = path.join(CACHES[0], name); fs.writeFileSync(hit, Buffer.from(await r.arrayBuffer()));
    } catch (e) { ttsUp = false; console.warn(`\nnarration skipped: the voice service at ${TTS} did not answer (${e.message})`); }
  }
  if (!hit) return null;
  const w = decodeWav(fs.readFileSync(hit));
  return { sampleRate: w.rate, pcm16: Buffer.from(w.pcm.buffer, w.pcm.byteOffset, w.pcm.byteLength).toString("base64") };
}
const page = await openPage(path.join(DIST, "index.html"));
const t0 = Date.now(); let status = 0, last = "";
const finished = new Promise(resolve => {
  page.on(async m => {
    if (m.method !== "Runtime.bindingCalled" || m.params.name !== "cliPost") return;
    const msg = JSON.parse(m.params.payload);
    if (msg.type === "file") { const f = path.join(OUT, msg.path); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(msg.b64, "base64")); }
    else if (msg.type === "progress") { const s = `${msg.phase} ${msg.done}/${msg.total}`; if (s !== last) { last = s; process.stdout.write(`\r${s}          `); } }
    else if (msg.type === "voice") { const r = await speak(msg.text, msg.voice, msg.speed);
      await page.evaluate(`charmCore.voiceResult(${JSON.stringify({ id: msg.id, sampleRate: r ? r.sampleRate : 16000, pcm16: r ? r.pcm16 : "" })})`); }
    else if (msg.type === "done") { fs.writeFileSync(OUT + ".pack.json", JSON.stringify(msg.pack, null, 1)); resolve(msg.pack); }
    else if (msg.type === "error") { console.error("\nbuild failed:", msg.message); status = 1; resolve(null); }
  });
});
try {
  await page.send("Runtime.addBinding", { name: "cliPost" });
  await page.evaluate("window.charmNative={post:function(s){cliPost(s)}};true");
  await page.evaluate(`charmCore.build(${JSON.stringify({ story, voice: !A["no-voice"], pack: !A["no-pack"], quality: +(A.q || 0.52), today: A.today })});true`);
  const pack = await finished;
  if (pack) {
    const bytes = pack.files.reduce((a, f) => a + Math.ceil(f.size / 4096) * 4096, 0);
    console.log(`\nbuilt ${pack.files.length} files, ${kb(bytes)}, ${pack.fit.need} of ${pack.fit.blocks} blocks on the charm (${pack.fit.pct}%; the limit is ${pack.fit.cap}), in ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${OUT}`);
  }
} finally { await page.close(); }
process.exit(status);
