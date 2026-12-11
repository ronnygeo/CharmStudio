// The whole story on one page: every chapter in order with its date, the hunt and the find as the charm
// shows them, every line read aloud, and the home world. Built from a finished build folder, so it is
// exactly what the charm plays.
//   node tools/storyboard.mjs <build dir> <story.md> <out.html>
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const [dir, mdPath, out] = process.argv.slice(2);
if (!dir || !mdPath || !out) { console.error("usage: node tools/storyboard.mjs <build dir> <story.md> <out.html>"); process.exit(2); }
const S = JSON.parse(fs.readFileSync(path.join(dir, "story.json"), "utf8"));
const md = fs.readFileSync(mdPath, "utf8");

// A frame from an SPV clip as a data: URI ("SPV1" header, u32 offsets, baseline JPEGs).
function frame(rel, which) {
  const f = path.join(dir, rel);
  if (!fs.existsSync(f)) return "";
  let b = fs.readFileSync(f);
  if (b.subarray(0, 4).toString() === "EQZ1") b = zlib.inflateRawSync(b.subarray(8));   // a packed clip (CONTRACTS §2f)
  const n = b.readUInt32LE(12);
  const i = which === "last" ? n - 1 : which === "mid" ? Math.floor(n / 2) : 0;
  const a = b.readUInt32LE(16 + 4 * i), z = b.readUInt32LE(20 + 4 * i);
  return "data:image/jpeg;base64," + b.subarray(a, z).toString("base64");
}
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
// Sound names as the story file writes them (story.json keeps only paths).
const soundOf = id => { const m = new RegExp("\\nid: " + id + "\\n(?:[^#\\n][^\\n]*\\n)*?sound: ([^\\n]+)").exec(md); return m ? m[1].trim() : ""; };
const SOUND = { whoosh: "whoosh and bells", fireworks: "whistle, boom, crackle", roar: "a friendly rawr", chimes: "glass chimes",
  honk: "car horn", bark: "a dog's bark", none: "" };
const soundLabel = s => s.startsWith("musicbox") ? "music box carol " + (+s.split(":")[1] + 1) : (SOUND[s] != null ? SOUND[s] : s);

const DAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const when = w => {
  if (w.date) { const d = new Date(w.date + "T12:00"); return { day: DAY[d.getDay()], date: MON[d.getMonth()] + " " + d.getDate(), key: w.date }; }
  if (w.after) return { day: "after", date: w.after, key: "" };
  return { day: "event", date: w.event, key: "" };
};
const shards = S.chapters.filter(c => /^Shard \d+ of/.test(c.after || "") || /shards are home/i.test(c.after || "")).length;

const chapter = (c, i) => {
  const w = when(c.when), lead = !/^Door \d+/.test(c.letter || "") && w.key < "2026-12-01";
  const snd = soundLabel(soundOf(c.id) || (c.sound ? "musicbox:0" : "none"));
  return `<article class="ch${lead ? " lead" : ""}" id="${esc(c.id)}">
  <div class="when"><span class="d">${esc(w.day)}</span><span class="n">${esc(w.date)}</span></div>
  <div class="pics"><figure><img alt="The hunt" src="${frame(c.dir + "/scene.spv", "mid")}"><figcaption>the hunt</figcaption></figure>
    <figure><img alt="The find" src="${frame(c.dir + "/found.spv", "last")}"><figcaption>${c.find.taps} taps: found</figcaption></figure></div>
  <div class="txt"><h3>${esc(c.title)}${c.finale ? ' <span class="tag">finale</span>' : ""}</h3><p class="letter">${esc(c.letter)}</p>
    ${(c.acts || []).map((a, k) => `<div class="act"><img alt="Act ${k + 1}" src="${frame(a.clip, "mid")}"><div><p class="an">Act ${k + 1}</p>
      <ol>${a.pages.map(p => `<li>${esc(p)}</li>`).join("")}</ol><p class="found">${esc(a.reveal)}</p></div></div>`).join("")}
    ${(c.acts || []).length ? '<p class="an">Then the main hunt</p>' : ""}
    <ol>${c.pages.map(p => `<li>${esc(p)}</li>`).join("")}</ol>
    <p class="found">${esc(c.found)}</p><p class="after">${esc(c.after)}</p>
    ${snd ? `<p class="snd">♪ ${esc(snd)}</p>` : ""}</div>
</article>`;
};
const place = p => `<figure class="pl"><img alt="${esc(p.id)}" src="${frame(p.clip, "mid")}"><figcaption><b>${esc(p.id === "home" ? "Home" : p.id)}</b> ${esc(p.words)}</figcaption></figure>`;
const fx = ([id, f]) => `<figure class="pl"><img alt="${esc(id)}" src="${frame(f.clip, "mid")}"><figcaption><b>${esc(id.replace(/-/g, " "))}</b> ${esc(f.words)}${soundOf(id) ? ` <span class="snd">♪ ${esc(soundLabel(soundOf(id)))}</span>` : ""}</figcaption></figure>`;

