/* Packed files (CONTRACTS §2f): "EQZ1", u32 LE unpacked length, then a raw deflate stream. The charm inflates a
   packed .spv/.spa into PSRAM when it opens it (the S3 ROM's tinfl), so every byte comes back exactly.
   Deflate comes from the WebView's own CompressionStream; where there is none, files stay unpacked (still valid). */
const PACK_MAGIC=[0x45,0x51,0x5A,0x31];
const packs=p=>/\.(spv|spa|wav)$/.test(p);   // wav: the sound effects (§2f)
async function streamBytes(bytes,ts){return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(ts)).arrayBuffer())}
async function packFile(bytes){
  if(typeof CompressionStream==="undefined")return bytes;
  const z=await streamBytes(bytes,new CompressionStream("deflate-raw"));
  if(z.length+8>=bytes.length)return bytes;                       // nothing gained: keep it plain
  const out=new Uint8Array(8+z.length),n=bytes.length;out.set(PACK_MAGIC);
  out[4]=n&255;out[5]=n>>8&255;out[6]=n>>16&255;out[7]=n>>>24;out.set(z,8);return out;
}
const isPacked=b=>b.length>8&&PACK_MAGIC.every((m,i)=>b[i]===m);
async function unpackFile(bytes){
  if(!isPacked(bytes))return bytes;
  const n=bytes[4]|bytes[5]<<8|bytes[6]<<16|(bytes[7]<<24>>>0),out=await streamBytes(bytes.subarray(8),new DecompressionStream("deflate-raw"));
  if(out.length!==n)throw new Error("a packed file unpacked to "+out.length+" bytes, not "+n);
  return out;
}
