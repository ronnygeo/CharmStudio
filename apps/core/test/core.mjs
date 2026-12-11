// Loads dist/charm-core.js in a Node vm (no DOM): the pure parts (parser, validator, writers) run as in the WebView.
import fs from "node:fs";
import vm from "node:vm";
export const ROOT = new URL("..", import.meta.url).pathname;
// The WebView has Blob, Response and the compression streams (§2f packing).
const ctx = { TextEncoder, console, Blob, Response, CompressionStream, DecompressionStream }; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(ROOT + "dist/charm-core.js", "utf8"), ctx);
export const lib = ctx.charmLib, core = ctx.charmCore;
export const story = name => fs.readFileSync(ROOT + "stories/" + name, "utf8");
export const TODAY = new Date("2026-11-17T12:00");
export const mini = (body, fm = "charm: 1\ntitle: T") => `---\n${fm}\n---\n${body}`;
export const ch = (extra = "") => `## Chapter: One\nwhen: 2026-12-05\nscene: cave\nletter: Hi.\npages:\n- A page.\nfound: Yes!\n${extra}`;
// vm objects come from another realm: compare them as plain JSON.
export const plain = x => JSON.parse(JSON.stringify(x));
