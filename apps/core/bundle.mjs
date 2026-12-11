// Bundles src/*.js (in name order) into dist/charm-core.js, one IIFE; writes dist/index.html, dist/preview.html
// and demo/stories.js (the sample stories as a script, because a page opened from disk can't fetch files).
//   node bundle.mjs
// Plain ES2019 for WKWebView and Android WebView: the check below fails the bundle on newer syntax.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url)), SRC = path.join(HERE, "src"), DIST = path.join(HERE, "dist");
const files = fs.readdirSync(SRC).filter(f => /^\d\d-.*\.js$/.test(f)).sort();
const NEWER = [[/\?\.(?![0-9])/, "optional chaining ?."], [/\?\?/, "nullish ??"], [/(\|\||&&|\?\?)=/, "logical assignment"],
  [/\b\d+_\d+\b/, "numeric separator"], [/\.replaceAll\(/, "replaceAll"], [/\.matchAll\(/, "matchAll"], [/\.at\(-?\d/, ".at()"],
  [/Promise\.allSettled/, "Promise.allSettled"], [/\bstatic\s*\{/, "static block"], [/^\s*#\w+\s*[=;]/m, "private field"]];
let body = "";
for (const f of files) {
  const s = fs.readFileSync(path.join(SRC, f), "utf8");
  s.split("\n").forEach((l, i) => { const code = l.replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, '""');
    for (const [re, what] of NEWER) if (re.test(code)) throw new Error(`${f}:${i + 1}: ${what} is newer than ES2019`); });
  body += `// ---- ${f}\n${s}\n`;
}
const out = `/* charm-core.js: the Charm Studio core, bundled from apps/core/src by bundle.mjs. Do not edit. */\n` +
  `(function(root){"use strict";\n${body}\nroot.charmCore=charmCore;root.charmLib=charmLib;\n})(typeof window!=="undefined"?window:this);\n`;
fs.mkdirSync(DIST, { recursive: true });
fs.writeFileSync(path.join(DIST, "charm-core.js"), out);
execFileSync(process.execPath, ["--check", path.join(DIST, "charm-core.js")]);
fs.writeFileSync(path.join(DIST, "index.html"), `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Charm core</title></head>
<body style="margin:0;background:#000"><script src="charm-core.js"></script></body></html>
`);
const pv = path.join(HERE, "preview");
const html = fs.readFileSync(path.join(pv, "preview.html"), "utf8").replace("<!--PREVIEW_JS-->", "<script>\n" + fs.readFileSync(path.join(pv, "preview.js"), "utf8") + "</script>");
fs.writeFileSync(path.join(DIST, "preview.html"), html);
const DEMO = { lab: "christmas-lab.md", tour: "hello-charm.md", kitchen: "christmas-kitchen.md" };
const told = Object.entries(DEMO).map(([k, f]) => `${JSON.stringify(k)}: ${JSON.stringify(fs.readFileSync(path.join(HERE, "stories", f), "utf8"))}`);
fs.writeFileSync(path.join(HERE, "../../demo/stories.js"), `/* Made from apps/core/stories by bundle.mjs. Do not edit. */\nwindow.CHARM_STORIES={\n${told.join(",\n")}\n};\n`);
console.log(`dist/charm-core.js ${(out.length / 1024).toFixed(0)} KB from ${files.length} files; dist/index.html; dist/preview.html; demo/stories.js`);
