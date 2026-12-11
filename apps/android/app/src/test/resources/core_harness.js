// Runs a core bundle the way the WebView does: window.charmNative/CharmNative, then the app's calls.
// usage: node core_harness.js <charm-core.js> <story.md> <voice 0|1>
const fs = require('fs');
globalThis.window = globalThis;
const out = (o) => process.stdout.write(JSON.stringify(o) + '\n');
globalThis.CharmNative = { post(s) {
  const m = JSON.parse(s);
  out(m.type === 'file' ? { type: 'file', path: m.path, b64: m.b64 } : m);
  if (m.type === 'voice') setTimeout(() => window.charmCore.voiceResult({ id: m.id, sampleRate: 24000, pcm16: Buffer.from(new Int16Array(2400).buffer).toString('base64') }), 1);
  if (m.type === 'done' || m.type === 'error') setTimeout(() => process.exit(0), 20);
} };
eval(fs.readFileSync(process.argv[2], 'utf8'));
const story = fs.readFileSync(process.argv[3], 'utf8');
window.charmCore.validate({ story }).then((r) => { out({ type: 'validated', id: 1, result: r }); return window.charmCore.build({ story, voice: process.argv[4] === '1' }); });