const first = S.chapters.find(c => c.when.date), last = [...S.chapters].reverse().find(c => c.when.date);
const html = `<title>${esc(S.title)} Storyboard</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700&family=Nunito+Sans:wght@400;600;700&display=swap">
<style>
/* Layout: a night-sky timeline, one row per day: the date, the charm's two moments as domes, the words. */
:root{--sky:#0e0b1a;--panel:#18132b;--line:#2c2550;--ink:#efe9ff;--dim:#a89fc9;--gold:#f0c86e;--star:#fff7cf;--teal:#4fd1b8;
  --display:"Fraunces",Georgia,serif;--body:"Nunito Sans",system-ui,sans-serif;color-scheme:dark}
body{background:var(--sky);color:var(--ink);font:16px/1.55 var(--body);margin:0}
.wrap{max-width:1040px;margin:0 auto;padding-block:40px 64px;padding-left:max(16px,env(safe-area-inset-left,0px));padding-right:max(16px,env(safe-area-inset-right,0px));display:grid;gap:28px}
header{display:grid;gap:8px}
h1{font:700 clamp(32px,5vw,52px)/1.05 var(--display);color:var(--gold);margin:0;text-wrap:balance}
.sub{color:var(--dim);margin:0;max-width:62ch}
.facts{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px}
.facts span{border:1px solid var(--line);border-radius:999px;padding:4px 12px;font-size:13px;color:var(--ink);font-variant-numeric:tabular-nums}
h2{font:700 13px/1 var(--body);letter-spacing:.14em;text-transform:uppercase;color:var(--teal);margin:12px 0 0}
.ch{display:grid;grid-template-columns:92px minmax(0,300px) minmax(0,1fr);gap:20px;align-items:start;padding:18px 0;border-top:1px solid var(--line)}
.ch.lead .when .n{color:var(--teal)}
.when{display:grid;gap:2px;position:sticky;top:env(safe-area-inset-top,0px)}
.when .d{font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--dim)}
.when .n{font:700 22px/1.1 var(--display);color:var(--gold);font-variant-numeric:tabular-nums}
.pics{display:grid;grid-template-columns:1fr 1fr;gap:10px}
figure{margin:0;display:grid;gap:4px}
img{width:100%;max-width:100%;aspect-ratio:466/284;object-fit:cover;border-radius:50% 50% 10px 10px/62% 62% 10px 10px;background:#000;display:block}
figcaption{font-size:12px;color:var(--dim);text-align:center}
.txt h3{font:700 21px/1.2 var(--display);margin:0 0 4px;color:var(--star)}
.letter{margin:0 0 6px;color:var(--gold);font-weight:600}
ol{margin:0 0 8px;padding-left:20px;display:grid;gap:2px}
.found{margin:0;color:var(--star)}.after{margin:0;color:var(--teal);font-weight:600}
.snd{margin:6px 0 0;font-size:13px;color:var(--dim)}
.act{display:grid;grid-template-columns:120px minmax(0,1fr);gap:12px;align-items:start;margin:8px 0 10px;padding:10px;border:1px solid var(--line);border-radius:12px}
.act img{border-radius:50% 50% 8px 8px/62% 62% 8px 8px}
.an{margin:0 0 4px;font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--teal);font-weight:700}
.tag{font:700 11px/1 var(--body);letter-spacing:.1em;text-transform:uppercase;color:var(--sky);background:var(--gold);border-radius:999px;padding:4px 8px;vertical-align:middle}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:16px}
.pl figcaption{text-align:left;font-size:13px;color:var(--ink)}
.pl figcaption b{color:var(--gold);text-transform:capitalize;margin-right:4px}
.pl .snd{display:block;margin-top:2px}
@media (max-width:720px){.ch{grid-template-columns:1fr;gap:10px}.when{position:static;display:flex;gap:10px;align-items:baseline}}
</style>
<div class="wrap">
<header>
  <h1>${esc(S.title)}</h1>
  <p class="sub">${esc(S.banner.words)}. Every day of the story as the charm plays it: the hunt, the find, and every line read aloud.</p>
  <div class="facts"><span>${S.chapters.length} chapters</span><span>${shards} shards</span>
    <span>${esc(first ? when(first.when).date : "")} – ${esc(last ? when(last.when).date : "")}</span>
    <span>${S.places.length} places · ${Object.keys(S.fx).length} sky surprises</span></div>
</header>
<h2>Before it begins</h2>
<p class="sub">Until the first chapter, the charm shows the home world with the countdown: “${esc(S.countdown.words.replace("%d", "N"))}”</p>
<h2>The chapters</h2>
${S.chapters.map(chapter).join("\n")}
<h2>The home world</h2>
<div class="grid">${S.places.map(place).join("")}</div>
<h2>Sky surprises</h2>
<div class="grid">${Object.entries(S.fx).map(fx).join("")}</div>
</div>`;
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, html);
console.log(`${out}: ${(html.length / 1024) | 0} KB, ${S.chapters.length} chapters`);
