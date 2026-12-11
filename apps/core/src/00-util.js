/* Shared helpers. Every src file is concatenated into one IIFE (bundle.mjs), so these are plain locals. */
const R=i=>{const x=Math.sin(i*127.1+311.7)*43758.5453;return x-Math.floor(x)};  // seeded 0..1, as index.html
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const hx=c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const mix=(a,b,k)=>{const A=hx(a),B=hx(b);return"rgb("+A.map((v,i)=>Math.round(v+(B[i]-v)*k)).join(",")+")"};
const pad2=n=>String(n).padStart(2,"0");

// The charm's font is ASCII: fold typographic characters, then drop anything else outside printable ASCII.
function fold(s){
  return String(s).replace(/…/g,"...").replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,"-")
    .replace(/[ ]/g," ").normalize("NFKD").replace(/[̀-ͯ]/g,"").replace(/[^\x20-\x7e]/g,"");
}
const withName=(s,name)=>String(s).replace(/\{n\}/g,name);
// How a line is said: only the ellipses become pauses.
const spoken=s=>s.replace(/\.\.\./g,", ");

// Deterministic noise for the bark, so two builds of one story are byte-identical.
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296}}

const B64="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function b64enc(u8){
  let out="",i=0;const n=u8.length;
  for(;i+2<n;i+=3){const v=u8[i]<<16|u8[i+1]<<8|u8[i+2];out+=B64[v>>18&63]+B64[v>>12&63]+B64[v>>6&63]+B64[v&63]}
  if(i<n){const v=u8[i]<<16|(i+1<n?u8[i+1]<<8:0);out+=B64[v>>18&63]+B64[v>>12&63]+(i+1<n?B64[v>>6&63]:"=")+"="}
  return out;
}
function b64dec(s){
  s=String(s).replace(/[^A-Za-z0-9+/]/g,"");const out=new Uint8Array(Math.floor(s.length*3/4));let o=0,v=0,b=0;
  for(let i=0;i<s.length;i++){v=v<<6|B64.indexOf(s[i]);b+=6;if(b>=8){b-=8;out[o++]=v>>b&255}}
  return out.subarray(0,o);
}
const utf8=s=>new TextEncoder().encode(s);

// SHA-1 in plain JS: crypto.subtle is missing in non-secure WebView origins (file://).
function sha1(u8){
  const n=u8.length,words=((n+8>>6)+1)*16,w=new Uint32Array(words);
  for(let i=0;i<n;i++)w[i>>2]|=u8[i]<<(24-(i&3)*8);
  w[n>>2]|=0x80<<(24-(n&3)*8);w[words-1]=n*8>>>0;w[words-2]=Math.floor(n/0x20000000);
  let h0=0x67452301,h1=0xEFCDAB89,h2=0x98BADCFE,h3=0x10325476,h4=0xC3D2E1F0;const m=new Uint32Array(80);
  for(let j=0;j<words;j+=16){
    for(let i=0;i<16;i++)m[i]=w[j+i];
    for(let i=16;i<80;i++){const x=m[i-3]^m[i-8]^m[i-14]^m[i-16];m[i]=x<<1|x>>>31}
    let a=h0,b=h1,c=h2,d=h3,e=h4;
    for(let i=0;i<80;i++){
      const f=i<20?(b&c|~b&d):i<40?b^c^d:i<60?(b&c|b&d|c&d):b^c^d,k=i<20?0x5A827999:i<40?0x6ED9EBA1:i<60?0x8F1BBCDC:0xCA62C1D6;
      const t=((a<<5|a>>>27)+f+e+k+m[i])>>>0;e=d;d=c;c=b<<30|b>>>2;b=a;a=t;
    }
    h0=h0+a>>>0;h1=h1+b>>>0;h2=h2+c>>>0;h3=h3+d>>>0;h4=h4+e>>>0;
  }
  return[h0,h1,h2,h3,h4].map(v=>v.toString(16).padStart(8,"0")).join("");
}
function concatBytes(parts){let n=0;for(const p of parts)n+=p.length;const out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length}return out}
const dlog=(...a)=>{if(typeof console!=="undefined"&&CORE_DEBUG)console.log("CharmCore:",...a)};
let CORE_DEBUG=false;
