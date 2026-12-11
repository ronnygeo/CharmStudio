// RIFF WAV (PCM16 or float32, any channels) -> {rate, pcm: Int16Array mono}.
export function decodeWav(buf) {
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WAVE") throw new Error("not a WAV file");
  let o = 12, fmt = null, data = null;
  while (o + 8 <= buf.length) { const id = buf.toString("ascii", o, o + 4); let len = buf.readUInt32LE(o + 4);
    if (id === "data" && (len === 0 || len === 0xFFFFFFFF || o + 8 + len > buf.length)) len = buf.length - o - 8;   // streamed WAVs
    if (id === "fmt ") fmt = { format: buf.readUInt16LE(o + 8), ch: buf.readUInt16LE(o + 10), rate: buf.readUInt32LE(o + 12), bits: buf.readUInt16LE(o + 22) };
    if (id === "data") { data = buf.subarray(o + 8, o + 8 + len); break; }
    o += 8 + len + (len & 1); }
  if (!fmt || !data) throw new Error("WAV without fmt or data");
  const fmtCode = fmt.format === 0xFFFE ? (fmt.bits === 32 ? 3 : 1) : fmt.format, bps = fmt.bits / 8, n = Math.floor(data.length / bps / fmt.ch), pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) { let s = 0;
    for (let c = 0; c < fmt.ch; c++) { const at = (i * fmt.ch + c) * bps;
      s += fmtCode === 3 ? data.readFloatLE(at) * 32767 : bps === 2 ? data.readInt16LE(at) : bps === 4 ? data.readInt32LE(at) / 65536 : (data[at] - 128) * 256; }
    pcm[i] = Math.max(-32768, Math.min(32767, Math.round(s / fmt.ch))); }
  return { rate: fmt.rate, pcm };
}
