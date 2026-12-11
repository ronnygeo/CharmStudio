/* charm-core.js: the Charm Studio core, bundled from apps/core/src by bundle.mjs. Do not edit. */
(function(root){"use strict";
// ---- 00-util.js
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

// ---- 10-parse.js
/* The Charm Story format (CONTRACTS.md §1): YAML-ish front matter, then "## Kind: title" sections of key: value
   lines. A deliberately small reader: scalars, flow maps {x: 1}, flow lists [1,2], "- item" lists, and a fenced
   ```svg block (after "scene: |" or "scene:"). Every value keeps its line number for errors. */
const TEXT_KEYS={title:1,letter:1,found:1,after_found:1,words:1,banner:1,child:1,pages:1};
function unquote(s){s=s.trim();if(s.length>1&&(s[0]==='"'&&s.endsWith('"')||s[0]==="'"&&s.endsWith("'")))return s.slice(1,-1).replace(/\\"/g,'"');return s}
function stripComment(s){const m=s.match(/^((?:[^"'#]|"[^"]*"|'[^']*')*?)\s+#.*$/);return m?m[1]:s.replace(/^#.*$/,"")}

function parseStory(text){
  const errors=[],warnings=[];
  let lines=String(text).replace(/\r\n?/g,"\n").split("\n");
  // Models often wrap the whole file in ```markdown fences: drop an outer fence.
  let first=lines.findIndex(l=>l.trim()!=="");
  if(first>=0&&/^```(markdown|md)?\s*$/.test(lines[first].trim())){
    let last=lines.length-1;while(last>first&&lines[last].trim()==="")last--;
    if(lines[last].trim()==="```"){lines[first]="";lines[last]=""}
  }
  const out={meta:{},sections:[],errors,warnings};
  let i=0;while(i<lines.length&&lines[i].trim()==="")i++;
  if(i>=lines.length||lines[i].trim()!=="---"){errors.push({line:i+1,msg:"the story must start with front matter (a line with ---)"});return out}
  const metaStart=i+1;i++;
  const meta=[];
  while(i<lines.length&&lines[i].trim()!=="---"){meta.push([i+1,lines[i]]);i++}
  if(i>=lines.length){errors.push({line:metaStart,msg:"the front matter is not closed with ---"});return out}
  i++;
  out.meta=readBlock(meta,errors);
  // "### Act: title" inside a chapter starts one of its acts (CONTRACTS §2e); its lines go to the act.
  let cur=null,body=[],act=null;
  const flush=()=>{if(cur){cur.keys=readBlock(body,errors);(cur.acts||[]).forEach(a=>{a.keys=readBlock(a.rows,errors);delete a.rows});out.sections.push(cur)}act=null};
  for(;i<lines.length;i++){
    const l=lines[i],m=l.match(/^##\s+([A-Za-z]+)\s*(?::\s*(.*))?$/),am=l.match(/^###\s+Act\s*:\s*(.*)$/i);
    if(m&&!l.startsWith("###")){flush();cur={kind:m[1].toLowerCase(),title:unquote(m[2]||""),line:i+1};body=[];continue}
    if(am&&cur){act={title:unquote(am[1]||""),line:i+1,rows:[]};(cur.acts=cur.acts||[]).push(act);continue}
    if(act){act.rows.push([i+1,l]);continue}
    if(cur)body.push([i+1,l]);
    else if(l.trim()&&!/^#\s/.test(l.trim())&&!/^<!--/.test(l.trim()))warnings.push({line:i+1,msg:"text before the first ## section is ignored"});
  }
  flush();
  return out;
}

// A block of "key: value" lines -> {key: {v, line}}. Lists become arrays, fenced svg a string.
function readBlock(rows,errors){
  const keys={};
  for(let r=0;r<rows.length;r++){
    const[ln,raw]=rows[r];if(raw.trim()===""||/^#(\s|$)/.test(raw.trim()))continue;
    if(/^\s*<!--/.test(raw))continue;
    const m=raw.match(/^\s*([A-Za-z_][\w-]*)\s*:\s?(.*)$/);
    if(!m){if(raw.trim().startsWith("-"))errors.push({line:ln,msg:"a list item without a key above it (pages:?)"});
      else errors.push({line:ln,msg:"expected \"key: value\", got: "+raw.trim().slice(0,40)});continue}
    const key=m[1].toLowerCase().replace(/-/g,"_");let v=m[2];
    v=TEXT_KEYS[key]?v.replace(/\s{2,}#\s.*$/,""):stripComment(v);   // words keep a "#" unless it follows 2+ spaces
    v=v.trim();
    if(keys[key])errors.push({line:ln,msg:"\""+key+"\" is given twice (first on line "+keys[key].line+")"});
    // a fenced block: "key: |" or "key:" then ```lang ... ```
    let nx=r+1;while(nx<rows.length&&rows[nx][1].trim()==="")nx++;
    if((v==="|"||v==="")&&nx<rows.length&&/^\s*```/.test(rows[nx][1])){
      const fence=[];let k=nx+1,closed=false;
      for(;k<rows.length;k++){if(/^\s*```\s*$/.test(rows[k][1])){closed=true;break}fence.push(rows[k][1])}
      if(!closed)errors.push({line:rows[nx][0],msg:"the ``` block is never closed"});
      keys[key]={v:dedent(fence).join("\n"),line:ln,fenced:rows[nx][1].trim().slice(3).trim()||"text"};r=k;continue;
    }
    if(v==="|"){const blk=[];let k=r+1;for(;k<rows.length&&(/^\s+\S/.test(rows[k][1])||rows[k][1].trim()==="");k++)blk.push(rows[k][1]);
      keys[key]={v:dedent(blk).join("\n").trim(),line:ln};r=k-1;continue}
    if(v===""){                       // a "- item" list follows (or nothing)
      const items=[];let k=r+1;
      for(;k<rows.length;k++){const t=rows[k][1];if(t.trim()==="")continue;const im=t.match(/^\s*-\s+(.*)$/);if(!im)break;items.push({v:unquote(im[1]),line:rows[k][0]})}
      keys[key]=items.length?{v:items.map(x=>x.v),line:ln,items}:{v:"",line:ln};r=k-1;continue;
    }
    if(v.startsWith("[")&&v.endsWith("]")&&key!=="pages")keys[key]={v:v.slice(1,-1).split(",").map(x=>unquote(x)).filter(x=>x!==""),line:ln,flow:true};
    else if(v.startsWith("[")&&key==="pages")keys[key]={v:splitFlow(v.slice(1,-1)).map(unquote),line:ln};
    else if(v.startsWith("{")&&v.endsWith("}")){const o={};for(const part of splitFlow(v.slice(1,-1))){const kv=part.match(/^\s*(\w+)\s*:\s*(.*)$/);if(kv)o[kv[1].toLowerCase()]=unquote(kv[2]);else errors.push({line:ln,msg:"cannot read \""+part.trim()+"\" in {…}"})}keys[key]={v:o,line:ln,map:true}}
    else keys[key]={v:unquote(v),line:ln};
  }
  return keys;
}
function splitFlow(s){const out=[];let cur="",q="";for(const ch of s){if(q){cur+=ch;if(ch===q)q="";continue}if(ch==='"'||ch==="'"){q=ch;cur+=ch;continue}if(ch===","){out.push(cur);cur="";continue}cur+=ch}if(cur.trim())out.push(cur);return out.map(x=>x.trim())}
function dedent(rows){const ind=Math.min(...rows.filter(l=>l.trim()).map(l=>l.match(/^\s*/)[0].length).concat([1e9]));return rows.map(l=>l.slice(ind===1e9?0:ind))}

// ---- 12-validate.js
/* parse -> a checked story model + the build plan. Errors carry the story's line numbers. */
const STORY_BYTES=0x1BE0000;            // the charm's story area (LittleFS in firmware/StoryPin/partitions.csv)
const MAX_LINE=60;
const KNOWN={
  meta:["charm","title","narrator","voices","door","companion","child","banner","countdown","start","music","carols_from","home_time"],
  chapter:["id","when","scene","find","letter","pages","found","after_found","sound","music","spots","finale","finale_fx","epilogue","magic_word","found_scene"],
  act:["scene","pages","find","reveal","reveal2","music","spots"],
  place:["id","from","zone","scene","words","music","spots","chore","rest","more_words","alive","steps","step_words","step_fx","looks","cook","cook_words","sad","call","misses","grows","grown","deal","arrives","locked","arrived"],
  surprise:["id","in","zone","scene","words","sound"],
  home:["scene","words","music","guest","guest_words"],
};
const ID_RE=/^[a-z0-9][a-z0-9_-]{0,23}$/;
const slug=s=>fold(s).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"").slice(0,24)||"x";
const LEADUP_RE=/\bsleeps? until\b/i;      // an after line counting sleeps marks a lead-up day

function checkStory(text,opts){
  opts=opts||{};
  const p=parseStory(text),errors=p.errors.slice(),warnings=p.warnings.slice();
  const err=(line,msg)=>errors.push({line:line||0,msg}),warn=(line,msg)=>warnings.push({line:line||0,msg});
  const M=p.meta,mv=k=>M[k]?M[k].v:undefined;
  for(const k of Object.keys(M))if(KNOWN.meta.indexOf(k)<0)warn(M[k].line,"unknown front matter key \""+k+"\"");
  if(!M.charm)err(1,"front matter needs \"charm: 1\"");else if(String(mv("charm"))!=="1")err(M.charm.line,"charm: "+mv("charm")+" is not a format this core reads (1)");
  if(!mv("title"))err(1,"front matter needs a title");
  const child=fold(mv("child")||"Friend").trim()||"Friend";
  // The cast (CONTRACTS §1): "voices: { Cap: af_bella 0.65 }". A line written "Cap: words" is spoken by that voice;
  // the screen shows only the words. "deep" plays it 12% lower; a number is its speed. "(pause)" and "(long pause)"
  // in any line are real silences. speech maps shown text -> how to say it.
  const KOKORO=["af","af_bella","af_nicole","af_sarah","af_sky","am_adam","am_michael","bf_emma","bf_isabella","bm_george","bm_lewis"];
  // Kokoro 1.0's multilingual voices (accents): the Mac builds them today; the phone apps need the multilingual model.
  const KOKORO_V1=["af_alloy","af_aoede","af_heart","af_jessica","af_kore","af_nova","af_river","bf_alice","bf_lily","ef_dora","ff_siwis","hf_alpha","hf_beta","if_sara","jf_alpha","pf_dora","zf_xiaobei"];
  const cast={},speech={};
  if(M.voices){const v=M.voices.v;if(!v||typeof v!=="object"||Array.isArray(v))err(M.voices.line,"voices is like { Cap: bm_lewis deep }");
    else for(const k of Object.keys(v)){const w=String(v[k]).trim().toLowerCase().split(/\s+/),c={voice:w[0],deep:false,speed:0};let bad="";
      for(const x of w.slice(1)){if(x==="deep")c.deep=true;else if(/^\d*\.?\d+$/.test(x)&&+x>=.5&&+x<=1.2)c.speed=+x;else bad=x}
      if(KOKORO_V1.indexOf(w[0])>=0)warn(M.voices.line,"voice \""+w[0]+"\" for "+k+" is a Kokoro 1.0 voice: the Mac builds it; the phone apps need the multilingual voice model");
      if(KOKORO.indexOf(w[0])<0&&KOKORO_V1.indexOf(w[0])<0)err(M.voices.line,"voice \""+w[0]+"\" for "+k+" is not one of "+KOKORO.concat(KOKORO_V1).join(", "));
      else if(bad)err(M.voices.line,"after the voice name only \"deep\" or a speed from 0.5 to 1.2 may follow, not \""+bad+"\"");
      else cast[k.toLowerCase()]=c}}
  const PAUSE=/\s*\((?:long\s+)?pause\)\s*/gi;
  const T=s=>{let t=fold(withName(s==null?"":s,child)).trim(),who=null;const m=t.match(/^([A-Za-z]+):\s+(.+)$/);
    if(m&&cast[m[1].toLowerCase()]){t=m[2].trim();who=cast[m[1].toLowerCase()]}
    const shown=t.replace(PAUSE," ").trim();if(who||shown!==t)speech[shown]=Object.assign({},who||{},{raw:t});return shown};
  const companion=String(mv("companion")||"pup").toLowerCase().replace(/^elf$/,"pup");   // "elf": Nutmeg, stored by the older id
  if(companion!=="pup"&&companion!=="sunny"&&companion!=="none")err(M.companion.line,"companion is \"elf\", or the older \"pup\", \"sunny\" or \"none\"");
  let cd=mv("countdown"),countdown=true,cdPhrase="the story begins!";
  if(cd!=null){const s=String(cd).trim();if(/^(false|no|off)$/i.test(s))countdown=false;else if(!/^(true|yes|on)$/i.test(s))cdPhrase=T(s)}
  let narrator=String(mv("narrator")||"bm_george").trim().toLowerCase();
  if(narrator==="george")narrator="bm_george";else if(!/^[a-z]{2}_[a-z]+$/.test(narrator))warn(M.narrator.line,"narrator \""+narrator+"\" is not a Kokoro voice name like bm_george");
  const homeTime=String(mv("home_time")||"night").trim().toLowerCase();if(homeTime!=="day"&&homeTime!=="night")err(M.home_time.line,"home_time is day or night");
  const story={charm:1,homeHour:homeTime==="day"?13.5:18.5,title:T(mv("title")||"Untitled"),narrator,speech,companion,child,
    door:/^(on|true|yes)$/i.test(String(mv("door")||"").trim()),banner:/^(none|off|no|false)$/i.test(String(mv("banner")||"").trim())?"":T(mv("banner")||"Story Charm"),countdown,cdPhrase,musicOn:!/^(false|no|off)$/i.test(String(mv("music")||"on").trim()),carolsFromRaw:mv("carols_from")?String(mv("carols_from")).trim():null,chapters:[],places:[],surprises:[],home:{scene:{name:"home"},words:"",line:0}};
  const line=(o,k,fb)=>o.keys[k]?o.keys[k].line:fb;
  const keysOf=(sec,kind)=>{for(const k of Object.keys(sec.keys))if(KNOWN[kind].indexOf(k)<0)warn(sec.keys[k].line,"unknown key \""+k+"\" in "+kind)};
  const textLine=(sec,k,need)=>{const v=sec.keys[k];if(!v||v.v===""){if(need)err(sec.line,sec.kind+" \""+sec.title+"\" needs "+k+":");return""}
    if(Array.isArray(v.v)){err(v.line,k+" is one line, not a list");return""}
    const s=T(v.v);if(s.length>MAX_LINE)err(v.line,k+" is "+s.length+" characters; the screen fits "+MAX_LINE);return s};
  // REF: CONTRACTS §2l — several lines in one key, "a | b | c": the charm says them in turn.
  const linesOf=(sec,k)=>{const v=sec.keys[k];if(!v||v.v===""||Array.isArray(v.v))return[];
    return String(v.v).split(/\s\|\s/).map(x=>T(x)).filter(Boolean).map(s=>{if(s.length>MAX_LINE)err(v.line,k+" has a line of "+s.length+" characters; the screen fits "+MAX_LINE);return s})};
  // REF: CONTRACTS §2n — a find may ask for a rub or a shake instead of taps.
  const howOf=(v,ln)=>{const h=String(v.how||"tap").trim();if(["tap","shake","rub","hold","trace","tilt","rhythm","blow","choice"].indexOf(h)<0)err(ln,"find how is tap, shake, rub or hold; or trace, tilt, rhythm, blow or choice");return h};
  // §2n v1.24: trace { path: x y x y x y }, tilt { to: x y }, rhythm { beats: 0 450 1100 }, choice { x2, y2 } (acts, with reveal2); each counts once.
  const nums=s=>String(s==null?"":s).trim().split(/[\s,]+/).filter(Boolean).map(Number);
  const inPic=(x,y)=>x>=0&&x<=240&&y>=0&&y<=146;
  const moreOf=(v,f,ln,isAct)=>{const h=f.how;if(["trace","tilt","rhythm","blow","choice"].indexOf(h)<0)return;f.taps=1;
    if(h==="trace"){const p=nums(v.path);if(p.length<6||p.length>8||p.length%2||p.some(isNaN))err(ln,"a trace find needs path: 3 or 4 points, like path: 60 100 120 70 180 100");
      else{f.path=[];for(let i=0;i<p.length;i+=2){if(!inPic(p[i],p[i+1]))err(ln,"path points must be inside the picture (x 0-240, y 0-146)");f.path.push([p[i],p[i+1]])}f.x=f.path[0][0];f.y=f.path[0][1];
        if(f.path.some((q,i)=>i&&Math.hypot(q[0]-f.path[i-1][0],q[1]-f.path[i-1][1])<20))err(ln,"path stars must be 20 or more apart, or a finger lights two at once")}}
    if(h==="tilt"){const t=nums(v.to);if(t.length!==2||t.some(isNaN)||!inPic(t[0],t[1]))err(ln,"a tilt find needs to: x y, where the light rolls to, inside the picture");
      else if(Math.hypot(t[0]-f.x,t[1]-f.y)<40)err(ln,"a tilt find's to: is too near its start; keep them 40 or more apart");else f.to=t}
    if(h==="rhythm"){const b=nums(v.beats);if(b.length<3||b.length>4||b.some(isNaN)||b[0]!==0||b.some((x,i)=>i&&x-b[i-1]<200)||b[b.length-1]>3000)err(ln,"a rhythm find needs beats: 3 or 4 times in ms from 0, 200 or more apart, up to 3000, like beats: 0 450 1100");else f.beats=b}
    if(h==="choice"){if(!isAct)err(ln,"choice is for acts (each spot has its own reveal)");const x2=+v.x2,y2=+v.y2;
      if(isNaN(x2)||isNaN(y2)||!inPic(x2,y2))err(ln,"a choice find needs x2 and y2, the second spot, inside the picture");
      else if(Math.hypot(x2-f.x,y2-f.y)<70)err(ln,"a choice find's two spots are too close; keep them 70 or more apart");else{f.x2=x2;f.y2=y2}}};
  // v1.20 closer: yes — each tap walks the picture in toward the spot (a tap find only).
  const closerOf=(v,f,ln)=>{if(v.closer==null)return;const c=String(v.closer).trim();if(["yes","true"].indexOf(c)<0)err(ln,"find closer is yes or left out");else if(f.how)err(ln,"closer is for taps only");else f.closer=true};
  // REF: CONTRACTS §2t — a living photo: where the animal is (240-px space), how it moves, what is in the air.
  const alive=sec=>{const a=sec.keys.alive;if(!a)return null;if(!a.map){err(a.line,"alive is { x: 120, y: 86, rx: 60, ry: 36, mode: breathe, air: pollen }");return null}
    const mode=String(a.v.mode||"breathe").trim(),air=String(a.v.air||"none").trim();
    if(["breathe","bob","glow"].indexOf(mode)<0)err(a.line,"alive mode is breathe, bob or glow");if(["none","pollen","dust","water","bubbles"].indexOf(air)<0)err(a.line,"alive air is none, pollen, dust, water or bubbles");
    return{x:+a.v.x||120,y:+a.v.y||86,rx:+a.v.rx||60,ry:+a.v.ry||36,mode,air}};
  const GAMES=["rally","catch","wall","puff","echo","stack","sled","trail","sky","harp","pairs","duo","breeze","globe","peek","cook"];   // duo (v1.21): pup pairs, turns with the companion
  const chore=sec=>{const c=sec.keys.chore;if(!c)return null;if(!c.map){err(c.line,"chore is { how: tap, need: 3, every: 180 }");return null}
    const how=String(c.v.how||"tap").trim();if(["tap","shake","rub","game"].indexOf(how)<0)err(c.line,"chore how is tap, shake, rub or game");
    const need=+c.v.need||3,every=+c.v.every||180;if(need<1||need>9)err(c.line,"chore need is 1 to 9");if(every<1||every>1440)err(c.line,"chore every is 1 to 1440 minutes");
    // REF: CONTRACTS §2aa — a game built into the charm: { how: game, game: rally }. An older charm treats it as a tap job.
    if(how==="game"){const g=String(c.v.game||"").trim();if(GAMES.indexOf(g)<0){err(c.line,"chore game is one of: "+GAMES.join(", "));return null}return{how:"tap",need:1,every:1,game:g}}
    if(c.v.game)err(c.line,"game needs how: game");
    return{how,need,every}};
  // §2v: a job in steps. steps: shake | tap | tap (one move each, in order); step_words: the line after each step but the last.
  const steps=(sec,c)=>{const v=sec.keys.steps;if(!v||!c)return;const st=String(v.v).split("|").map(x=>x.trim()).filter(Boolean);
    if(st.length<2||st.length>9)err(v.line,"steps is 2 to 9 moves, like: shake | tap | tap");if(st.some(x=>["tap","shake","rub"].indexOf(x)<0))err(v.line,"each step is tap, shake or rub");
    const w=linesOf(sec,"step_words");if(w.length!==st.length-1)err((sec.keys.step_words||v).line,"step_words needs "+(st.length-1)+" lines: one after each step but the last");
    c.steps=st;c.stepWords=w;c.need=st.length;c.how=st[0];
    // step_fx: a real noise and a little show for each step (crunch | pant | fetch ...), never the voice saying it.
    const fv=sec.keys.step_fx;if(fv){const fx=String(fv.v).split("|").map(x=>x.trim()).filter(Boolean);
      if(fx.length!==st.length)err(fv.line,"step_fx needs "+st.length+" names: one for each step");
      if(fx.some(x=>STEP_FX.indexOf(x)<0))err(fv.line,"each step_fx is one of: "+STEP_FX.join(", "));c.stepFx=fx}};
  // REF: CONTRACTS §2ab — the cooking class: its recipes, one a day in order, and for each its ready line, a line
  // for each step, and its done line. Keep RECIPES the same as firmware/StoryPin/cook_recipes.cpp.
  const RECIPES={cookies:6,pancakes:6,cocoa:5,pizza:6,cupcakes:6,ginger:6,biscuits:5};
  const cook=(sec,c)=>{const v=sec.keys.cook,w=sec.keys.cook_words;if(!v&&!w)return;
    if(!c||c.game!=="cook"){err((v||w).line,"cook needs chore: { how: game, game: cook }");return}
    const ids=String(v?v.v:"").split("|").map(x=>x.trim()).filter(Boolean);
    if(!ids.length){err((v||w).line,"cook names the recipes, like: cookies | pancakes");return}
    if(ids.some(x=>!RECIPES[x])){err(v.line,"each recipe is one of: "+Object.keys(RECIPES).join(", "));return}
    const L=linesOf(sec,"cook_words"),need=ids.reduce((n,x)=>n+RECIPES[x]+2,0);
    if(L.length!==need){err((w||v).line,"cook_words needs "+need+" lines: for each recipe its ready line, one for each step, then its done line");return}
    let k=0;c.cook=ids.map(id=>{const n=RECIPES[id],r={id,ready:L[k],steps:L.slice(k+1,k+1+n),done:L[k+1+n]};k+=n+2;return r})};
  // REF: CONTRACTS §2aa — looks: what is new in a game on each of its next three days (the charm says the day's line).
  const looks=(sec,c)=>{const v=sec.keys.looks;if(!v)return;if(!c||!c.game){err(v.line,"looks needs chore: { how: game, game: ... }");return}
    const l=linesOf(sec,"looks");if(l.length!==3)err(v.line,"looks needs 3 lines: what is new on each of the game's next three days");c.looks=l};
  // REF: CONTRACTS §2w — a pet: sad lines after a day alone, the line a map calls with, and the place it grows into.
  const pet=(sec,c)=>{const g=sec.keys.grows,ms=sec.keys.misses,has=["sad","call","misses","grows","grown","arrives","locked","arrived"].filter(k=>sec.keys[k]);
    if(!c){if(has.length)err(sec.keys[has[0]].line,has[0]+" needs a chore on the same place");return}
    c.sad=linesOf(sec,"sad");c.call=textLine(sec,"call");
    if(ms){const h=+ms.v;if(!(h>=6&&h<=240))err(ms.line,"misses is the hours alone before it is sad, 6 to 240");else c.misses=h}
    if(g){if(!g.map||!g.v.into){err(g.line,"grows is { into: <place id>, after: 2 }");return}
      const after=g.v.after==null?1:+g.v.after;if(!(after>=0&&after<=30))err(g.line,"grows after is 0 to 30 days");
      c.grows={into:String(g.v.into).trim(),after,words:textLine(sec,"grown"),line:g.line}}
    else if(sec.keys.grown)err(sec.keys.grown.line,"grown needs grows: on the same place");
    // REF: CONTRACTS §2y — a new arrival: shut until the child has done `arrives` jobs in all.
    const ar=sec.keys.arrives;
    const dm=ar&&/^day\s+(\d+)$/i.exec(String(ar.v).trim());   // §2aa: "arrives: day 3" = the third day of play
    if(dm){const d=+dm[1];if(d<2||d>60)err(ar.line,"arrives: day N is day 2 to 60 (day 1 is the first day of play)");
      else c.arrives={day:d,locked:textLine(sec,"locked"),words:textLine(sec,"arrived")}}
    else if(ar){const k=+ar.v;if(!(k>=1&&k<=999)||k!==Math.floor(k))err(ar.line,"arrives is how many jobs done bring it (1 to 999), or: day N");
      else c.arrives={after:k,locked:textLine(sec,"locked"),words:textLine(sec,"arrived")}}
    else for(const k of["locked","arrived"])if(sec.keys[k])err(sec.keys[k].line,k+" needs arrives: on the same place")};
  // REF: CONTRACTS §2x — a deal: the places reached from here are a deck, shown this many at a time.
  const deal=sec=>{const v=sec.keys.deal;if(!v)return 0;const n=+v.v;if(!(n>=1&&n<=6)||n!==Math.floor(n)){err(v.line,"deal is how many to show at a time, 1 to 6");return 0}return n};
  const sceneOf=(sec,dflt)=>{const v=sec.keys.scene;if(!v||!v.v){if(dflt)return{name:dflt};err(sec.line,sec.kind+" \""+sec.title+"\" needs a scene");return{name:"home"}}
    const s=Array.isArray(v.v)?v.v.join("\n"):String(v.v);
    if(v.fenced||s.trim().startsWith("<svg")){const bad=svgProblem(s);if(bad)err(v.line,bad);return{svg:s.trim()}}
    const n=s.trim().toLowerCase();if(!SCENES[n]){err(v.line,"unknown scene \""+s.trim()+"\" (known: "+Object.keys(SCENES).join(" ")+")");return{name:"home"}}
    return{name:n}};
  const rect=(sec,k)=>{const v=sec.keys[k];if(!v){err(sec.line,sec.kind+" \""+sec.title+"\" needs "+k+": [x0,y0,x1,y1]");return[0,0,466,284]}
    const a=(Array.isArray(v.v)?v.v:[]).map(Number);
    if(a.length!==4||a.some(x=>!isFinite(x)||x<0||x>466)||a[0]>=a[2]||a[1]>=a[3]||a[3]>284){err(v.line,k+" must be [x0,y0,x1,y1] inside the 466 x 284 picture");return[0,0,466,284]}
    return a.map(Math.round)};
  // Background music (CONTRACTS §2b): a track name, "none", or absent for the scene's default.
  const music=sec=>{const v=sec.keys.music;if(!v)return null;const s=String(v.v).trim().toLowerCase();
    if(s==="none"||MUSIC[s])return s;err(v.line,"music is magic, mystic, home, merry, bells, lullaby, bounce, harvest or none");return null};
  const spots=sec=>{const v=sec.keys.spots;if(!v)return null;const p=parseSpots(v.v);
    if(!p.length)err(v.line,"spots is like [180, 60, bubbles]; [60, 110, snow]");
    for(const s of p){if(SPOT_FX.indexOf(s[2])<0)err(v.line,"spot fx is one of "+SPOT_FX.join(", "));if(!(s[0]<=240&&s[1]<=146))err(v.line,"spot x is 0-240 and y 0-146")}
    return p.length?p:null};
  const sound=(sec,dflt)=>{const v=sec.keys.sound;if(!v)return dflt;const s=String(v.v).trim().toLowerCase();
    if(s==="bark"||s==="honk"||s==="none"||SFX[s])return s;const m=s.match(/^musicbox:\s*([0-7])$/);if(m)return"musicbox:"+m[1];
    err(v.line,"sound is musicbox:0-7, bark or none (or honk, whoosh, fireworks, roar, chimes, "+STEP_FX.join(", ")+")");return dflt};
  const ids={};
  const claim=(id,sec,kind)=>{if(!ID_RE.test(id))err(line(sec,"id",sec.line),"id \""+id+"\" must be lowercase letters, digits, - or _, up to 24");
    const key=kind+":"+id;if(ids[key])err(line(sec,"id",sec.line),"id \""+id+"\" is used twice");ids[key]=1};

  let ci=0;
  for(const sec of p.sections){
    const kind=sec.kind;
    if(kind==="chapter"){
      keysOf(sec,"chapter");const idx=ci++;
      const id=sec.keys.id?String(sec.keys.id.v).trim():"c"+pad2(idx+1);claim(id,sec,"c");
      const c={id,title:T(sec.title),line:sec.line,index:idx,scene:sceneOf(sec)};
      const w=sec.keys.when;
      if(!w||!w.v)err(sec.line,"chapter \""+sec.title+"\" needs when: (a date, after: <id> or event: <name>)");
      else{const s=String(w.v).trim(),am=s.match(/^after\s*:\s*(\S+)$/i),em=s.match(/^event\s*:\s*([A-Za-z0-9_-]{1,32})$/i);
        if(/^\d{4}-\d{2}-\d{2}$/.test(s)){const d=new Date(s+"T12:00");if(isNaN(d)||ymdOf(d)!==s)err(w.line,"\""+s+"\" is not a real date");else{c.when={date:s};
          if(s<ymdOf(opts.today||new Date()))warn(w.line,"chapter \""+sec.title+"\" opens on "+s+", which is already past")}}
        else if(am)c.when={after:am[1]};else if(em)c.when={event:em[1]};
        else err(w.line,"when is a date (2026-12-01), after: <chapter id> or event: <name>");}
      const f=sec.keys.find,fv=f&&f.map?f.v:{};if(f&&!f.map)err(f.line,"find is { x: 120, y: 90, taps: 3 }");
      c.find={x:+(fv.x!=null?fv.x:120),y:+(fv.y!=null?fv.y:90),taps:+(fv.taps!=null?fv.taps:3)};{const h=howOf(fv,f?f.line:sec.line);if(h!=="tap")c.find.how=h}closerOf(fv,c.find,f?f.line:sec.line);moreOf(fv,c.find,f?f.line:sec.line,false);
      if(!(c.find.x>=0&&c.find.x<=240&&c.find.y>=0&&c.find.y<=146))err(f?f.line:sec.line,"find x must be 0-240 and y 0-146 (the picture)");
      if(!(c.find.taps>=1&&c.find.taps<=9&&Math.round(c.find.taps)===c.find.taps))err(f?f.line:sec.line,"taps must be 1-9");
      c.letter=textLine(sec,"letter",true);
      const pg=sec.keys.pages;c.pages=[];
      if(!pg||!Array.isArray(pg.v)||!pg.v.length)err(pg?pg.line:sec.line,"chapter \""+sec.title+"\" needs pages: (1-5 lines, each \"- text\")");
      else{if(pg.v.length>5)err(pg.line,"pages has "+pg.v.length+" lines; at most 5");
        pg.v.forEach((x,k)=>{const s=T(x),ln=pg.items?pg.items[k].line:pg.line;if(!s)err(ln,"an empty page");if(s.length>MAX_LINE)err(ln,"page is "+s.length+" characters; the screen fits "+MAX_LINE+": \""+s.slice(0,30)+"…\"");c.pages.push(s)})}
      if(sec.keys.found_scene){const fv=sec.keys.found_scene,fs=String(fv.v||"");if(fv.fenced||fs.trim().startsWith("<svg")){const bad=svgProblem(fs);if(bad)err(fv.line,bad);c.foundScene={svg:fs.trim()}}else err(fv.line,"found_scene is a drawn svg picture")}
      c.found=textLine(sec,"found",true);c.afterRaw=sec.keys.after_found?textLine(sec,"after_found"):null;
      // The morning door (§2j): the day's magic word, for the grown-up's app only; it never goes to the charm.
      c.word=sec.keys.magic_word?String(sec.keys.magic_word.v).trim():"";if(c.word.length>24)err(sec.keys.magic_word.line,"magic_word is "+c.word.length+" characters; keep it under 24");
      c.sound=sound(sec,"musicbox:"+(idx%8));c.music=music(sec);c.spots=spots(sec);
      // Acts (CONTRACTS §2e): scenes before the chapter's own find; each a short hunt with its own reveal.
      c.acts=(sec.acts||[]).map(a=>{const A={kind:"act",title:a.title,line:a.line,keys:a.keys};keysOf(A,"act");
        const af=a.keys.find,afv=af&&af.map?af.v:{};
        const act={title:T(a.title),scene:sceneOf(A),find:{x:+(afv.x!=null?afv.x:120),y:+(afv.y!=null?afv.y:90),taps:+(afv.taps!=null?afv.taps:2)},
          reveal:textLine(A,"reveal",true),music:music(A),spots:spots(A),pages:[]};{const h=howOf(afv,af?af.line:a.line);if(h!=="tap")act.find.how=h}closerOf(afv,act.find,af?af.line:a.line);moreOf(afv,act.find,af?af.line:a.line,true);
        if(act.find.how==="choice"){act.reveal2=textLine(A,"reveal2",true);if(act.reveal2.length>MAX_LINE)err(a.line,"reveal2 is "+act.reveal2.length+" characters; the screen fits "+MAX_LINE)}
        else if(a.keys.reveal2)warn(a.keys.reveal2.line,"reveal2 is only for a choice find");
        const apg=a.keys.pages;
        if(!apg||!Array.isArray(apg.v)||!apg.v.length)err(apg?apg.line:a.line,"act \""+a.title+"\" needs pages: (1-3 lines)");
        else{if(apg.v.length>3)err(apg.line,"an act has at most 3 pages");apg.v.forEach((x,k)=>{const s=T(x),ln=apg.items?apg.items[k].line:apg.line;
          if(s.length>MAX_LINE)err(ln,"page is "+s.length+" characters; the screen fits "+MAX_LINE);if(s)act.pages.push(s)})}
        if(act.reveal.length>MAX_LINE)err(a.line,"reveal is "+act.reveal.length+" characters; the screen fits "+MAX_LINE);
        return act});
      if(c.acts.length>3)err(sec.line,"a chapter has at most 3 acts");
      c.finale=!!(sec.keys.finale&&/^(true|yes|on)$/i.test(String(sec.keys.finale.v).trim()));
      c.epilogue=!!(sec.keys.epilogue&&/^(true|yes|on)$/i.test(String(sec.keys.epilogue.v).trim()));
      c.finaleFx=sec.keys.finale_fx?String(sec.keys.finale_fx.v).replace(/[\[\]]/g,"").split(",").map(x=>x.trim()).filter(Boolean):[];
      story.chapters.push(c);
    }else if(kind==="place"){
      keysOf(sec,"place");const id=sec.keys.id?String(sec.keys.id.v).trim():slug(sec.title);
      if(id==="home")err(sec.line,"\"home\" is the ## Home section, not a place");claim(id,sec,"p");
      story.places.push({id,title:T(sec.title),line:sec.line,from:sec.keys.from?String(sec.keys.from.v).trim():"home",fromLine:line(sec,"from",sec.line),
        zone:rect(sec,"zone"),scene:sceneOf(sec),words:textLine(sec,"words"),music:music(sec),spots:spots(sec),chore:(c=>{steps(sec,c);pet(sec,c);looks(sec,c);cook(sec,c);return c})(chore(sec)),deal:deal(sec),rest:linesOf(sec,"rest"),moreWords:linesOf(sec,"more_words"),alive:alive(sec)});
    }else if(kind==="surprise"){
      keysOf(sec,"surprise");const id=sec.keys.id?String(sec.keys.id.v).trim():slug(sec.title);claim(id,sec,"fx");
      story.surprises.push({id,title:T(sec.title),line:sec.line,in:sec.keys.in?String(sec.keys.in.v).trim():"home",inLine:line(sec,"in",sec.line),
        zone:rect(sec,"zone"),scene:sceneOf(sec),words:textLine(sec,"words"),sound:sound(sec,"none")});
    }else if(kind==="home"){
      keysOf(sec,"home");story.home={scene:sceneOf(sec,"home"),words:textLine(sec,"words"),line:sec.line,music:music(sec)};
      // REF: CONTRACTS §2ad — a guest companion visits the home world on some days (the charm picks by date).
      if(sec.keys.guest){const gu=String(sec.keys.guest.v).trim().toLowerCase().replace(/^elf$/,"pup");if(gu!=="pup"&&gu!=="sunny")err(sec.keys.guest.line,"guest is \"sunny\" or \"elf\" (also \"pup\")");
        else if(gu===companion)err(sec.keys.guest.line,"the guest is the story's own companion");else{story.home.guest=gu;story.home.guestWords=textLine(sec,"guest_words")||story.home.words}}
    }else warn(sec.line,"unknown section \"## "+sec.title+"\" ("+kind+"); expected Chapter, Place, Surprise or Home");
  }
  if(!story.chapters.length)err(0,"the story has no ## Chapter sections");
  {const d=story.chapters.find(c=>c.when&&c.when.date),cf=story.carolsFromRaw;
   if(cf&&!/^\d{4}-\d\d-\d\d$/.test(cf))err(M.carols_from.line,"carols_from is a date like 2026-12-13");
   story.carolsFrom=cf&&/^\d{4}-\d\d-\d\d$/.test(cf)?cf:d?d.when.date.slice(0,4)+"-12-13":null}
  const cids={},pids={home:1};story.chapters.forEach(c=>cids[c.id]=1);story.places.forEach(p=>pids[p.id]=1);
  for(const c of story.chapters)if(c.when&&c.when.after&&!cids[c.when.after])err(c.line,"after: \""+c.when.after+"\" is not a chapter id");
  for(const p of story.places)if(!pids[p.from])err(p.fromLine,"from: \""+p.from+"\" is not a place");
  for(const s of story.surprises)if(!pids[s.in])err(s.inLine,"in: \""+s.in+"\" is not a place");
  for(const p of story.places)if(p.chore&&p.chore.grows){const q=story.places.find(x=>x.id===p.chore.grows.into);
    if(!q||!q.chore||q===p)err(p.chore.grows.line,"grows into: \""+p.chore.grows.into+"\" is not another place with a chore")}
  for(const p of story.places)if(p.deal){const n=story.places.filter(x=>x.from===p.id).length;if(n<p.deal)err(p.line,"deal: "+p.deal+" needs at least "+p.deal+" places from \""+p.id+"\"")}
  // Every chapter adds a piece to the star, except lead-up days (their after line counts the sleeps).
  // An epilogue (after the hunt: the reunion) adds no piece either; the star is already whole.
  const col=story.chapters.filter(c=>!c.epilogue&&(c.afterRaw==null||!LEADUP_RE.test(c.afterRaw)));
  story.chapters.forEach((c,i)=>{const k=col.indexOf(c);c.collect=k>=0?{k:k+1,total:col.length,last:k===col.length-1}:null;
    c.after=c.afterRaw!=null?c.afterRaw:(k+1)+" of "+col.length+" found!"});
  story.chapters.forEach((c,i)=>{const nx=story.chapters[i+1];c.wobble=!c.collect&&!!(nx&&nx.collect)});
  const dated=story.chapters.filter(c=>c.when&&c.when.date);
  story.countdownTo=story.countdown?((col.find(c=>c.when&&c.when.date)||dated[0]||{}).id||null):null;
  // The countdown needs voices and signs only for the sleeps left from the build day (§2e), at most WAIT_MAX.
  {const to=story.chapters.find(c=>c.id===story.countdownTo),d=to&&to.when&&to.when.date?Math.round((new Date(to.when.date+"T12:00")-new Date(ymdOf(opts.today||new Date())+"T12:00"))/864e5):WAIT_MAX;
   story.waitMax=Math.max(1,Math.min(WAIT_MAX,d))}
  const plan=buildPlan(story);
  // WHY a warning within 5% (2026-12-01): the estimate is measured at quality .58 and knows no --q; the build's block count is exact.
  if(plan.bytes>STORY_BYTES*1.05)err(0,"the story needs about "+mb(plan.bytes)+" MB; the charm holds "+mb(STORY_BYTES)+" MB");
  else if(plan.bytes>STORY_BYTES)warn(0,"the story needs about "+mb(plan.bytes)+" MB of "+mb(STORY_BYTES)+" MB: the build counts the blocks exactly");
  else if(plan.bytes>STORY_BYTES*.9)warn(0,"the story fills "+Math.round(plan.bytes/STORY_BYTES*100)+"% of the charm; Wi-Fi pushes of big files may fail");
  return{ok:!errors.length,errors,warnings,plan,story};
}
const mb=b=>(b/1048576).toFixed(1);
const ymdOf=d=>d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate());
function svgProblem(s){
  if(!/<svg[\s>]/i.test(s))return"the svg block has no <svg> element";
  if(/<script|on\w+\s*=|<foreignObject/i.test(s))return"svg scenes may not contain scripts, event handlers or foreignObject";
  if(/(href|src)\s*=\s*["']?(https?:|\/\/)/i.test(s))return"svg scenes may not load anything from the network";
  return null;
}

// ---- 20-draw-base.js
/* Drawing helpers, extracted verbatim from index.html (the simulator). Everything in a 240 x 240 space. */
let SEASON="winter";
function moonP(d){const p=((d-Date.UTC(2000,0,6,18,14))/864e5)%29.530588;return(p<0?p+29.530588:p)/29.530588} // 0 new, .5 full

const KEYS=[[0,"#070a1f","#161a40"],[5,"#0b1030","#2a2358"],[6.5,"#3c3a7a","#f2a27a"],[8,"#5fb4ea","#cfeaff"],[16,"#4aa6e6","#c6e6ff"],[18,"#4b3f8f","#ff9a62"],[19.5,"#161a44","#5a2f6b"],[21,"#070a1f","#161a40"],[24,"#070a1f","#161a40"]];
const nightOf=h=>Math.max(clamp((6.5-h)/1.5),clamp((h-18)/2));
function sky(g,h){
  let i=0;while(i<KEYS.length-2&&h>=KEYS[i+1][0])i++;
  const a=KEYS[i],b=KEYS[i+1],k=clamp((h-a[0])/(b[0]-a[0]));
  const gr=g.createLinearGradient(0,0,0,170);gr.addColorStop(0,mix(a[1],b[1],k));gr.addColorStop(1,mix(a[2],b[2],k));
  g.fillStyle=gr;g.fillRect(0,0,240,240);
}
function stars(g,t,alpha,n=46){
  if(alpha<=.02)return;
  for(let i=0;i<n;i++){const x=R(i)*240,y=R(i+90)*135,tw=.55+.45*Math.sin(t*(1+R(i+7)*2)+i);
    g.fillStyle="rgba(255,250,225,"+(alpha*tw).toFixed(3)+")";g.beginPath();g.arc(x,y,.6+R(i+33)*1.1,0,7);g.fill()}
}
function moon(g,x,y,r,d){
  const p=moonP(d),k=Math.cos(p*2*Math.PI);           // k: 1 new, -1 full
  g.save();g.translate(x,y);if(p>=.5)g.scale(-1,1);    // waning = mirror of waxing
  g.shadowColor="#f4eecb";g.shadowBlur=14;g.fillStyle="#f4eecb";g.beginPath();g.arc(0,0,r,0,7);g.fill();g.shadowBlur=0;
  g.fillStyle="rgba(9,11,34,.93)";g.beginPath();
  g.arc(0,0,r+.6,-Math.PI/2,Math.PI/2,true);           // the dark (left) limb, top to bottom
  g.ellipse(0,0,(r+.6)*Math.abs(k),r+.6,0,Math.PI/2,-Math.PI/2,k>0); // the terminator, back to the top
  g.fill();g.restore();
}
function hill(g,night){g.fillStyle=mix({winter:"#e8eef5",spring:"#58a862",summer:"#3f7d54",autumn:"#8f7d3c"}[SEASON],SEASON==="winter"?"#4a5674":"#0f1a2b",night);g.beginPath();g.ellipse(120,203,175,68,0,0,7);g.fill()}
function egg(g,x,y,cracks,t,warm){
  g.save();g.translate(x,y);g.rotate(Math.sin(t*3)*.02*(cracks+1));
  g.shadowColor="rgba(255,190,90,"+(.35+warm*.6)+")";g.shadowBlur=14+warm*18;
  const gr=g.createLinearGradient(-20,-30,20,30);gr.addColorStop(0,"#7fe8cf");gr.addColorStop(1,"#17727c");
  g.fillStyle=gr;g.beginPath();g.ellipse(0,0,24,31,0,0,7);g.fill();g.shadowBlur=0;
  g.fillStyle="rgba(255,255,255,.35)";for(let i=0;i<7;i++){g.beginPath();g.arc(-14+R(i+5)*28,-20+R(i+50)*40,1.2+R(i)*1.6,0,7);g.fill()}
  g.strokeStyle="#0b2f36";g.lineWidth=1.4;g.lineJoin="round";
  for(let c=0;c<cracks;c++){let px=-15+R(c+70)*30,py=-22+R(c+80)*30;g.beginPath();g.moveTo(px,py);
    for(let s=0;s<4;s++){px+=(R(c*5+s)-.5)*11;py+=4+R(c*7+s)*4;g.lineTo(px,py)}g.stroke()}
  g.restore();
}
// o: {crown: true, star: true|false, mood: "happy"|"sad"|"shock"} for the story's dragon.
function dragon(g,x,y,s,t,wings,o){o=o||{};
  g.save();g.translate(x,y+Math.sin(t*2)*2);g.scale(s,s);
  const G="#3fbf8a",D="#2a8f6a",B="#f7e3a1";
  g.strokeStyle=D;g.lineWidth=7;g.lineCap="round";g.beginPath();g.moveTo(14,18);g.quadraticCurveTo(40,24,36,4+Math.sin(t*3)*3);g.stroke();
  if(wings){g.fillStyle="#8be3bd";for(const k of[-1,1]){g.save();g.scale(k,1);g.rotate(Math.sin(t*4)*.22);
    g.beginPath();g.moveTo(8,0);g.lineTo(36,-20);g.lineTo(31,-3);g.lineTo(38,8);g.lineTo(10,9);g.fill();g.restore()}}
  g.fillStyle=G;g.beginPath();g.ellipse(0,12,19,17,0,0,7);g.fill();
  g.fillStyle=B;g.beginPath();g.ellipse(0,16,11,11,0,0,7);g.fill();
  g.fillStyle=D;for(const k of[-1,1]){g.beginPath();g.ellipse(k*9,28,6,3.5,0,0,7);g.fill()}
  g.fillStyle=B;for(const k of[-1,1]){g.beginPath();g.moveTo(k*6,-27);g.lineTo(k*11,-39);g.lineTo(k*13,-24);g.fill()}
  g.fillStyle=G;g.beginPath();g.arc(0,-14,16,0,7);g.fill();
  if(o.crown){g.fillStyle="#f0c86e";g.beginPath();g.arc(0,-33,10,0,Math.PI,false);g.arc(0,-36.5,8.2,Math.PI,0,true);g.closePath();g.fill();   // a crescent bowl between the horns
    g.strokeStyle="#b8862f";g.lineWidth=.8;g.stroke();
    if(o.star){g.save();g.globalCompositeOperation="lighter";glow(g,0,-36,16,"rgba(255,236,150,.7)");g.restore();star4(g,0,-36,7,t)}}
  const blink=(t%4)<.14&&o.mood!=="shock",mood=o.mood||"happy";
  for(const k of[-1,1]){
    if(mood==="sad"){g.strokeStyle="#1b1230";g.lineWidth=1.6;g.beginPath();g.arc(k*6,-18,4,.15*Math.PI,.85*Math.PI);g.stroke();   // shut, downcast eyes
      g.beginPath();g.moveTo(k*2,-23);g.lineTo(k*10,-21);g.stroke()}
    else if(blink){g.strokeStyle="#1b1230";g.lineWidth=1.4;g.beginPath();g.moveTo(k*6-4,-16);g.lineTo(k*6+4,-16);g.stroke()}
    else{const r=mood==="shock"?5.4:4.6;g.fillStyle="#fff";g.beginPath();g.arc(k*6,-16,r,0,7);g.fill();g.fillStyle="#1b1230";g.beginPath();g.arc(k*6+.8,-15.6,mood==="shock"?1.6:2.3,0,7);g.fill()}}
  g.fillStyle=D;for(const k of[-1,1]){g.beginPath();g.arc(k*2.6,-8,.9,0,7);g.fill()}
  g.strokeStyle="#1b1230";g.lineWidth=1.3;g.beginPath();
  if(mood==="sad")g.arc(0,-1,5,1.2*Math.PI,1.8*Math.PI);else if(mood==="shock")g.ellipse(0,-5,2.6,3.4,0,0,7);else g.arc(0,-8,6,.35,Math.PI-.35);g.stroke();
  if(mood==="sad")for(const k of[-1,1])for(let i=0;i<2;i++){const u=(t*.9+i*.5+(k>0?.25:0))%1;   // tears roll and drip
    blob(g,"rgba(150,210,255,"+(.95-u*.5).toFixed(2)+")",k*(8+u*2),-13+u*32,2.3,3.4)}
  g.restore();
}
// indoor(g): see 25-look.js (rooms per scene)
function constellation(g,t,seed,shown,ox=0,oy=0){
  const P=[];for(let i=0;i<7;i++)P.push([ox+48+i*24+(R(seed*11+i)-.5)*18,oy+38+R(seed*17+i+40)*62]);
  g.strokeStyle="rgba(190,220,255,.8)";g.lineWidth=1.2;g.beginPath();
  for(let i=0;i<Math.min(shown,P.length-1);i++){g.moveTo(P[i][0],P[i][1]);g.lineTo(P[i+1][0],P[i+1][1])}g.stroke();
  P.forEach((p,i)=>{g.shadowColor="#cfe6ff";g.shadowBlur=8;g.fillStyle="#fff";g.beginPath();g.arc(p[0],p[1],2+.6*Math.sin(t*3+i),0,7);g.fill()});g.shadowBlur=0;
}
function candle(g,x,y,lit,t,i,col="#f3ead2",h=16){
  const w=h>16?8:5;g.fillStyle=col;g.fillRect(x-w/2,y,w,h);
  if(lit){const f=1+.18*Math.sin(t*11+i*2);g.shadowColor="#ffb347";g.shadowBlur=14;g.fillStyle="#ffb347";g.beginPath();g.ellipse(x,y-5,3*f,6*f,0,0,7);g.fill();
    g.shadowBlur=0;g.fillStyle="#fff3b0";g.beginPath();g.ellipse(x,y-3.5,1.4,3,0,0,7);g.fill()}
  else{g.strokeStyle="#333";g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x,y-3);g.stroke()}
}

function star4(g,x,y,r,t){
  g.save();g.translate(x,y);g.shadowColor="#fff3b0";g.shadowBlur=18;g.fillStyle="#fff7cf";const p=1+.08*Math.sin(t*3);
  g.beginPath();for(let i=0;i<8;i++){const a=i/8*6.283-Math.PI/2,rr=(i%2?r*.2:r*(i%4===0?1:.6))*p;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}
  g.closePath();g.fill();g.restore();
}

// ---- 21-draw-story.js
/* The story's drawing helpers: the star and its shards, backdrops, the home world and the letter.
   The companion is in 21-elf.js; the workshop, pole and trees are in 21-north-pole.js. */
/* ---------- the star and its shards ---------- */
function shard(g,x,y,r,t,a=1){
  g.save();g.translate(x,y);g.rotate(Math.sin(t*1.7)*.25);g.globalAlpha=a;
  g.shadowColor="#fff3b0";g.shadowBlur=10+8*Math.sin(t*4);
  const gr=g.createLinearGradient(-r,-r,r,r);gr.addColorStop(0,"#fffbe6");gr.addColorStop(1,"#f0c86e");
  g.fillStyle=gr;g.beginPath();g.moveTo(0,-r*1.3);g.lineTo(r*.7,-r*.1);g.lineTo(r*.15,r*1.1);g.lineTo(-r*.6,r*.2);g.closePath();g.fill();
  g.shadowBlur=0;g.fillStyle="rgba(255,255,255,.8)";g.beginPath();g.moveTo(0,-r*1.1);g.lineTo(r*.3,-r*.2);g.lineTo(-r*.15,0);g.fill();
  g.restore();
}
/* A 12-point star cut into 24 wedges; the first n are back, the rest a faint outline. */
function skyStar(g,x,y,R,n,t,glow=1){
  const P=[];for(let i=0;i<24;i++){const a=i/24*6.283-Math.PI/2,r=i%2?R*.46:R;P.push([x+Math.cos(a)*r,y+Math.sin(a)*r])}
  for(let i=0;i<24;i++){const p=P[i],q=P[(i+1)%24];g.beginPath();g.moveTo(x,y);g.lineTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.closePath();
    if(i<n){g.shadowColor="#fff3b0";g.shadowBlur=(6+6*Math.sin(t*3+i))*glow;g.fillStyle=i%2?"#f6dc8e":"#fff7cf";g.fill()}
    else{g.shadowBlur=0;g.strokeStyle="rgba(255,247,207,.22)";g.lineWidth=.7;g.stroke()}}
  g.shadowBlur=0;
}

/* ---------- backdrops ---------- */
// Filled well past the frame: a zoom that is off-centre (into a workshop room) must never show the frame's dusk behind it.
const nightSky=g=>{const gr=g.createLinearGradient(0,0,0,170);gr.addColorStop(0,"#070a1f");gr.addColorStop(1,"#1d2150");g.fillStyle=gr;g.fillRect(-240,-240,720,720)};
const snowfall=(g,t,n=30)=>{g.fillStyle="rgba(255,255,255,.85)";for(let i=0;i<n;i++){const x=(R(i)*260+Math.sin(t+i)*6)%240,y=(R(i+40)*150+t*14*(.6+R(i+9)))%150;g.beginPath();g.arc(x,y,1+R(i+3),0,7);g.fill()}};
const out=(g,t,night)=>{outdoorLook(g,t,night);workshop(g,t,night)};
// A window: the night outside (sky, a moon, stars, a snowy roof line), a wooden frame and a snowy sill.
const win=(g,x,y,w,h)=>{const arch=()=>{g.beginPath();g.moveTo(x,y+h);g.lineTo(x,y+w/2);g.arc(x+w/2,y+w/2,w/2,Math.PI,0);g.lineTo(x+w,y+h);g.closePath()};
  g.save();arch();g.clip();const sk=g.createLinearGradient(0,y,0,y+h);sk.addColorStop(0,"#0a0f33");sk.addColorStop(1,"#2a3a78");g.fillStyle=sk;g.fillRect(x,y,w,h);
  for(let i=0;i<6;i++)blob(g,"rgba(255,255,240,.8)",x+R(i+x)*w,y+R(i+y)*h*.6,.7,.7);
  if(R(x)>.4){blob(g,"#fff6d8",x+w*.68,y+w*.42,w*.12,w*.12);blob(g,"#0a0f33",x+w*.62,y+w*.38,w*.11,w*.11)}               // a crescent moon
  g.fillStyle="#dfe7f5";g.beginPath();g.moveTo(x,y+h);for(let k=0;k<=6;k++)g.lineTo(x+k*w/6,y+h*.84-Math.abs(Math.sin(k*1.7+x))*h*.08);g.lineTo(x+w,y+h);g.fill();
  g.restore();arch();g.strokeStyle="#5a3b26";g.lineWidth=3;g.stroke();g.strokeStyle="#7a5236";g.lineWidth=1.2;g.stroke();
  g.strokeStyle="#5a3b26";g.lineWidth=2;g.beginPath();g.moveTo(x+w/2,y);g.lineTo(x+w/2,y+h);g.moveTo(x,y+h*.55);g.lineTo(x+w,y+h*.55);g.stroke();
  g.fillStyle="#f4f7fb";g.beginPath();g.ellipse(x+w/2,y+h+1,w/2+4,3,0,Math.PI,0);g.fill();g.fillStyle="#6b4a30";g.fillRect(x-4,y+h+1,w+8,3)};
const beams=(g,t,xs,y0)=>{g.save();g.globalCompositeOperation="lighter";for(const x of xs){const gr=g.createLinearGradient(x,y0,x+30,FLOOR_Y+30);
    gr.addColorStop(0,"rgba(170,190,255,.16)");gr.addColorStop(1,"rgba(170,190,255,0)");g.fillStyle=gr;g.beginPath();g.moveTo(x,y0);g.lineTo(x+40,y0);g.lineTo(x+78,FLOOR_Y+30);g.lineTo(x+30,FLOOR_Y+30);g.fill();
    for(let i=0;i<5;i++){const k=(t*.08+R(i+x))%1;blob(g,"rgba(255,255,255,.5)",x+12+k*40+Math.sin(t+i)*3,y0+20+k*70,.8,.8)}}g.restore()};
const hall=g=>{indoor(g);for(let i=0;i<3;i++)win(g,26+i*72,24,44,70);beams(g,ENV.t||0,[26,98,170],94);sconces(g,ENV.t||0)};
const glow=(g,x,y,r,c)=>{const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,c);gr.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)};
const tri=(g,c,a,b,d)=>{g.fillStyle=c;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.lineTo(...d);g.fill()};
const blob=(g,c,x,y,rx,ry)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,7);g.fill()};

// ENV: the clip being drawn (companion, season, hour); set by the renderer before each frame.
let ENV={companion:"pup",season:"winter",hour:15.33,night:0};
// The companion trots back and forth over WALK_P seconds (the clip length of his scenes, so the loop is seamless),
// starting and ending at his sitting spot, facing the way he goes, with a little hop each stride.
const WALK_P=4;
function friendWalk(t,reach){const ph=((t%WALK_P)+WALK_P)%WALK_P/WALK_P*6.283;
  return{dx:reach*(1-Math.cos(ph))/2,dir:(Math.sin(ph)>=0?1:-1)*(reach<0?-1:1),hop:-Math.abs(Math.sin(ph*5))*3*Math.min(1,Math.abs(Math.sin(ph))*3)}}
function drawFriendAt(g,t,walk,reach){if(!walk)return drawFriend(g,t);const w=friendWalk(t,reach);
  g.save();g.translate(w.dx,w.hop);if(w.dir>0){g.translate(244,0);g.scale(-1,1)}drawFriend(g,t);g.restore()}   // he faces left; mirror about x=122
// REF: home_time (CONTRACTS §1) — a day home at the North Pole: the hour's sky, a low sun and snow.
const homeDay=()=>ENV.hour<16.5;
function homeBase(g,t,lit=1,starR=12,walk=false){
  SEASON="winter";
  if(homeDay()){sky(g,ENV.hour);g.save();g.globalCompositeOperation="lighter";glow(g,40,30,24,"rgba(255,236,170,.55)");g.restore();
    hill(g,0);workshop(g,t,0,lit);snowfall(g,t,16)}
  else{nightSky(g);stars(g,t,1,50);aurora(g,t);hill(g,1);workshop(g,t,1,lit);skyStar(g,120,28,starR,24,t)}

  if(ENV.companion!=="none"){g.save();g.translate(-22,62);g.scale(.62,.62);drawFriendAt(g,t,walk,64);g.restore()}}
function zoomTo(g,e,px,py,s1,draw){const s=1+(s1-1)*e,tx=px+(120-px)*e,ty=py+(78-py)*e;g.save();g.translate(tx-s*px,ty-s*py);g.scale(s,s);draw();g.restore()}
function envelope(g,t,open){                    // open 0..1: the seal breaks, the flap lifts, the page rises
  const gr=g.createRadialGradient(120,78,10,120,78,170);gr.addColorStop(0,"#3a2a66");gr.addColorStop(1,"#0a0718");g.fillStyle=gr;g.fillRect(0,0,240,240);stars(g,t,.5,30);
  const rise=clamp((open-.45)/.55);
  if(rise>0){g.fillStyle="#fffaf0";g.fillRect(74,92-rise*74,92,84);g.strokeStyle="#b79a6a";g.lineWidth=1.2;
    for(let i=0;i<5;i++){const y=104-rise*74+i*11;if(y<96){g.beginPath();g.moveTo(84,y);g.lineTo(156-(i%2)*14,y);g.stroke()}}
    if(rise>.6)star4(g,120,34,7,t)}
  g.fillStyle="#fff6dc";g.fillRect(62,60,116,74);g.strokeStyle="#c9b27a";g.lineWidth=1.5;g.strokeRect(62,60,116,74);
  g.beginPath();g.moveTo(62,134);g.lineTo(120,96);g.lineTo(178,134);g.stroke();
  const tip=100-clamp(open/.5)*76;g.fillStyle=tip<60?"#efe2bf":"#fff6dc";g.beginPath();g.moveTo(62,60);g.lineTo(120,tip);g.lineTo(178,60);g.closePath();g.fill();g.stroke();
  const a=1-clamp(open/.3);if(a>0){g.globalAlpha=a;blob(g,"#8e1f18",120,101,12,12);blob(g,"#c0392b",120,100,11,11);blob(g,"#e2685c",116,96,3.2,2.6);star4(g,120,100,5,t);g.globalAlpha=1}
  else{blob(g,"#c0392b",70,138,6,4);blob(g,"#c0392b",172,138,5,4)}
}

// ---- 21-elf.js
/* The companion: an elf with a lantern, sitting with the letter (drawn around 120,110 in the 240 space).
   What it has earned (CONTRACTS §2m) fits every elf: all sit in the same frame (shadow at 122,141; head around
   108,80; facing left). hb: the head's bob. */
const star5=(g,x,y,r,c)=>{g.fillStyle=c;g.beginPath();for(let k=0;k<10;k++){const a=-1.571+k*.6283,q=k%2?r*.45:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath();g.fill()};
function wearBack(g,wear){
  if(wear.cape){g.fillStyle="#b8322c";g.beginPath();g.moveTo(100,98);g.quadraticCurveTo(80,118,82,141);g.lineTo(164,141);g.quadraticCurveTo(164,116,140,98);g.closePath();g.fill();   // behind the elf
    g.strokeStyle="#f6f2ea";g.lineWidth=3.4;g.beginPath();g.moveTo(83,140);g.lineTo(163,140);g.stroke();star5(g,152,128,3.2,"#f2c230");star5(g,90,132,2.4,"#f2c230")}
}
function letterAt(g,hb){
  {g.fillStyle="#fff6dc";g.fillRect(95,91+hb,26,16);g.strokeStyle="#c9b27a";g.lineWidth=1;g.strokeRect(95,91+hb,26,16);
  g.beginPath();g.moveTo(95,91+hb);g.lineTo(108,100+hb);g.lineTo(121,91+hb);g.stroke();blob(g,"#8e1f18",108,101.4+hb,4.6,4.6);blob(g,"#c0392b",108,101+hb,4.2,4.2);blob(g,"#e2685c",106.8,99.8+hb,1.3,1.1);blob(g,"#f0c86e",108,101+hb,1.3,1.3)}   // red wax, a gold star pressed in
}
function wearFront(g,t,wear,hb){
  if(wear.scarf){g.fillStyle="#d6402f";g.beginPath();g.moveTo(93,95);g.quadraticCurveTo(109,103,127,95);g.lineTo(128,101);g.quadraticCurveTo(109,109,92,101);g.closePath();g.fill();   // round the neck
    g.fillRect(123,99,8,21);g.fillStyle="#fff6dc";for(const y of[105,112])g.fillRect(123,y,8,2);g.fillStyle="#a52c20";for(let k=0;k<3;k++)g.fillRect(123.5+k*2.7,120,1.6,3.4)}
  if(wear.hat){const y=66+hb;g.fillStyle="#c8362c";g.beginPath();g.moveTo(87,y);g.quadraticCurveTo(98,y-34,128,y-30);g.quadraticCurveTo(146,y-26,146,y-8);g.quadraticCurveTo(136,y-20,130,y);g.closePath();g.fill();   // a red winter hat
    g.fillStyle="#f6f2ea";g.beginPath();g.ellipse(108,y,23,4.6,0,0,7);g.fill();blob(g,"#f6f2ea",146,y-6,5.4,5.4);star5(g,106,y-14,3.6,"#f2c230")}
  if(wear.wand){g.lineCap="round";g.lineWidth=3.4;const p=()=>{g.beginPath();g.moveTo(139,133);g.lineTo(155,104);g.quadraticCurveTo(160,95,165,101);g.stroke()};   // a candy cane
    g.strokeStyle="#f6f2ea";p();g.strokeStyle="#cf3b2e";g.setLineDash([3.4,3.8]);p();g.setLineDash([]);star5(g,167,95,3+Math.sin(t*6)*.8,"#ffe680")}
}
// o (CONTRACTS §2m): bare (no letter), happy (big grin), wear {scarf, hat, cape, wand}, who: which elf.
function drawFriend(g,t,o){return drawElf(g,t,o)}
// The ids are the format's older names: "pup" is Nutmeg, the story's elf; "sunny" is the visiting one.
const ELVES={pup:{c:"#2f9a5e",d:"#1f6e44",trim:"#d94436",hair:"#a3562a",skin:"#f6cfa8",shade:"#e0a984"},
  sunny:{c:"#e8a630",d:"#b87a1c",trim:"#2f8f5b",hair:"#3a2418",skin:"#b9805a",shade:"#996444"}};
function drawElf(g,t,o){
  o=o||{};const wear=o.wear||{},hb=Math.sin(t*2)*1.2,w=Math.sin(t*(o.happy?9:5))*3,K=ELVES[o.who||ENV.companion]||ELVES.pup,INK="#2a2350",GOLD="#f2c230";
  const limb=(c,wd,x0,y0,cx,cy,x1,y1)=>{g.strokeStyle=c;g.lineWidth=wd;g.lineCap="round";g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo(cx,cy,x1,y1);g.stroke()};
  wearBack(g,wear);
  blob(g,"rgba(20,10,30,.28)",122,141,34,4.5);                                                              // the shadow on the floor
  const tx=153+w,ty=78,glowR=(o.happy?19:14)+Math.sin(t*3)*2;
  limb(K.d,6,132,108,148,116,152,100);limb("#6a4326",1.8,150,102,155,92,tx,ty+6);blob(g,K.skin,151,100,4,4);   // the lantern arm
  g.save();g.globalCompositeOperation="lighter";const gl=g.createRadialGradient(tx,ty,1,tx,ty,glowR);gl.addColorStop(0,"rgba(255,224,120,"+(o.happy?.85:.6)+")");gl.addColorStop(1,"rgba(255,224,120,0)");
  g.fillStyle=gl;g.beginPath();g.arc(tx,ty,glowR,0,7);g.fill();g.restore();
  blob(g,"#f2b632",tx,ty,6,7);blob(g,"#ffd75a",tx,ty,5,6);blob(g,"#fff6d0",tx-1.6,ty-2.4,1.8,1.7);g.fillStyle="#5a3a20";g.fillRect(tx-4.4,ty-9,8.8,2.6);g.fillRect(tx-4.4,ty+6,8.8,2.4);
  if(o.happy)for(let k=0;k<3;k++){const a=t*1.4+k*2.09;star5(g,tx+Math.cos(a)*13,ty+Math.sin(a)*11,2.2,"#ffe680")}
  for(const[hip,foot,s]of[[114,96,-1],[128,138,1]]){limb(s<0?"#f6f2ea":"#e8e2d6",8,hip,126,(hip+foot)/2,128,foot,135);       // striped stockings
    g.strokeStyle=K.trim;g.lineWidth=2;for(const k of[.35,.7]){const x=hip+(foot-hip)*k;g.beginPath();g.moveTo(x-1.5,124+k*8);g.lineTo(x+1.5,133+k*4);g.stroke()}
    blob(g,K.d,foot,136,8.5,5);limb(K.d,4,foot+s*5,136,foot+s*14,135,foot+s*12,128);blob(g,GOLD,foot+s*12,127.5,2.4,2.4)}  // curled boots
  const body=g.createLinearGradient(100,96,140,130);body.addColorStop(0,K.c);body.addColorStop(1,K.d);
  g.fillStyle=body;g.beginPath();g.moveTo(104,95);g.quadraticCurveTo(120,90,134,97);g.lineTo(142,128);for(let k=0;k<5;k++){g.lineTo(138-k*9,124);g.lineTo(133.5-k*9,132)}g.lineTo(99,126);g.closePath();g.fill();
  g.fillStyle="#4a2c1c";g.fillRect(101,115,39,5);g.fillStyle=GOLD;g.fillRect(114,114,9,7);g.fillStyle="#4a2c1c";g.fillRect(116.5,116,4,3);
  const ear=s=>{const x=108+s*19;g.fillStyle=K.skin;g.beginPath();g.moveTo(x-s*3,76+hb);g.quadraticCurveTo(x+s*8,74+hb,x+s*14,63+hb+Math.sin(t*2+s));g.quadraticCurveTo(x+s*9,86+hb,x-s*3,88+hb);g.fill();
    tri(g,K.shade,[x,79+hb],[x+s*9,71+hb],[x+s*2,85+hb])};
  ear(-1);ear(1);
  blob(g,K.skin,108,81+hb,20.5,19.5);
  g.fillStyle=K.hair;g.beginPath();g.moveTo(88,78+hb);g.quadraticCurveTo(87,60+hb,108,62+hb);g.quadraticCurveTo(130,60+hb,128,79+hb);g.quadraticCurveTo(123,68+hb,116,70+hb);g.quadraticCurveTo(110,77+hb,104,69+hb);g.quadraticCurveTo(96,68+hb,88,78+hb);g.fill();
  g.fillStyle=K.c;g.beginPath();g.moveTo(87,66+hb);g.quadraticCurveTo(100,34+hb,122,40+hb);g.quadraticCurveTo(142,46+hb,145+w*.5,58+hb);g.quadraticCurveTo(132,50+hb,129,66+hb);g.closePath();g.fill();   // the pointed hat
  blob(g,GOLD,146+w*.5,60.5+hb,4.4,4.4);blob(g,"#fff3b0",144.8+w*.5,59+hb,1.4,1.4);g.fillStyle="#8a6020";g.fillRect(143+w*.5,61+hb,6,1);
  g.fillStyle=K.trim;g.beginPath();g.moveTo(87,63+hb);g.quadraticCurveTo(108,56+hb,129,63+hb);g.lineTo(129,68+hb);g.quadraticCurveTo(108,61+hb,87,68+hb);g.closePath();g.fill();
  g.globalAlpha=.6;blob(g,"#ff7f8c",95,88+hb,4,2.8);blob(g,"#ff7f8c",122,88+hb,4,2.8);g.globalAlpha=1;   // cheeks
  for(const x of[100,116]){blob(g,INK,x,80+hb,3.2,3.8);blob(g,"#fff",x+1,78.6+hb,1.2,1.2);blob(g,"#fff",x-.9,81.4+hb,.6,.6)}
  blob(g,K.shade,108,86+hb,2.4,1.8);
  if(o.happy){g.fillStyle="#7a2436";g.beginPath();g.moveTo(101,90+hb);g.quadraticCurveTo(108,100+hb,115,90+hb);g.closePath();g.fill();blob(g,"#f08a9a",108,94+hb,2.8,1.6)}
  else{g.strokeStyle=INK;g.lineWidth=1.2;g.lineCap="round";g.beginPath();g.moveTo(102.5,90.5+hb);g.quadraticCurveTo(108,95.5+hb,113.5,90.5+hb);g.stroke()}
  for(let k=0;k<5;k++)tri(g,"#f6f2ea",[100+k*6,95.5],[103+k*6,103],[106+k*6,95.5]);                        // a pointed collar
  limb(K.c,6.5,104,100,90,112,98,112);limb(K.c,6.5,133,102,138,114,119,113);
  if(!o.bare)letterAt(g,hb*.5+10);
  for(const x of[96,120])blob(g,K.skin,x,112+hb*.5,4.2,4);                                                  // the hands, on the letter
  wearFront(g,t,wear,hb);
}

// ---- 21-north-pole.js
/* The North Pole: the toy workshop on its snowy hill, the striped pole, pines, northern lights and reindeer.
   Everything in the 240 x 240 space; the workshop stands on x 62..177 with its floor at y 140. */
function aurora(g,t,a=1){
  g.save();g.globalCompositeOperation="lighter";
  [["90,255,170",26,.22],["110,200,255",42,.16],["190,140,255",16,.12]].forEach(([c,y0,al],i)=>{
    for(let x=0;x<240;x+=3){const y=y0+10*Math.sin(x*.03+t*.5+i*2)+4*Math.sin(x*.08-t*.7),h=26+10*Math.sin(x*.05+t*.4+i);
      const gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,"rgba("+c+",0)");gr.addColorStop(.7,"rgba("+c+","+(al*a).toFixed(3)+")");gr.addColorStop(1,"rgba("+c+",0)");
      g.fillStyle=gr;g.fillRect(x,y,3,h)}});
  g.restore();
}
const BULBS=["#ff5a50","#6edc78","#ffd246","#6eaaff"];
function bulbs(g,t,x0,y0,x1,y1,n,a=1){
  g.strokeStyle="rgba(30,40,30,.7)";g.lineWidth=.7;g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo((x0+x1)/2,(y0+y1)/2+5,x1,y1);g.stroke();
  for(let i=0;i<=n;i++){const k=i/n,x=x0+(x1-x0)*k,y=y0+(y1-y0)*k+10*k*(1-k)+1.4,f=.6+.4*Math.sin(t*3+i*1.9);
    g.globalAlpha=a*f;g.shadowColor=BULBS[i%4];g.shadowBlur=6;blob(g,BULBS[i%4],x,y,1.5,1.9);g.shadowBlur=0;g.globalAlpha=1}
}
// A fir with snow on its boughs, coloured lights and a star. x,y: the foot of the trunk.
function magicTree(g,x,y,s,t){g.save();g.translate(x,y);g.scale(s,s);
  g.save();g.globalCompositeOperation="lighter";glow(g,0,-30,30+3*Math.sin(t*2),"rgba(255,225,130,.24)");g.restore();
  g.fillStyle="#5a3820";g.fillRect(-3,-8,6,9);
  for(let i=0;i<4;i++){const w=19-i*3.6,b=-6-i*10;tri(g,i%2?"#24784a":"#1d6a40",[-w,b],[0,b-19],[w,b]);
    g.strokeStyle="rgba(244,249,255,.85)";g.lineWidth=1.4;g.beginPath();g.moveTo(-w+2,b-1);g.quadraticCurveTo(-w*.4,b-5,0,b-2);g.quadraticCurveTo(w*.5,b-6,w-3,b-2);g.stroke()}
  for(let i=0;i<9;i++){const py=-9-i*4,pw=15-i*1.5;g.globalAlpha=.6+.4*Math.sin(t*3+i*1.7);blob(g,BULBS[i%4],(R(i+3)-.5)*pw*1.7,py,1.7,1.7);g.globalAlpha=1}
  star4(g,0,-56,5.5,t);g.restore()}
function candyPole(g,t,x,y,h,night){
  blob(g,mix("#ffffff","#8d97c2",night),x,y,13,4);
  g.save();g.beginPath();g.rect(x-3,y-h,6,h);g.clip();g.fillStyle="#f6f2ea";g.fillRect(x-3,y-h,6,h);
  g.strokeStyle="#cf3b2e";g.lineWidth=3.4;for(let k=-2;k<h/8+2;k++){g.beginPath();g.moveTo(x-6,y-h+k*8+6);g.lineTo(x+6,y-h+k*8-2);g.stroke()}
  g.fillStyle="rgba(40,20,60,"+(.15+.2*night).toFixed(2)+")";g.fillRect(x+1,y-h,2,h);g.restore();
  g.save();g.globalCompositeOperation="lighter";glow(g,x,y-h-5,16+2*Math.sin(t*3),"rgba(255,226,130,.55)");g.restore();
  g.fillStyle="#f0c040";g.beginPath();g.arc(x,y-h-5,6,0,7);g.fill();blob(g,"#fff3b0",x-2,y-h-7,2,1.8);
}
// A snowy gable: the two slopes from (x0,y) and (x1,y) up to (cx,top).
function snowGable(g,x0,x1,y,top,fill,snow){
  const cx=(x0+x1)/2;tri(g,fill,[x0,y],[cx,top],[x1,y]);
  g.fillStyle=snow;g.beginPath();g.moveTo(x0-4,y+1);g.lineTo(cx,top-4);g.lineTo(x1+4,y+1);g.lineTo(x1-3,y+1);
  const n=5;for(let i=n-1;i>=0;i--){const k=(i+.5)/n,px=cx+(x1-3-cx)*k,py=top+3+(y-top-2)*k;g.quadraticCurveTo(px+3,py+2.5,cx+(x1-3-cx)*i/n,top+3+(y-top-2)*i/n)}
  for(let i=1;i<=n;i++){const k=(i-.5)/n,px=cx-(cx-x0-3)*k,py=top+3+(y-top-2)*k;g.quadraticCurveTo(px-3,py+2.5,cx-(cx-x0-3)*i/n,top+3+(y-top-2)*i/n)}
  g.closePath();g.fill();
}
// The toy workshop. night 0..1 darkens it; lit scales its window light.
function workshop(g,t,night,lit=1){
  const wood=mix("#a8653a","#4a2c34",night),log=mix("#8a4e2c","#35202c",night),roof=mix("#9a3a34","#3c1c34",night);
  const roof2=mix("#2f6f5a","#16303c",night),snow=mix("#ffffff","#9aa4cc",night),a=clamp(night*1.2+.45)*lit;
  const wall=(x,y,w,h)=>{g.fillStyle=wood;g.fillRect(x,y,w,h);g.fillStyle=log;for(let r=y+5;r<y+h;r+=6)g.fillRect(x,r,w,1.4);g.fillRect(x+w-4,y,4,h)};
  const pane=(x,y,w,h,i)=>{const f=.8+.2*Math.sin(t*(2+R(i))+i*3);g.fillStyle=log;g.fillRect(x-1.5,y-1.5,w+3,h+3);g.fillStyle=mix("#5a6a8a","#1a1830",night);g.fillRect(x,y,w,h);
    g.fillStyle="rgba(255,205,110,"+clamp(a*f).toFixed(3)+")";g.fillRect(x,y,w,h);g.fillStyle=log;g.fillRect(x+w/2-.6,y,1.2,h);g.fillRect(x,y+h/2-.6,w,1.2);g.fillStyle=snow;g.fillRect(x-2,y+h+1,w+4,2)};
  wall(64,118,24,24);snowGable(g,61,91,119,100,roof2,snow);pane(71,124,9,9,1);                           // the side cottage
  wall(154,96,22,46);snowGable(g,152,178,97,68,roof2,snow);pane(160,104,9,10,2);pane(160,124,9,9,3);      // the toy tower
  g.fillStyle=log;g.fillRect(138,68,9,22);g.fillStyle=snow;g.fillRect(136,66,13,4);                       // the chimney and its smoke
  for(let i=0;i<4;i++){const k=(t*.25+i*.25)%1;blob(g,"rgba(225,232,248,"+(.45*(1-k)).toFixed(2)+")",142.5+k*14+Math.sin(k*7+i)*3,62-k*34,3+k*6,3+k*5)}
  wall(86,104,70,38);snowGable(g,80,162,106,64,roof,snow);
  tri(g,wood,[104,104],[121,82],[138,104]);g.fillStyle=log;g.beginPath();g.arc(121,94,8,0,7);g.fill();    // the round window
  g.fillStyle="rgba(255,214,130,"+clamp(a+.1).toFixed(3)+")";g.beginPath();g.arc(121,94,6.2,0,7);g.fill();g.fillStyle=log;g.fillRect(120.4,88,1.2,12);g.fillRect(115,93.4,12,1.2);
  pane(92,114,13,13,4);pane(137,114,13,13,5);
  g.fillStyle=mix("#b8392e","#521c2c",night);g.beginPath();g.moveTo(112,142);g.lineTo(112,122);g.arc(121,122,9,Math.PI,0);g.lineTo(130,142);g.fill();
  g.strokeStyle=mix("#2f8f4e","#1c4a3a",night);g.lineWidth=2.6;g.beginPath();g.arc(121,125,4.6,0,7);g.stroke();blob(g,"#e0483a",121,130,2,1.6);blob(g,"#f0c040",126,133,1.2,1.2);
  bulbs(g,t,84,106,121,106,6,lit?1:.3);bulbs(g,t,121,106,158,106,6,lit?1:.3);
  candyPole(g,t,188,142,44,night);
  magicTree(g,181,143,.3,t);
}
// A reindeer's head, facing us. WHY a brown nose: the red one belongs to a famous reindeer.
function reindeer(g,x,y,s,t){
  g.save();g.translate(x,y+Math.sin(t*1.6+x)*1.2);g.scale(s,s);
  g.strokeStyle="#d8b88a";g.lineWidth=2.6;g.lineCap="round";
  for(const k of[-1,1]){g.beginPath();g.moveTo(k*6,-12);g.quadraticCurveTo(k*18,-18,k*17,-31);g.moveTo(k*13,-18);g.lineTo(k*23,-21);g.moveTo(k*17,-24);g.lineTo(k*11,-30);g.stroke()}
  for(const k of[-1,1]){g.save();g.translate(k*12,-7);g.rotate(k*(.9+.12*Math.sin(t*2+k)));blob(g,"#8a5a38",0,-4,4,8);blob(g,"#e0b090",0,-4,1.8,5);g.restore()}
  blob(g,"#a06c42",0,0,12.5,14);blob(g,"#e6c6a0",0,8,9,8);blob(g,"#3a2418",0,6,4.2,3.2);blob(g,"#fff",-1.4,4.8,1.2,.8);
  const blink=((t*.4+x*.03)%3)<.09;
  for(const k of[-1,1]){if(blink){g.strokeStyle="#241418";g.lineWidth=1.2;g.beginPath();g.moveTo(k*5-2.4,-4);g.lineTo(k*5+2.4,-4);g.stroke()}
    else{blob(g,"#241418",k*5,-4,2.4,2.8);blob(g,"#fff",k*5+.8,-5,.8,.8)}}
  g.fillStyle="#c0392b";g.fillRect(-9,13,18,4);blob(g,"#f0c040",0,19,3,3);g.restore();
}
function toyShelves(g,cx,y){
  for(const r of[0,1]){g.fillStyle="#6b4526";g.fillRect(cx-36,y+19+r*22,72,3)}
  g.fillStyle="#e74c3c";g.fillRect(cx-32,y+9,10,10);g.fillStyle="#3b82d0";g.fillRect(cx-21,y+9,10,10);g.fillStyle="#f1c40f";g.fillRect(cx-27,y,10,9);
  blob(g,"#c98a4a",cx+3,y+12,6,7);blob(g,"#c98a4a",cx+3,y+3,5,4.6);for(const k of[-1,1])blob(g,"#c98a4a",cx+3+k*4,y-1,2,2);for(const k of[-1,1])blob(g,"#241418",cx+3+k*1.8,y+2.4,.8,.8);
  blob(g,"#2ecc71",cx+24,y+12,7,7);g.strokeStyle="#fff";g.lineWidth=1.2;g.beginPath();g.arc(cx+24,y+12,4,-.6,2.2);g.stroke();
  g.fillStyle="#c0392b";g.fillRect(cx-30,y+30,18,11);g.fillStyle="#f6f2ea";g.fillRect(cx-31,y+29,20,3);g.fillRect(cx-31,y+39,20,3);                       // a drum
  g.fillStyle="#3f8f6a";g.fillRect(cx-4,y+32,20,7);g.fillRect(cx+9,y+25,7,8);for(const k of[0,12])blob(g,"#241418",cx+k,y+40,3,3);                         // a train of wood
  g.fillStyle="#8a4ab8";g.fillRect(cx+22,y+29,12,12);g.fillStyle="#f0c040";g.fillRect(cx+27,y+29,2,12);g.fillRect(cx+22,y+34,12,2);
}
// The workshop from inside: four lit arched windows, one per room (the zones are the four quarters).
function workshopMap(g,t){nightSky(g);stars(g,t,1,40);aurora(g,t,.8);
  g.fillStyle="#8a5230";g.fillRect(24,28,192,126);g.fillStyle="#6a3c24";for(let r=36;r<154;r+=9)g.fillRect(24,r,192,2);
  for(const x of[24,208]){g.fillStyle="#5a321e";g.fillRect(x,28,8,126);for(let r=32;r<154;r+=9)blob(g,"#b9804e",x+4,r+1,3.4,3.4)}
  snowGable(g,16,224,30,3,"#9a3a34","#eef3fb");bulbs(g,t,24,30,120,30,12);bulbs(g,t,120,30,216,30,12);
  const room=(x,y,i,draw)=>{const w=78,h=50,cx=x+w/2;arch(g,cx,y-6,w,h+6);g.save();g.clip();
    g.fillStyle="#4a2a34";g.fillRect(x,y-6,w,h+6);g.globalCompositeOperation="lighter";glow(g,cx,y+h*.6,w*.8,"rgba(255,200,120,"+(.3+.06*Math.sin(t*3+i*1.7)).toFixed(2)+")");g.globalCompositeOperation="source-over";draw(cx,y);g.restore();
    g.strokeStyle="#4a2a16";g.lineWidth=3;arch(g,cx,y-6,w,h+6);g.stroke();g.fillStyle="#f4f7fb";g.fillRect(x-3,y+h-1,w+6,3)};
  room(38,36,0,(cx,y)=>{g.fillStyle="#6a4a48";g.fillRect(cx-22,y+18,44,30);g.fillStyle="#1b1020";g.fillRect(cx-14,y+26,28,22);for(let i=0;i<4;i++){const f=Math.sin(t*9+i)*3;tri(g,i%2?"#ff9a3c":"#ffd36b",[cx-12+i*7,y+48],[cx-9+i*7,y+30+f],[cx-6+i*7,y+48])}
    for(const k of[-1,1]){g.fillStyle=k<0?"#c0392b":"#2f8f4e";g.fillRect(cx+k*16-3,y+19,6,9);g.fillRect(cx+k*16-3,y+25,k*8,5)}});                          // stockings
  room(124,36,1,(cx,y)=>{reindeer(g,cx,y+31,.78,t*.6);g.fillStyle="#d9a840";g.fillRect(cx-39,y+43,78,7)});
  room(38,92,2,(cx,y)=>toyShelves(g,cx,y));
  room(124,92,3,(cx,y)=>{g.fillStyle="#b9773a";g.fillRect(cx-16,y+22,32,22);tri(g,"#b9773a",[cx-20,y+23],[cx,y+6],[cx+20,y+23]);g.strokeStyle="#fff";g.lineWidth=1.6;g.beginPath();g.moveTo(cx-20,y+23);g.lineTo(cx,y+6);g.lineTo(cx+20,y+23);g.stroke();
    g.fillStyle="#7a3b2a";g.fillRect(cx-4,y+32,8,12);for(let i=0;i<4;i++)blob(g,["#e74c3c","#2ecc71","#f1c40f"][i%3],cx-12+i*8,y+20,1.6,1.6)});
}
// The sleigh crossing the sky: two reindeer in line, the red sleigh and a trail of gold dust.
function flyingSleigh(g,t){
  const deer=(x,y,k)=>{const s=Math.sin(t*9+k);g.strokeStyle="#7a4e30";g.lineWidth=2;g.lineCap="round";g.beginPath();
    for(const[dx,d]of[[-6,1],[-3,-1],[5,1],[8,-1]]){g.moveTo(x+dx,y+2);g.lineTo(x+dx+d*5*s,y+11)}g.moveTo(x+8,y-1);g.lineTo(x+13,y-8);g.stroke();
    blob(g,"#a06c42",x,y,10,4.8);blob(g,"#a06c42",x+15,y-10,5,3.8);blob(g,"#3a2418",x+19.5,y-9.5,1.5,1.3);blob(g,"#241418",x+15.5,y-11,.9,.9);
    g.strokeStyle="#d8b88a";g.lineWidth=1.2;g.beginPath();g.moveTo(x+13,y-13);g.lineTo(x+10,y-21);g.lineTo(x+14,y-19);g.moveTo(x+11,y-17);g.lineTo(x+6,y-19);g.stroke()};
  for(let i=1;i<16;i++){const k=(t*.9+i*.37)%1;blob(g,"rgba(255,226,130,"+(.85*(1-i/16)).toFixed(2)+")",-18-i*6-k*5,4+Math.sin(i*2.3)*5+k*6,1.7-i*.08,1.7-i*.08)}
  g.strokeStyle="#f0c040";g.lineWidth=.9;g.beginPath();g.moveTo(8,0);g.quadraticCurveTo(40,6,66,-4);g.stroke();
  g.fillStyle="#c0362c";g.beginPath();g.moveTo(-18,-8);g.quadraticCurveTo(-16,8,0,8);g.quadraticCurveTo(14,8,15,-4);g.lineTo(6,-1);g.lineTo(-12,-1);g.closePath();g.fill();
  blob(g,"#7a4a8a",-9,-6,6,6);g.fillStyle="#2f8f5b";g.fillRect(-4,-9,7,8);g.fillStyle="#f0c040";g.fillRect(-1.2,-9,1.6,8);
  g.strokeStyle="#f0c040";g.lineWidth=1.8;g.beginPath();g.moveTo(-18,13);g.lineTo(8,13);g.quadraticCurveTo(18,12,16,5);g.moveTo(-10,8);g.lineTo(-10,13);g.moveTo(4,8);g.lineTo(4,13);g.stroke();
  deer(34,1,0);deer(64,-5,2.2);
}

// ---- 22-scenes-advent.js
/* The advent scenes (advent.js ADV_SCENE). Each draws the place and returns where the hidden thing glows (240 space). */
const ADV_SCENE={
 window(g,t){indoor(g);win(g,78,30,84,100);stars(g,t,.9);g.save();g.beginPath();g.rect(80,32,80,96);g.clip();stars(g,t,1,30);g.restore();
   g.fillStyle="#5a4078";g.fillRect(70,128,100,8);return[120,124]},
 hearth(g,t){hall(g);g.fillStyle="#5b4a6b";g.fillRect(70,70,100,70);g.fillStyle="#1b1020";g.fillRect(86,88,68,52);
   for(let i=0;i<5;i++){const f=Math.sin(t*9+i)*3;tri(g,i%2?"#ff9a3c":"#ffd36b",[96+i*12,138],[102+i*12,108+f-(i%2)*8],[108+i*12,138])}
   glow(g,120,120,50,"rgba(255,150,60,.35)");return[120,134]},
 library(g,t){indoor(g);const C=["#8e3b3b","#3b5f8e","#3b8e5a","#8e7a3b","#6a3b8e"];
   for(let r=0;r<3;r++){g.fillStyle="#3a2a1c";g.fillRect(30,58+r*30,180,4);for(let i=0;i<14;i++){g.fillStyle=C[(i+r*3)%5];g.fillRect(34+i*12.5,36+r*30,10,22)}}
   const k=Math.sin(t*14)*1.2;g.fillStyle="#f0c86e";g.fillRect(146+k,66,10,22);return[151,62]},
 snowman(g,t,night){out(g,t,night*.4);snowfall(g,t);blob(g,"#f4f7fb",120,124,22,20);blob(g,"#f4f7fb",120,94,15,14);
   g.fillStyle="#1b1230";g.fillRect(108,74,24,5);g.fillRect(113,58,14,17);g.beginPath();g.arc(115,91,1.6,0,7);g.arc(125,91,1.6,0,7);g.fill();
   g.strokeStyle="#c0392b";g.lineWidth=4;g.beginPath();g.moveTo(106,104);g.lineTo(134,104);g.stroke();return[121,97]},
 boots(g,t){indoor(g);g.fillStyle="#5a4078";g.fillRect(0,128,240,10);
   for(const x of[92,134]){g.fillStyle="#7a3b2a";g.fillRect(x-10,92,20,40);g.beginPath();g.ellipse(x+6,132,18,7,0,0,7);g.fill();g.fillStyle="#f3ead2";g.fillRect(x-11,88,22,7)}
   blob(g,"#f29b3a",92,86,6,6);return[134,86]},
 lake(g,t,night){out(g,t,night*.5);const gr=g.createLinearGradient(0,112,0,146);gr.addColorStop(0,"#bfe3f5");gr.addColorStop(1,"#7fb2d9");
   g.fillStyle=gr;g.beginPath();g.ellipse(120,130,100,20,0,0,7);g.fill();g.strokeStyle="rgba(255,255,255,.7)";g.lineWidth=1;
   for(let i=0;i<4;i++){g.beginPath();g.moveTo(50+i*40,124+i%2*6);g.lineTo(70+i*40,128);g.stroke()}glow(g,140,132,22,"rgba(255,243,176,.6)");return[140,132]},
 cauldron(g,t){indoor(g);glow(g,120,96,60,"rgba(240,200,110,.35)");
   for(let i=0;i<6;i++){const k=(t*.6+i/6)%1;blob(g,"rgba(255,225,130,"+(1-k).toFixed(2)+")",104+R(i)*32,96-k*50,4+R(i+3)*4,4+R(i+3)*4)}
   blob(g,"#2b2238",120,118,36,26);blob(g,"#f0c86e",120,98,30,7);g.fillStyle="#2b2238";g.fillRect(84,96,72,4);return[120,98]},
 rose(g,t){indoor(g);win(g,30,30,50,80);win(g,160,30,50,80);g.fillStyle="#6b4520";g.fillRect(104,116,32,24);
   g.strokeStyle="#3f8a4a";g.lineWidth=3;g.beginPath();g.moveTo(120,116);g.quadraticCurveTo(114,96,120,80);g.stroke();
   blob(g,"#3f8a4a",112,100,7,4);glow(g,120,74,30,"rgba(255,150,170,.45)");for(let i=0;i<5;i++){const a=i/5*6.283+t*.3;blob(g,"#e75a7c",120+Math.cos(a)*6,74+Math.sin(a)*6,6,6)}
   blob(g,"#ffb3c4",120,74,5,5);return[120,74]},
 ginger(g,t){indoor(g);g.fillStyle="#3a2a1c";g.fillRect(20,130,200,10);g.fillStyle="#b9773a";g.fillRect(80,82,80,48);
   tri(g,"#b9773a",[74,84],[120,48],[166,84]);g.strokeStyle="#fff";g.lineWidth=2.5;g.beginPath();g.moveTo(74,84);g.lineTo(120,48);g.lineTo(166,84);g.stroke();
   for(const[x,y]of[[92,96],[136,96]]){g.fillStyle="#ffcf5c";g.fillRect(x,y,14,14)}g.fillStyle="#7a3b2a";g.fillRect(112,108,16,22);
   for(let i=0;i<6;i++)blob(g,["#e74c3c","#2ecc71","#f1c40f"][i%3],86+i*14,80,3,3);return[143,103]},
 bells(g,t,night){stars(g,t,night);g.fillStyle="#3a3768";g.fillRect(70,40,100,106);g.fillStyle="#150e26";g.fillRect(84,54,72,60);
   const sw=Math.sin(t*3)*.25;for(const[x,s]of[[102,1],[138,.8]]){g.save();g.translate(x,60);g.rotate(s===1?sw:-sw*.5);g.fillStyle="#d9a441";
     g.beginPath();g.moveTo(-12*s,30*s);g.quadraticCurveTo(-11*s,4,0,2);g.quadraticCurveTo(11*s,4,12*s,30*s);g.closePath();g.fill();g.restore()}return[102,94]},
 lumpkins(g,t,night){out(g,t,night*.4);snowfall(g,t,18);for(let i=0;i<3;i++){const x=72+i*48,y=128-Math.abs(Math.sin(t*3+i))*8*(i===1?2:1);
   blob(g,["#c9a0dc","#a0d8c0","#f2c38b"][i],x,y,15,12);blob(g,"#1b1230",x-5,y-3,1.8,1.8);blob(g,"#1b1230",x+5,y-3,1.8,1.8)}return[120,136]},
 cave(g,t){g.fillStyle="#0a0712";g.fillRect(0,0,240,240);glow(g,70,110,70,"rgba(240,200,110,.3)");
   g.fillStyle="#2a2238";for(let i=0;i<9;i++)tri(g,"#1c1628",[i*30,0],[i*30+15,30+R(i)*30],[i*30+30,0]);
   g.fillStyle="#6b4a2b";g.fillRect(64,104,12,18);blob(g,"#ffd36b",70,100,6,8);glow(g,180,80,16+4*Math.sin(t*2),"rgba(255,243,176,.5)");return[180,80]},
 choir(g,t){hall(g);for(let i=0;i<5;i++){const x=48+i*36,o=Math.sin(t*4+i)*1.5;g.fillStyle="#7a1f2b";g.beginPath();g.moveTo(x-12,140);g.lineTo(x+12,140);g.lineTo(x+7,104);g.lineTo(x-7,104);g.fill();
   g.fillStyle="#fff";g.fillRect(x-8,104,16,6);blob(g,"#f3d2b3",x,96,7,7);blob(g,"#1b1230",x,98+o*.3,2,1.6+o*.4)}
   g.fillStyle="#fbe9c3";g.font="16px serif";g.textAlign="center";g.fillText("♪",70+Math.sin(t)*10,64);g.fillText("♫",170,56+Math.sin(t*1.3)*6);return[120,52]},
 knight(g,t){indoor(g);g.fillStyle="#c9a241";g.fillRect(56,34,92,100);g.fillStyle="#3b5f8e";g.fillRect(64,42,76,84);
   g.fillStyle="#9aa3ad";g.fillRect(90,70,24,40);blob(g,"#9aa3ad",102,62,10,11);g.fillStyle="#1b1230";g.fillRect(96,60,12,3);
   const a=-.5+Math.sin(t*2)*.05;g.save();g.translate(112,80);g.rotate(a);g.fillStyle="#dfe6ee";g.fillRect(0,-2,50,4);g.restore();return[176,58]},
 forest(g,t,night){SEASON="winter";hill(g,night*.5);snowfall(g,t,20);
   for(let i=0;i<7;i++){const x=20+i*34,h=50+R(i)*30;tri(g,"#1f5a37",[x-16,134],[x,134-h],[x+16,134]);tri(g,"#eef3f8",[x-6,140-h*.7],[x,134-h],[x+6,140-h*.7])}
   const dx=60+((t*12)%60);glow(g,dx,118,20,"rgba(200,240,255,.5)");g.fillStyle="#e6f6ff";g.fillRect(dx-8,112,16,8);g.fillRect(dx+6,104,4,10);
   g.fillRect(dx-6,120,2,8);g.fillRect(dx+5,120,2,8);return[190,130]},
 parcel(g,t){indoor(g);for(let i=0;i<8;i++){g.fillStyle=["#f3ead2","#e8d7b5"][i%2];g.save();g.translate(30+i*24,60+R(i)*40);g.rotate(R(i+2)-.5);g.fillRect(0,0,20,14);g.restore()}
   g.fillStyle="#3b8e5a";g.fillRect(92,96,56,40);g.fillStyle="#c0392b";g.fillRect(116,96,8,40);g.fillRect(92,112,56,8);
   blob(g,"#c0392b",112,94,8,5);blob(g,"#c0392b",128,94,8,5);return[120,116]},
 clock(g,t){indoor(g);blob(g,"#5b4a6b",120,82,52,52);blob(g,"#f3ead2",120,82,44,44);g.strokeStyle="#1b1230";g.lineWidth=3;
   const s=Math.floor(t)*6.283/12;g.beginPath();g.moveTo(120,82);g.lineTo(120+Math.cos(s-Math.PI/2)*34,82+Math.sin(s-Math.PI/2)*34);g.moveTo(120,82);g.lineTo(140,82);g.stroke();
   for(const[x,y,r,d]of[[78,128,12,1],[100,134,8,-1]]){g.save();g.translate(x,y);g.rotate(t*d);g.fillStyle="#b08a4a";g.fillRect(-r,-2,r*2,4);g.fillRect(-2,-r,4,r*2);g.restore()}return[90,130]},
 fountain(g,t,night){out(g,t,night*.4);blob(g,"#9fb4c9",120,132,50,10);g.fillStyle="#9fb4c9";g.fillRect(112,96,16,36);
   for(let i=0;i<5;i++){const a=i/5*6.283;blob(g,"rgba(220,240,255,.9)",120+Math.cos(a)*16,92+Math.sin(a)*6,7,9)}
   const k=(t*60)%360;glow(g,104,90,14,"hsla("+k+",90%,75%,.8)");return[104,90]},
 longnight(g,t){g.fillStyle="#04050f";g.fillRect(0,0,240,240);stars(g,t,1,70);hill(g,1);workshop(g,t,1);
   glow(g,186,44,12+4*Math.sin(t*3),"rgba(255,243,176,.8)");return[186,44]},
 tree(g,t){hall(g);for(let i=0;i<4;i++)tri(g,"#1f6a3f",[120-20-i*12,58+i*22],[120,30+i*18],[120+20+i*12,58+i*22]);g.fillStyle="#6b4520";g.fillRect(112,124,16,14);
   for(let i=0;i<14;i++){const y=50+R(i)*70,w=(y-30)*.6,x=120+(R(i+5)-.5)*w*1.6;blob(g,["#e74c3c","#f1c40f","#3498db","#e67e22"][i%4],x,y,3,3)}
   star4(g,120,28,9,t);return[138,98]},
 eve(g,t,night){const gr=g.createLinearGradient(0,0,0,170);gr.addColorStop(0,"#070a1f");gr.addColorStop(1,"#1d2150");g.fillStyle=gr;g.fillRect(0,0,240,240);stars(g,t,1,60);hill(g,1);workshop(g,t,1);return[120,110]}
};

// ---- 22-scenes-redo.js
/* The cleanup pass: the scenes that still had the flat first look, redrawn to match the rest (rooms, stone, night
   light, shading). Loaded after 22-scenes-advent and before 23 builds SCENES, so these replace the old ones.
   Every hidden thing stays where the story's find points expect it. Night scenes draw their own sky. */
function moon(g,x,y,r){g.save();g.globalCompositeOperation="lighter";glow(g,x,y,r*4,"rgba(200,215,255,.25)");g.restore();
  blob(g,"#f4f1dc",x,y,r,r);blob(g,"rgba(10,15,51,.92)",x-r*.45,y-r*.25,r*.85,r*.85)}
function night(g,t,mx){nightSky(g);stars(g,t,1,55);if(mx!=null)moon(g,mx,30,9)}
// Stone with courses and a rounded tower's shading: lighter in the middle, darker at both edges.
function stoneBlock(g,x,y,w,h,light,dark){
  const gr=g.createLinearGradient(x,0,x+w,0);gr.addColorStop(0,dark);gr.addColorStop(.45,light);gr.addColorStop(1,dark);g.fillStyle=gr;g.fillRect(x,y,w,h);
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.strokeStyle="rgba(0,0,0,.14)";g.lineWidth=.8;   // soft courses: fine grain costs JPEG bytes
  for(let r=0,yy=y;yy<y+h;r++,yy+=14){g.beginPath();g.moveTo(x,yy);g.lineTo(x+w,yy);g.stroke();for(let xx=x+(r%2)*15;xx<x+w;xx+=30){g.beginPath();g.moveTo(xx,yy);g.lineTo(xx,yy+11);g.stroke()}}
  g.restore();
}
function arch(g,cx,top,w,h){g.beginPath();g.moveTo(cx-w/2,top+h);g.lineTo(cx-w/2,top+w/2);g.arc(cx,top+w/2,w/2,Math.PI,0);g.lineTo(cx+w/2,top+h);g.closePath()}
function niche(g,cx,top,w,h,t){arch(g,cx,top,w,h);g.fillStyle="#1a1428";g.fill();
  g.save();arch(g,cx,top,w,h);g.clip();g.globalCompositeOperation="lighter";glow(g,cx,top+h*.6,w*.8,"rgba(255,190,110,"+(.28+.06*Math.sin(t*3+cx)).toFixed(2)+")");g.restore();
  g.strokeStyle="#7d7896";g.lineWidth=2.5;arch(g,cx,top,w,h);g.stroke();g.fillStyle="#f4f7fb";g.fillRect(cx-w/2-3,top+h-1,w+6,3)}
Object.assign(ADV_SCENE,{
 stable(g,t){night(g,t,196);                                                                  // the reindeer stable, with the post by each stall
   g.fillStyle="#8a5230";g.fillRect(26,50,188,102);g.fillStyle="#6a3c24";for(let x=34;x<214;x+=12)g.fillRect(x,50,1.6,102);
   snowGable(g,18,222,52,22,"#9a3a34","#eef3fb");bulbs(g,t,30,53,120,53,8,.9);bulbs(g,t,120,53,210,53,8,.9);
   niche(g,112,58,18,22,t);blob(g,"#d9a840",112,77,7,3);
   for(const[x,top,w,h,y,s]of[[70,70,40,40,98,.82],[150,64,56,60,96,1.05]]){niche(g,x,top,w,h,t);reindeer(g,x,y,s,t*.7);
     g.fillStyle="#5a321e";g.fillRect(x-w/2-3,top+h,w+6,6);g.fillStyle="#d9a840";for(let k=0;k<9;k++)blob(g,"#d9a840",x-w/2+k*w/8,top+h,4,2.2)}
   for(const[x,y]of[[70,126],[150,138]]){g.fillStyle="#fff6dc";g.fillRect(x-10,y-7,20,13);g.strokeStyle="#c9b27a";g.lineWidth=1;g.strokeRect(x-10,y-7,20,13);g.beginPath();g.moveTo(x-10,y-7);g.lineTo(x,y);g.lineTo(x+10,y-7);g.stroke();blob(g,"#c0392b",x,y+.5,2.6,2.6)}
   return[150,122]},
 bells(g,t){night(g,t,52);
   tri(g,"#2a2e4a",[54,36],[120,2],[186,36]);g.fillStyle="#eef3fb";g.beginPath();g.moveTo(120,2);g.lineTo(96,22);g.quadraticCurveTo(120,16,144,22);g.closePath();g.fill();   // the roof, snow on top
   stoneBlock(g,62,34,116,116,"#5a6080","#2c3048");
   arch(g,120,44,76,92);g.fillStyle="#0e1330";g.fill();g.save();arch(g,120,44,76,92);g.clip();stars(g,t,.8,14);g.restore();g.strokeStyle="#7d7896";g.lineWidth=3;arch(g,120,44,76,92);g.stroke();
   g.fillStyle="#4a3423";g.fillRect(80,56,80,6);                                                               // the beam
   const sw=Math.sin(t*3)*.25;
   for(const[x,s]of[[102,1],[138,.8]]){g.save();g.translate(x,60);g.rotate(s===1?sw:-sw*.5);
     const bg=g.createLinearGradient(-12*s,0,12*s,0);bg.addColorStop(0,"#9a6a1e");bg.addColorStop(.4,"#f2cf6a");bg.addColorStop(1,"#8a5a16");g.fillStyle=bg;
     g.beginPath();g.moveTo(-13*s,30*s);g.quadraticCurveTo(-11*s,4,0,2);g.quadraticCurveTo(11*s,4,13*s,30*s);g.closePath();g.fill();
     g.fillStyle="#7a4e14";g.fillRect(-13*s,28*s,26*s,3*s);blob(g,"#5a3a10",0,33*s,3*s,3*s);g.restore()}
   g.fillStyle="#f4f7fb";g.fillRect(80,135,80,3);return[102,94]},
 stairs(g,t){indoor(g);sconces(g,t);
   for(let i=0;i<6;i++){const x=52+i*22,y=126-i*15,gold=i===2;
     g.fillStyle="rgba(0,0,0,.25)";g.fillRect(x+3,y+8,44,5);                                                       // its shadow
     g.fillStyle=gold?"#c9a24a":"#8a8aa8";g.fillRect(x,y,44,4);g.fillStyle=gold?"#8a6a2a":"#55557a";g.fillRect(x,y+4,44,6)}   // top face, front face
   g.save();g.globalCompositeOperation="lighter";glow(g,118,96,14+3*Math.sin(t*5),"rgba(255,230,140,.5)");g.restore();
   return[118,90]},
 clock(g,t){indoor(g);
   const wd=g.createLinearGradient(66,0,174,0);wd.addColorStop(0,"#4a2c18");wd.addColorStop(.5,"#7a4a2a");wd.addColorStop(1,"#4a2c18");g.fillStyle=wd;g.fillRect(70,24,100,124);   // the case
   const br=g.createRadialGradient(110,70,10,120,82,56);br.addColorStop(0,"#f6d98a");br.addColorStop(1,"#a8782a");blob(g,"#000",121,84,52,52);g.fillStyle=br;g.beginPath();g.arc(120,82,52,0,7);g.fill();
   blob(g,"#f6efdc",120,82,44,44);g.fillStyle="#3a2414";for(let k=0;k<12;k++){const a=k*Math.PI/6;g.beginPath();g.arc(120+Math.cos(a)*38,82+Math.sin(a)*38,k%3?1.4:2.6,0,7);g.fill()}
   g.strokeStyle="#1b1230";g.lineCap="round";const s=Math.floor(t)*6.283/12;g.lineWidth=3;g.beginPath();g.moveTo(120,82);g.lineTo(120+Math.cos(s-Math.PI/2)*32,82+Math.sin(s-Math.PI/2)*32);g.stroke();
   g.lineWidth=4;g.beginPath();g.moveTo(120,82);g.lineTo(140,82);g.stroke();blob(g,"#b08a4a",120,82,3.5,3.5);
   const gear=(x,y,r,d)=>{g.save();g.translate(x,y);g.rotate(t*d);const gg=g.createRadialGradient(-r*.3,-r*.3,1,0,0,r);gg.addColorStop(0,"#f2d27a");gg.addColorStop(1,"#9a6e2a");g.fillStyle=gg;
     g.beginPath();for(let k=0;k<20;k++){const a=k*Math.PI/10,rr=k%2?r:r*.8;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}g.closePath();g.fill();blob(g,"#5a3a14",0,0,r*.3,r*.3);g.restore()};
   gear(78,128,13,1);gear(100,134,9,-1.4);return[90,130]},
 friend(g,t){night(g,t,190);                                                                 // the child's own dog on a snowy hill, with the letter
   g.save();g.translate(14,52);g.scale(.42,.42);workshop(g,t,1);g.restore();
   const sn=g.createLinearGradient(0,128,0,160);sn.addColorStop(0,"#eef3fb");sn.addColorStop(1,"#b9c6de");g.fillStyle=sn;g.beginPath();g.ellipse(120,196,170,62,0,0,7);g.fill();
   g.save();g.translate(63.6,36.8);g.scale(.8,.8);drawFriend(g,t);g.restore();
   return[150,124]},
 lane(g,t){night(g,t,null);
   // REF: the five shop signs: a candy cane, a map, a lantern, a biscuit and a mitten, so "the shops" read as shops.
   const shopIcon=(g,i,x,y)=>{if(i===0){const p=()=>{g.beginPath();g.moveTo(x-2,y+5);g.lineTo(x-2,y-2);g.arc(x+1,y-2,3,Math.PI,0);g.stroke()};g.lineWidth=2.4;g.strokeStyle="#cf3b2e";p();g.strokeStyle="#fff";g.setLineDash([1.8,2]);p();g.setLineDash([])}
     else if(i===1){g.fillStyle="#e8d3a0";g.fillRect(x-5,y-4,10,8);g.strokeStyle="#c0392b";g.lineWidth=1;g.setLineDash([1.5,1.2]);g.beginPath();g.moveTo(x-4,y+2);g.lineTo(x,y-1);g.lineTo(x+4,y+2);g.stroke();g.setLineDash([])}
     else if(i===2){g.fillStyle="#2a2433";g.fillRect(x-3,y-5,6,1.5);g.fillStyle="#f0c040";g.fillRect(x-3,y-3.5,6,7);g.fillStyle="#2a2433";g.fillRect(x-3,y+3.5,6,1.5)}
     else if(i===3){blob(g,"#c98a4a",x,y,5,5);for(const[a,b]of[[-2,-1],[2,-2],[0,2]])blob(g,"#6a4020",x+a,y+b,.9,.9)}
     else{blob(g,"#c0362c",x,y-1,3.8,4.6);blob(g,"#c0362c",x+4,y,1.8,2.2);g.fillStyle="#f6f2ea";g.fillRect(x-4,y+2.4,8,2.6)}};
   const st=g.createLinearGradient(0,128,0,150);st.addColorStop(0,"#3a3448");st.addColorStop(1,"#241f30");g.fillStyle=st;g.fillRect(0,126,240,30);   // the cobbled street
   const C=[["#8a4656","#5a2a38"],["#456c8a","#2a4058"],["#7a6a3a","#4a3e20"],["#5a4a8a","#382a5a"],["#3f7a5e","#24503a"]];
   for(let i=0;i<5;i++){const x=8+i*46,h=50+R(i+2)*22,lean=(R(i)-.5)*6,top=130-h;
     const fg=g.createLinearGradient(x,0,x+40,0);fg.addColorStop(0,C[i][0]);fg.addColorStop(1,C[i][1]);g.fillStyle=fg;
     g.beginPath();g.moveTo(x,130);g.lineTo(x+lean,top);g.lineTo(x+40+lean,top);g.lineTo(x+40,130);g.fill();
     tri(g,"#1c1830",[x-3+lean,top],[x+20+lean,top-18],[x+43+lean,top]);
     g.fillStyle="#eef3fb";g.beginPath();g.moveTo(x-3+lean,top);g.lineTo(x+20+lean,top-18);g.lineTo(x+43+lean,top);g.lineTo(x+38+lean,top+2);g.lineTo(x+20+lean,top-13);g.lineTo(x+2+lean,top+2);g.closePath();g.fill();   // snow on the roof
     const f=.8+.2*Math.sin(t*3+i*2),win=(wx,wy,w,h)=>{g.fillStyle="rgba(255,206,120,"+f.toFixed(2)+")";g.fillRect(wx,wy,w,h);g.strokeStyle="#2a1f18";g.lineWidth=1;g.strokeRect(wx,wy,w,h);
       g.beginPath();g.moveTo(wx+w/2,wy);g.lineTo(wx+w/2,wy+h);g.moveTo(wx,wy+h/2);g.lineTo(wx+w,wy+h/2);g.stroke()};
     win(x+6,100,12,13);win(x+23,100,12,13);
     g.fillStyle=["#c0392b","#f0c86e","#2a8f6a"][i%3];g.fillRect(x+2,117,36,4);
     for(let k=0;k<6;k++){g.fillStyle=k%2?"#f4efe4":["#c0392b","#2a6a9a","#2a8f6a","#8a3a8a","#d08a2a"][i];g.beginPath();g.moveTo(x+1+k*6.3,93);g.lineTo(x+7.3+k*6.3,93);g.lineTo(x+7.3+k*6.3,98);g.quadraticCurveTo(x+4.2+k*6.3,100.5,x+1+k*6.3,98);g.fill()}   // a striped awning
     const sx=x+20+lean*.6,sy=Math.min(top+17,84);                                       // the shop's sign, where the top window was
     g.fillStyle="#f3ead2";g.beginPath();g.arc(sx,sy,10,0,7);g.fill();g.strokeStyle="#5a3a20";g.lineWidth=1.6;g.stroke();
     g.save();g.translate(sx,sy);g.scale(1.45,1.45);shopIcon(g,i,0,0);g.restore();g.save();g.globalCompositeOperation="lighter";glow(g,x+20,106,16,"rgba(255,200,110,.35)");g.restore()}
   for(const x of[54,146]){g.fillStyle="#1e1a28";g.fillRect(x-1,96,2,34);g.fillStyle="#2a2433";g.fillRect(x-4,92,8,6);   // lamp posts
     g.save();g.globalCompositeOperation="lighter";glow(g,x,94,18+2*Math.sin(t*4+x),"rgba(255,214,140,.55)");g.restore();blob(g,"#fff1c0",x,94,2.4,2.4)}
   for(let i=0;i<3;i++){const x=40+i*70+Math.sin(t*1.2+i*2)*10,y=140+Math.abs(Math.sin(t*4+i))*-2;
     tri(g,["#4a2f7a","#7a2f4a","#2f5a7a"][i],[x-8,y],[x,y-22],[x+8,y]);blob(g,"#f3d2b3",x,y-24,4.5,4.5);tri(g,"#c0362c",[x-5.5,y-26],[x+1,y-37],[x+5.5,y-26]);blob(g,"#f6f2ea",x+1,y-37,2.4,2.4);g.fillStyle="#f6f2ea";g.fillRect(x-5.5,y-28,11,2.6);
     g.fillStyle="#b9773a";g.fillRect(x+7,y-10,6,7);blob(g,"rgba(0,0,0,.25)",x,y+1,9,2)}
   snowfall(g,t,18);return[120,104]},
 platform(g,t){night(g,t,null);aurora(g,t,.7);                                                // the sleigh stop
   g.save();g.beginPath();g.rect(0,62,74,80);g.clip();stoneBlock(g,0,62,74,80,"#9cc2e2","#5a7fae");g.restore();   // a wall of ice blocks
   g.fillStyle="#f4f7fb";g.beginPath();g.ellipse(37,62,40,6,0,0,7);g.fill();
   g.save();g.globalCompositeOperation="lighter";glow(g,36,104,26+3*Math.sin(t*3),"rgba(255,243,176,.45)");g.restore();
   g.fillStyle="#f3ead2";g.fillRect(18,70,38,16);g.strokeStyle="#3a2414";g.lineWidth=1.5;g.strokeRect(18,70,38,16);star5(g,37,78.5,6.5,"#c9862a");
   g.fillStyle="#e6eefa";g.fillRect(0,136,240,104);g.fillStyle="#b9c8e4";g.fillRect(0,145,240,95);
   g.save();g.translate(112,111+Math.sin(t*2)*.8);g.scale(1.4,1.4);flyingSleigh(g,t*.25);g.restore();
   snowfall(g,t,22);
   return[37,108]},
});
ADV_SCENE.owlery=ADV_SCENE.stable;   // the format's older name for the same place

// ---- 23-scenes-home.js
/* The scene library: every name a story may use (CONTRACTS.md §1). An entry may have
   chapter(g,t,night) -> [x,y] where the hidden thing glows; place(g,t) a looping place;
   walk(g,t,e) the walk-in to that place (e 0..1); fx(g,t,u,base) a sky surprise over the place it plays in. */
function homeLetter(g,t){envelope(g,t,1);g.fillStyle="#fffaf0";g.fillRect(64,8,112,118);g.strokeStyle="#c9b27a";g.lineWidth=1.2;g.strokeRect(64,8,112,118);
  star4(g,120,24,7,t);g.strokeStyle="#8a6b3a";g.lineWidth=1.6;g.lineCap="round";
  for(let i=0;i<6;i++){g.beginPath();g.moveTo(76,42+i*11);g.lineTo(164-(i%3)*12,42+i*11);g.stroke()}
  g.fillStyle="#7a1f2b";g.font="italic 700 13px Georgia,serif";g.textAlign="right";g.fillText("With love",166,118)}
// The title on a gold ribbon: two lines (split after a possessive, else before the last two words), unfurling from the middle (u 0..1).
function titleRibbon(g,title,y,u){
  const m=/^(.+?'s)\s+(.+)$/.exec(title)||/^(.+?)\s+(\S+(?:\s+\S+)?)$/.exec(title),l1=m?m[1]:"",l2=m?m[2]:title,w=86*u,s=Math.max(0,(u-.6)/.4);
  if(u<=0)return;g.save();
  for(const d of[-1,1]){const x=120+d*(w-4);g.fillStyle="#9a6a24";g.beginPath();g.moveTo(x,y-9);g.lineTo(x+d*20,y-6);g.lineTo(x+d*13,y+5);   // the folded ends,
    g.lineTo(x+d*20,y+16);g.lineTo(x,y+15);g.closePath();g.fill();tri(g,"#6e4a14",[x,y-9],[x-d*6,y-13],[x-d*6,y-9])}            // notched, behind
  const gr=g.createLinearGradient(0,y-16,0,y+14);gr.addColorStop(0,"#fff4bf");gr.addColorStop(.5,"#f0c86e");gr.addColorStop(1,"#b8862f");
  g.fillStyle=gr;g.beginPath();g.moveTo(120-w,y-13);g.quadraticCurveTo(120,y-20,120+w,y-13);g.lineTo(120+w,y+12);g.quadraticCurveTo(120,y+5,120-w,y+12);g.closePath();g.fill();
  g.strokeStyle="#8a6020";g.lineWidth=1;g.stroke();
  if(s>0){g.globalAlpha=s;g.fillStyle="#3a1f4d";g.textAlign="center";g.textBaseline="middle";
    g.font="italic 600 8.5px Georgia,'Times New Roman',serif";g.fillText(l1,120,y-8.5);
    g.font="700 10.5px Georgia,'Times New Roman',serif";g.fillText(l2,120,y+3)}
  g.restore();
}
// The banner: a wreath round the title's first letter grows in over a starry sky. Full screen (§2h).
function bannerScene(g,t,letter,title){
  const gr=g.createRadialGradient(120,74,8,120,74,170);gr.addColorStop(0,"#3a2a66");gr.addColorStop(1,"#0a0718");g.fillStyle=gr;g.fillRect(0,0,240,240);
  stars(g,t,.8,50);const k=clamp(t/1.2),b=1-Math.pow(1-k,3);
  glow(g,120,76,70+6*Math.sin(t*3),"rgba(240,200,110,"+(.35*b).toFixed(2)+")");
  g.save();g.translate(120,78);g.scale(.6+.4*b,.6+.4*b);g.globalAlpha=b;
  for(let i=0;i<44;i++){const a=i/44*6.283,r=45+(R(i+3)-.5)*7;g.save();g.translate(Math.cos(a)*r,Math.sin(a)*r);g.rotate(a+1.57+(R(i)-.5)*1.1);
    blob(g,["#1d6a40","#2a8a52","#17573a"][i%3],0,0,12,6);g.restore()}
  for(let i=0;i<9;i++){const a=i*.698+.35,r=44+(R(i+8)-.5)*8,x=Math.cos(a)*r,y=Math.sin(a)*r;blob(g,"#d6382c",x,y,3.4,3.4);blob(g,"#d6382c",x+4.4,y+2,2.8,2.8);blob(g,"#ffd0c0",x-1,y-1,1,1)}
  blob(g,"#f0c86e",0,0,36,36);blob(g,"#1f5f6f",0,0,32,32);
  for(const k of[-1,1]){tri(g,"#c0362c",[0,46],[k*25,36],[k*24,57]);tri(g,"#a52c24",[0,48],[k*15,72],[k*5,72])}blob(g,"#d6402f",0,47,6,6);
  g.fillStyle="#fbe9c3";g.textAlign="center";g.textBaseline="alphabetic";g.font="700 44px Georgia,serif";g.fillText(letter||"R",0,15);g.restore();
  star4(g,120,16,7*b,t);
  for(let i=0;i<10;i++){const a=i/10*6.283+t*1.2,r=62+6*Math.sin(t*2+i);blob(g,"rgba(255,243,176,"+(.8*b).toFixed(2)+")",120+Math.cos(a)*r,78+Math.sin(a)*r*.75,1.8,1.8)}
  if(title)titleRibbon(g,title,162,clamp((t-.9)/.8));
}
const SKY_FX={
  sleigh:(g,t,u,base)=>{base(1,12);g.save();g.translate(-80+u*390,50+Math.sin(u*6)*9);g.rotate(Math.sin(u*6+1.4)*.08);flyingSleigh(g,t);g.restore()},
  "shooting-star":(g,t,u,base)=>{base(1,12*(1+.4*Math.sin(u*Math.PI)));const x=220-u*230,y=20+u*70;g.strokeStyle="rgba(255,243,176,"+(1-u).toFixed(2)+")";g.lineWidth=2.5;g.lineCap="round";g.beginPath();g.moveTo(x,y);g.lineTo(x+34,y-10);g.stroke();blob(g,"#fff7cf",x,y,3,3)},
  dragon:(g,t,u,base)=>{base(1,12);const x=-40+u*320,y=52+Math.sin(u*9)*10;g.save();g.translate(x,y);g.rotate(Math.sin(u*9+1.5)*.15);dragon(g,0,0,.75,t*2,true);g.restore()},
  twinkle:(g,t,u,base)=>{base(1,12*(1+.3*Math.sin(u*Math.PI)));stars(g,t*5,1,90);constellation(g,t,24,Math.floor(u*9),-8,-22)},
  fireworks:(g,t,u,base)=>{base(1.6,12);glow(g,120,100,80,"rgba(255,205,110,"+(.3*Math.sin(u*Math.PI)).toFixed(2)+")");
    for(let b=0;b<4;b++){const bt=clamp(u*1.7-b*.22),cx=50+b*46,cy=40+R(b)*22;if(bt<=0||bt>=1)continue;
      for(let i=0;i<14;i++){const a=i/14*6.283,r=bt*26;blob(g,"hsla("+(30+b*90)+",95%,72%,"+(1-bt).toFixed(2)+")",cx+Math.cos(a)*r,cy+Math.sin(a)*r+bt*bt*8,2,2)}}},
};
const SCENES={};
// Every library scene draws in its own room (LOOK, 25-look.js) and ends under a soft vignette.
const looked=(n,f)=>{const w=(g,t,nt)=>{LOOK=n;ENV.t=t;const r=f(g,t,nt);vignette(g);return r};w.looked=true;return w};
for(const n of Object.keys(ADV_SCENE))SCENES[n]={chapter:looked(n,ADV_SCENE[n]),place:looked(n,(g,t)=>{ADV_SCENE[n](g,t,1)})};
Object.assign(SCENES,{
  // The companion trots on the home hill. A tap waits for the next of four phases of his 4 s walk (§2k) and plays the
  // transition drawn from that very moment, so the zoom picks him up mid-stride with no seam.
  home:{place:(g,t)=>homeBase(g,t,1,12,true),chapter:(g,t)=>{homeBase(g,t,1,12,true);return[120,110]},base:true},
  workshop:{place:workshopMap,chapter:(g,t)=>{workshopMap(g,t);return[120,90]},
    walk:(g,t,e)=>zoomTo(g,e,121,112,2.4,()=>homeBase(g,t,1+e,12,true))},
  hall:{place:looked("hall",(g,t)=>{ADV_SCENE.hearth(g,t,1)}),chapter:looked("hall",ADV_SCENE.hearth)},
  tower:{place:(g,t)=>{nightSky(g);ADV_SCENE.stable(g,t,1)},chapter:(g,t,n)=>{nightSky(g);return ADV_SCENE.stable(g,t,n)}},
  kitchen:{place:(g,t)=>{ADV_SCENE.ginger(g,t,1)},chapter:ADV_SCENE.ginger},
  letter:{place:homeLetter,chapter:(g,t)=>{homeLetter(g,t);return[120,24]},walk:(g,t,e)=>envelope(g,t,e)},
});
// friend: in a chapter the pup with the letter; as a place a close-up on the home hill.
// The place is the home picture zoomed 1.9x onto him, the camera following as he trots (his x on the hill is
// 53.6 + .62 dx), so the zoom into it ends on the place itself. The glow rides his letter (it flips with him).
const friendCamX=t=>53.6+.62*friendWalk(t,64).dx;
SCENES.friend.place=(g,t)=>{zoomTo(g,1,friendCamX(t),116.5,1.9,()=>homeBase(g,t,1,12,true));const w=friendWalk(t,64);
  glow(g,w.dir>0?136.6:103.6,103+1.18*w.hop,16+3*Math.sin(t*4),"rgba(255,243,176,.35)")};
SCENES.friend.walk=(g,t,e)=>zoomTo(g,e,friendCamX(t),116.5,1.9,()=>homeBase(g,t,1,12,true));
for(const n of Object.keys(SKY_FX))SCENES[n]={fx:SKY_FX[n],place:(g,t)=>SKY_FX[n](g,t,.5,(l,r)=>homeBase(g,t,l,r)),chapter:(g,t)=>{SKY_FX[n](g,t,.5,(l,r)=>homeBase(g,t,l,r));return[120,60]}};
SCENES.castle=SCENES.workshop;   // the format's older name for the same place
const SCENE_NAMES=Object.keys(SCENES);
SCENES.workshop.walkFrom="home";SCENES.friend.walkFrom="home";

// ---- 24-scenes-svg.js
/* Inline SVG scenes: viewBox 0 0 240 146 over the picture band. Each frame applies the data-anim moves at time t,
   then the SVG is rasterised through an Image (no network: data: URL). Periods divide 2 s, so loops are seamless. */
const ANIM={
  bob:(t,i)=>({tr:"translate(0 "+(Math.sin(Math.PI*t+i)*3).toFixed(2)+")"}),
  drift:(t,i)=>({tr:"translate("+(Math.sin(Math.PI*t+i)*6).toFixed(2)+" 0)"}),
  twinkle:(t,i)=>({op:(.55+.45*Math.sin(2*Math.PI*t+i*1.7)).toFixed(3)}),
  pulse:(t,i)=>({css:"scale("+(1+.08*Math.sin(2*Math.PI*t+i)).toFixed(3)+")"}),
  spin:(t,i)=>({css:"rotate("+((t*180+i*30)%360).toFixed(1)+"deg)"}),
};
function svgFrameText(svg,t,px){
  // Without xmlns every element parses into no namespace and draws nothing: add it before parsing.
  if(!/<svg[^>]*\sxmlns\s*=/.test(svg))svg=svg.replace(/<svg\b/,'<svg xmlns="http://www.w3.org/2000/svg"');
  if(/xlink:/.test(svg)&&!/xmlns:xlink/.test(svg))svg=svg.replace(/<svg\b/,'<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
  const doc=new DOMParser().parseFromString(svg,"image/svg+xml"),root=doc.documentElement;
  if(doc.getElementsByTagName("parsererror").length)throw new Error("the svg scene is not valid XML");
  if(!root||root.nodeName.toLowerCase()!=="svg")throw new Error("the svg scene does not parse");
  if(!root.getAttribute("viewBox"))root.setAttribute("viewBox","0 0 240 146");
  root.setAttribute("width",String(px));root.setAttribute("height",String(Math.round(px*146/240)));
  root.setAttribute("preserveAspectRatio","xMidYMid slice");
  const els=Array.prototype.slice.call(root.querySelectorAll("[data-anim]"));
  els.forEach((el,i)=>{
    const kinds=String(el.getAttribute("data-anim")).split(/[\s,|]+/).filter(k=>ANIM[k]);if(!kinds.length)return;
    const wrap=doc.createElementNS("http://www.w3.org/2000/svg","g");el.parentNode.insertBefore(wrap,el);wrap.appendChild(el);
    let tr="",css="";
    for(const k of kinds){const a=ANIM[k](t,i);if(a.tr)tr+=a.tr+" ";if(a.css)css+=a.css+" ";if(a.op)wrap.setAttribute("opacity",a.op)}
    if(tr)wrap.setAttribute("transform",tr.trim());
    if(css){const inner=doc.createElementNS("http://www.w3.org/2000/svg","g");wrap.insertBefore(inner,el);inner.appendChild(el);
      inner.setAttribute("style","transform-box:fill-box;transform-origin:center;transform:"+css.trim())}
  });
  return new XMLSerializer().serializeToString(root);
}
// REF: CONTRACTS §2m — <g data-char="companion" data-at="x y s [flip]"/> stands the story's own companion in the picture ("friend" is the old name).
function svgChars(svg){const out=[],re=/<g\b[^>]*data-char="companion"[^>]*>/g;let m;
  while((m=re.exec(svg))){const a=/data-at="([^"]*)"/.exec(m[0]),v=a?a[1].trim().split(/[\s,]+/):[];
    const w=/data-wear="([^"]*)"/.exec(m[0]),wear={};(w?w[1]:"").split(/[\s,]+/).forEach(k=>{if(k)wear[k]=1});
    out.push({x:+v[0]||120,y:+v[1]||130,s:+v[2]||.4,flip:v[3]==="flip",o:{bare:/data-bare/.test(m[0]),happy:/data-happy/.test(m[0]),wear,who:(/data-who="(\w+)"/.exec(m[0])||[])[1]}})}
  return out}
function svgImage(svg,t,px){
  const chars=svgChars(svg);
  return new Promise((res,rej)=>{const img=new Image();img.onerror=()=>rej(new Error("the svg scene could not be drawn"));
    img.onload=()=>{if(!chars.length)return res(img);
      const k=px/240,c=document.createElement("canvas");c.width=px;c.height=Math.round(px*146/240);const g=c.getContext("2d");
      g.drawImage(img,0,0,c.width,c.height);g.scale(k,k);
      for(const ch of chars){g.save();g.translate(ch.x,ch.y);g.scale(ch.flip?-ch.s:ch.s,ch.s);g.translate(-122,-141);drawFriend(g,t,ch.o);g.restore()}
      res(c)};
    img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svgFrameText(svg,t,px))});
}

// ---- 25-look.js
/* The look: rooms with walls, floors in perspective and a light source; outdoors with layered hills, shaded
   snow and a low sun; a soft vignette over everything. Each library scene names its room (LOOK), so scenes
   that share drawing code still look like different places. Smooth gradients and sparse lines only: fine
   grain would double the JPEG frames. Everything in the 240-px space; the picture band is y < 146. */
let LOOK="";
const ROOM={
  //        wall top, wall low, material, floor near, floor far, floor kind, light [x,y,colour,radius]
  window:  ["#2c2846","#463b62","plaster","#3a2a22","#57402f","wood",  [120,64,"rgba(170,190,255,.30)",90]],
  library: ["#2d1c14","#4e3324","panels", "#2e1f16","#4d3426","wood",  [190,52,"rgba(255,196,120,.42)",95]],
  hearth:  ["#2f2c3a","#4a4458","stone",  "#2c2a33","#4a4554","flag",  [120,120,"rgba(255,150,70,.50)",115]],
  hall:    ["#2f2c3a","#4a4458","stone",  "#2c2a33","#4a4554","flag",  [120,120,"rgba(255,150,70,.50)",115]],
  choir:   ["#2f2c3a","#4a4458","stone",  "#2c2a33","#4a4554","flag",  [120,40,"rgba(255,230,170,.35)",120]],
  tree:    ["#2f2c3a","#4a4458","stone",  "#2c2a33","#4a4554","flag",  [120,70,"rgba(255,210,140,.40)",110]],
  boots:   ["#3a2618","#5c3d26","panels", "#2c2a33","#4a4554","flag",  [60,50,"rgba(255,190,110,.38)",90]],
  cauldron:["#1d2a24","#2e4238","stone",  "#1b231f","#2e3a33","flag",  [120,100,"rgba(120,255,160,.30)",110]],
  rose:    ["#1f3a36","#2f5650","glass",  "#5a3226","#7a4a36","tile",  [120,40,"rgba(220,255,230,.35)",120]],
  stairs:  ["#262b40","#3a4058","stone",  "#22263a","#3a4058","flag",  [40,60,"rgba(255,170,90,.35)",80]],
  ginger:  ["#5a2e22","#7a4232","brick",  "#3b3640","#e8e2d6","check", [120,60,"rgba(255,200,130,.40)",110]],
  kitchen: ["#5a2e22","#7a4232","brick",  "#3b3640","#e8e2d6","check", [120,60,"rgba(255,200,130,.40)",110]],
  knight:  ["#3c1420","#5e2232","damask", "#2e1f16","#4d3426","wood",  [60,40,"rgba(255,210,150,.35)",100]],
  parcel:  ["#33241a","#4f3826","panels", "#2e1f16","#4d3426","wood",  [180,50,"rgba(255,200,130,.38)",95]],
  clock:   ["#17302d","#25463f","panels", "#2e1f16","#4d3426","wood",  [120,82,"rgba(255,226,150,.30)",100]],
};
const FLOOR_Y=112;
function wallMaterial(g,kind,c){
  g.save();g.globalAlpha=.22;g.strokeStyle=c;g.lineWidth=.8;
  if(kind==="stone"||kind==="brick"){const h=kind==="brick"?7:12,w=kind==="brick"?16:28;
    for(let r=0,y=0;y<FLOOR_Y;r++,y+=h){g.beginPath();g.moveTo(0,y);g.lineTo(240,y);g.stroke();
      for(let x=(r%2)*w/2;x<240;x+=w){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+h);g.stroke()}}}
  else if(kind==="panels"){for(let x=8;x<240;x+=26){g.strokeRect(x,14,20,FLOOR_Y-28)}g.globalAlpha=.3;g.beginPath();g.moveTo(0,FLOOR_Y-10);g.lineTo(240,FLOOR_Y-10);g.stroke()}
  else if(kind==="damask"){for(let y=10;y<FLOOR_Y;y+=18)for(let x=(y/18%2)*12;x<240;x+=24){g.beginPath();g.moveTo(x,y-5);g.lineTo(x+5,y);g.lineTo(x,y+5);g.lineTo(x-5,y);g.closePath();g.stroke()}}
  else if(kind==="tile"){g.globalAlpha=.18;for(let x=0;x<240;x+=16){g.beginPath();g.moveTo(x,0);g.lineTo(x,FLOOR_Y);g.stroke()}for(let y=0;y<FLOOR_Y;y+=16){g.beginPath();g.moveTo(0,y);g.lineTo(240,y);g.stroke()}}
  else if(kind==="glass"){g.globalAlpha=.35;for(let x=0;x<240;x+=30){g.beginPath();g.moveTo(x,0);g.lineTo(x,FLOOR_Y);g.stroke()}for(let y=0;y<FLOOR_Y;y+=36){g.beginPath();g.moveTo(0,y);g.lineTo(240,y);g.stroke()}}
  g.restore();
}
function floorIn(g,kind,near,far){
  const gr=g.createLinearGradient(0,FLOOR_Y,0,150);gr.addColorStop(0,far);gr.addColorStop(1,near);g.fillStyle=gr;g.fillRect(0,FLOOR_Y,240,140);
  g.save();g.globalAlpha=kind==="check"?.5:.2;g.strokeStyle=kind==="check"?"#3a3440":"#000";g.lineWidth=.8;
  for(let k=-6;k<=6;k++){g.beginPath();g.moveTo(120+k*14,FLOOR_Y);g.lineTo(120+k*60,150);g.stroke()}   // lines to a vanishing point
  for(const y of[118,126,137])if(kind!=="wood"){g.beginPath();g.moveTo(0,y);g.lineTo(240,y);g.stroke()}
  g.restore();
  g.fillStyle="rgba(0,0,0,.35)";g.fillRect(0,FLOOR_Y-1,240,2);                                  // the skirting shadow
}
// A room for the current scene (or a plain dusk room for scenes without one).
function indoor(g){
  const r=ROOM[LOOK]||ROOM.window;
  const gr=g.createLinearGradient(0,0,0,FLOOR_Y);gr.addColorStop(0,r[0]);gr.addColorStop(1,r[1]);g.fillStyle=gr;g.fillRect(0,0,240,FLOOR_Y);
  wallMaterial(g,r[2],"#000");floorIn(g,r[5],r[3],r[4]);
  const L=r[6];g.save();g.globalCompositeOperation="lighter";glow(g,L[0],L[1],L[3],L[2]);g.restore();
}
// Sconces: two flickering torches on the wall, for stone rooms.
function sconces(g,t){for(const x of[22,218]){g.fillStyle="#2a1f18";g.fillRect(x-2,58,4,12);const f=1+.15*Math.sin(t*13+x);
  g.save();g.globalCompositeOperation="lighter";glow(g,x,52,26,"rgba(255,170,80,.45)");g.restore();
  g.fillStyle="#ffb347";g.beginPath();g.ellipse(x,53,3*f,6*f,0,0,7);g.fill();g.fillStyle="#fff1b0";g.beginPath();g.ellipse(x,55,1.4,3,0,0,7);g.fill()}}
// Outdoors: far mountains in haze, a mid ridge, shaded snow, the low sun or moon glow.
function outdoorLook(g,t,night){
  SEASON="winter";
  const day=1-night,haze=mix("#c9d6ea","#2a3050",night);
  g.save();g.globalCompositeOperation="lighter";glow(g,200,96,90,"rgba(255,190,120,"+(.35*day).toFixed(2)+")");g.restore();   // a low winter sun
  g.fillStyle=haze;g.globalAlpha=.75;g.beginPath();g.moveTo(0,104);
  for(let x=0;x<=240;x+=20)g.lineTo(x,92+10*Math.sin(x*.045+1)+6*Math.sin(x*.11));g.lineTo(240,150);g.lineTo(0,150);g.fill();g.globalAlpha=1;
  g.fillStyle=mix("#a9bbd6","#1e2440",night);g.beginPath();g.moveTo(0,118);
  for(let x=0;x<=240;x+=16)g.lineTo(x,108+7*Math.sin(x*.06+3));g.lineTo(240,150);g.lineTo(0,150);g.fill();
  hill(g,night);
  const sn=g.createLinearGradient(0,128,0,150);sn.addColorStop(0,mix("#ffffff","#5a6688",night));sn.addColorStop(1,mix("#cfdcef","#2c3350",night));
  g.fillStyle=sn;g.beginPath();g.ellipse(120,206,180,74,0,0,7);g.fill();
  g.fillStyle="rgba(120,140,190,.25)";for(let i=0;i<6;i++){g.beginPath();g.ellipse(40+i*30,140+(i%2)*3,3,1.4,0,0,7);g.fill()}   // footprints
}
function vignette(g){const v=g.createRadialGradient(120,80,60,120,80,175);v.addColorStop(0,"rgba(0,0,0,0)");v.addColorStop(1,"rgba(0,0,10,.55)");g.fillStyle=v;g.fillRect(0,0,240,150)}

// ---- 27-scenes-creatures.js
/* Friendly magical creatures for the acts (v1.22). Each draws over its chapter's own picture and has a found state
   (an act's a<k>-found.spv, CONTRACTS §2e). Always visible and glowing, so a child knows where to look. Never
   scary: no fire, no teeth, no chasing. Registered after 23-24 so SCENES and the base scenes exist. */
const cE=v=>1-Math.pow(1-clamp(v),3);
function cSpark(g,x,y,r,a){if(a<=0)return;g.save();g.globalAlpha=Math.min(1,a);g.fillStyle="#fff6d0";g.beginPath();
  for(let k=0;k<8;k++){const q=k%2?r*.3:r,an=k*Math.PI/4;g.lineTo(x+Math.cos(an)*q,y+Math.sin(an)*q)}g.fill();g.restore()}
function cGlow(g,x,y,r,c){g.save();g.globalCompositeOperation="lighter";glow(g,x,y,r,c);g.restore()}
function cBurst(g,x,y,k,rgb,n,rad){if(k<=0||k>=1)return;g.save();g.globalCompositeOperation="lighter";
  for(let i=0;i<n;i++){const a=i/n*6.283+R(i)*.4,r=6+k*rad*(.6+.4*R(i+2));blob(g,"rgba("+rgb+","+(1-k).toFixed(2)+")",x+Math.cos(a)*r,y+Math.sin(a)*r*.75,1.8,1.8)}g.restore()}
function cEyes(g,x,y,s,open){
  if(open){for(const d of[-1,1]){blob(g,"#1a1430",x+d*3*s,y,1.3*s,1.5*s);blob(g,"#fff",x+d*3*s+.4*s,y-.6*s,.5*s,.5*s)}return}
  g.strokeStyle="#1a1430";g.lineWidth=.9*s;for(const d of[-1,1]){g.beginPath();g.arc(x+d*3*s,y-.5*s,1.4*s,.2,2.9);g.stroke()}}
function cBlush(g,x,y,s){for(const d of[-1,1])blob(g,"rgba(255,140,170,.55)",x+d*5*s,y+1.5*s,1.6*s,s)}
function cSmile(g,x,y,s){g.strokeStyle="#1a1430";g.lineWidth=.8*s;g.beginPath();g.arc(x,y,1.8*s,.3,2.8);g.stroke()}
function cNote(g,x,y,a){g.fillStyle="rgba(255,236,160,"+a.toFixed(2)+")";blob(g,g.fillStyle,x,y,2.2,1.6);g.fillRect(x+1.6,y-8,1,8);g.fillRect(x+1.6,y-8,4,1.4)}
const CRITTER={
 moonmoth(g,t,o){const op=o!=null,k=op?cE(o/.8):0,x=120,y=78-(op?30*cE((o-.3)/.9):0)+2*Math.sin(t*2),
   fl=op?Math.max(k,.5+.5*Math.sin(t*14)):.35+.3*Math.sin(t*1.6);
   cGlow(g,x,y,26+6*Math.sin(t*3)+k*24,"rgba(190,210,255,.55)");
   for(const d of[-1,1]){g.save();g.translate(x,y);g.scale(d*(.4+.6*fl),1);                                  // the wings
     g.fillStyle="#cfd9ff";g.beginPath();g.moveTo(0,-2);g.bezierCurveTo(8,-20,26,-18,24,-4);g.bezierCurveTo(22,4,10,4,0,2);g.fill();
     g.fillStyle="#aeb9f0";g.beginPath();g.moveTo(0,2);g.bezierCurveTo(10,4,18,10,14,18);g.bezierCurveTo(8,20,2,10,0,4);g.fill();
     blob(g,"rgba(255,246,210,.9)",15,-8,3.2,3.2);blob(g,"#8f9ad8",15,-8,1.4,1.4);                            // moon spots
     if(k>0){g.globalAlpha=k;g.strokeStyle="#ffe9a8";g.lineWidth=.8;g.beginPath();g.moveTo(5,-6);g.lineTo(12,-12);g.lineTo(19,-5);g.lineTo(14,8);g.stroke();
       for(const[px,py]of[[5,-6],[12,-12],[19,-5],[14,8]])blob(g,"#fff6d0",px,py,1.2,1.2);g.globalAlpha=1}      // a map of home, in stars
     g.restore()}
   blob(g,"#e9ecff",x,y+1,3,8);blob(g,"#f8f6ff",x,y-7,3.4,3.2);cEyes(g,x,y-7,.6,true);
   g.strokeStyle="#e9ecff";g.lineWidth=.8;for(const d of[-1,1]){g.beginPath();g.moveTo(x+d*1.5,y-10);g.quadraticCurveTo(x+d*5,y-17,x+d*8,y-16);g.stroke()}
   for(let i=0;i<6;i++){const q=(t*.5+i/6)%1;cSpark(g,x+Math.sin(i*2+t)*20,y+10+q*30,1.6,.8*(1-q))}            // moon dust
   if(op)cBurst(g,x,y,clamp(o/1.2),"220,230,255",18,70);
   return[120,78]},
 hatch(g,t,o){const op=o!=null,x=186,y=128,crack=op?clamp(o/.35):0,pop=op?cE((o-.3)/.4):0,up=op?cE((o-.45)/.6):0,
   w=op?0:Math.sin(t*5)*.12*(Math.sin(t*1.3)>.2?1:.2);                                                       // it wiggles now and then
   cGlow(g,x,y-6,24+5*Math.sin(t*4)+(op?26*Math.sin(Math.PI*clamp(o)):0),"rgba(255,180,90,.6)");
   const egg=()=>{g.fillStyle="#f6e7c1";g.beginPath();g.ellipse(0,-6,12,15,0,0,7);g.fill();
     for(let i=0;i<7;i++)blob(g,i%2?"#7fcbb8":"#e6b24a",-7+R(i)*14,-16+R(i+3)*20,1.6,1.2)};
   const zig=(top)=>{g.beginPath();g.moveTo(-14,top?-30:14);g.lineTo(-14,-6);for(let i=1;i<=7;i++)g.lineTo(-14+i*4,i%2?-9:-4);g.lineTo(14,top?-30:14);g.closePath();g.clip()};
   if(pop>0){const dy=y-6-14*up;g.save();g.translate(x,dy);                                                    // the baby star dragon
     blob(g,"#6fc7b2",0,4,8,7);
     for(const d of[-1,1]){g.save();g.scale(d,1);g.rotate(-.3+.25*Math.sin(t*9));tri(g,"#9be0cf",[4,0],[16,-8],[12,4]);g.restore()}
     blob(g,"#7fd3bd",0,-6,7,6);tri(g,"#ffd27a",[-4,-11],[-2,-16],[-1,-11]);tri(g,"#ffd27a",[1,-11],[2,-16],[4,-11]);
     blob(g,"#bff0e2",0,-3,4,2.4);cEyes(g,0,-7,.7,o>.9);cBlush(g,0,-6,.7);g.restore();
     cBurst(g,x,dy-4,clamp((o-1)/.45),"255,226,140",14,40);
     if(o>1.2)for(let i=0;i<6;i++){const a=i*1.047+.4;cSpark(g,x+Math.cos(a)*(18+5*(i%2)),dy-8+Math.sin(a)*(14+4*(i%2)),2.2+(i%2),clamp((o-1.2)/.2)*(.6+.4*Math.sin(t*7+i*2)))}}   // the sneeze's sparkles stay on the held last frame                                                   // ah-choo: sparkles, never fire
   g.save();g.translate(x,y);g.rotate(w);
   if(pop<=0){egg();if(crack>0){g.strokeStyle="#7a5a2a";g.lineWidth=1;g.beginPath();g.moveTo(-12,-6);for(let i=1;i<=7;i++)g.lineTo(-12+i*24/7*crack,i%2?-9:-4);g.stroke()}}
   else{g.save();zig(false);egg();g.restore();g.save();g.globalAlpha=1-pop;g.translate(10*pop,-26*pop);g.rotate(pop*.9);zig(true);egg();g.restore()}
   g.restore();return[186,122]},
 papersprite(g,t,o){const op=o!=null,x=120,y=100;
   cGlow(g,x,y-10,30+4*Math.sin(t*3),"rgba(255,230,160,.5)");g.save();g.translate(x,y);g.scale(1.6,1.6);g.translate(-x,-y);   // big enough to see
   g.fillStyle="#7a3b2a";g.fillRect(x-28,y+2,56,5);
   for(const d of[-1,1]){g.fillStyle="#fbf3dc";g.beginPath();g.moveTo(x,y+2);g.quadraticCurveTo(x+d*14,y-4,x+d*26,y);g.lineTo(x+d*26,y+3);g.lineTo(x,y+4);g.fill()}
   if(!op){const p=.5+.5*Math.sin(t*2.2),sy=y-4-10*p;                                                        // it peeks up and ducks
     g.save();g.beginPath();g.rect(x-30,0,60,y);g.clip();
     g.fillStyle="#fffaf0";g.beginPath();g.moveTo(x,sy-12);g.lineTo(x+8,sy);g.lineTo(x+5,sy+14);g.lineTo(x-5,sy+14);g.lineTo(x-8,sy);g.closePath();g.fill();
     g.strokeStyle="#d8c8a8";g.lineWidth=.6;g.beginPath();g.moveTo(x,sy-12);g.lineTo(x,sy+14);g.stroke();
     cEyes(g,x,sy-1,.6,true);cBlush(g,x,sy,.55);g.restore();g.restore();return[120,96]}
   g.restore();const k=clamp(o/1.4),path=q=>{const a=q*6.283*1.2,e=cE(o/.4);return[x+Math.sin(a)*60*e,y-14-Math.sin(a*.5)*26-16*e]};
   for(let i=1;i<10;i++){const q=k-i*.035;if(q<=0)continue;const[px,py]=path(q);cSpark(g,px,py,1.5,.7-i*.07)}   // a trail of gold
   const[bx,by]=path(k),fl=Math.sin(t*16);g.save();g.translate(bx,by);g.scale(1.8,1.8);g.rotate(Math.cos(k*7.5)*.4);           // a paper bird, looping
   tri(g,"#fffaf0",[-10,0],[10,0],[0,4]);tri(g,"#efe4cc",[-2,0],[-12,-8*fl],[4,0]);tri(g,"#fffaf0",[2,0],[12,-8*fl],[-4,0]);
   tri(g,"#fffaf0",[10,0],[15,-3],[12,2]);blob(g,"#1a1430",11,-1,.7,.7);g.restore();
   return[120,96]},
 snowbunnies(g,t,o){const op=o!=null,P=[[40,134],[76,138],[200,134]];
   cGlow(g,60,128,34,"rgba(220,240,255,.45)");cGlow(g,200,128,24,"rgba(220,240,255,.4)");
   for(let i=0;i<16;i++){const q=(t*(op?.5:.2)+R(i))%1;blob(g,"rgba(255,255,255,"+(op?.85:.5)+")",R(i+4)*240,q*140,1.2,1.2)}   // snow; more after the shake
   P.forEach(([x,y],i)=>{const peek=op?cE((o-.15*i)/.5):Math.max(0,Math.sin(t*1.8+i*2.1))*.55,hop=op&&o>.8?Math.abs(Math.sin((o-.8)*7+i))*6:0,by=y-14*peek-hop;
     g.save();g.beginPath();g.rect(x-20,0,40,y-1);g.clip();                                                    // up out of the drift
     blob(g,"#ffffff",x,by,9,8);
     for(const d of[-1,1]){g.save();g.translate(x+d*3.5,by-7);g.rotate(d*.25+.1*Math.sin(t*3+i));blob(g,"#ffffff",0,-6,2.6,7);blob(g,"#ffc6d6",0,-6,1.2,4.6);g.restore()}
     cEyes(g,x,by-1,.55,true);blob(g,"#ff9fb8",x,by+1.6,1,.8);cBlush(g,x,by+.5,.5);g.restore();
     blob(g,"#eef6ff",x,y,16,5)});
   return[60,126]},
 glowfish(g,t,o){const op=o!=null,cx=120,cy=124,k=op?cE(o/1):0;
   const wt=g.createRadialGradient(cx,cy,4,cx,cy,52);wt.addColorStop(0,"#123a66");wt.addColorStop(1,"#0a2140");g.fillStyle=wt;g.beginPath();g.ellipse(cx,cy,52,15,0,0,7);g.fill();   // dark water under clear ice
   g.save();g.globalCompositeOperation="lighter";glow(g,cx,cy,34+k*20,"rgba(120,220,255,.35)");
   for(let i=0;i<5;i++){const a=t*.9+i*1.2566,sa=-1.5708+i*1.2566,hx=cx+Math.cos(a)*30,hy=cy+Math.sin(a)*7,   // circling, then their places in a star
     sx=cx+Math.cos(sa)*20,sy=cy-6+Math.sin(sa)*12,x=hx+(sx-hx)*k,y=hy+(sy-hy)*k,ang=k>.5?sa:Math.atan2(Math.cos(a)*7,-Math.sin(a)*30);
     g.save();g.translate(x,y);g.rotate(ang);glow(g,0,0,9,"rgba(150,240,255,.6)");blob(g,"rgba(170,240,255,.95)",0,0,5,2.4);
     tri(g,"rgba(140,220,255,.95)",[-4,0],[-9,-3],[-9,3]);g.restore()}
   if(k>0){g.strokeStyle="rgba(255,236,160,"+(k*.8).toFixed(2)+")";g.lineWidth=1;g.beginPath();
     for(let j=0;j<=5;j++){const sa=-1.5708+(j*2%5)*1.2566;g.lineTo(cx+Math.cos(sa)*20,cy-6+Math.sin(sa)*12)}g.stroke()}
   g.restore();
   g.strokeStyle="rgba(230,245,255,.5)";g.lineWidth=.7;g.beginPath();g.moveTo(cx-34,cy-3);g.lineTo(cx-14,cy+3);g.lineTo(cx-4,cy-2);g.moveTo(cx+18,cy+6);g.lineTo(cx+30,cy);g.stroke();
   return[120,120]},
 puffling(g,t,o){const op=o!=null,awake=op&&o>.35,up=op?cE((o-.25)/.8):0,x=120,y=88-26*up+(op?2*Math.sin(t*3):1.5*Math.sin(t*1.2)),
   s=op?1+.08*Math.sin(t*6)*up:1+.04*Math.sin(t*1.2);                                                          // it breathes while it sleeps
   cGlow(g,x,y,26+4*Math.sin(t*2),"rgba(230,220,255,.5)");
   g.save();g.translate(x,y);g.scale(s,s);
   for(const[dx,dy,r]of[[-10,2,8],[10,2,8],[-4,-5,9],[5,-6,8],[0,3,10]])blob(g,"#f4f0ff",dx,dy,r,r*.85);
   blob(g,"rgba(200,190,240,.6)",0,8,14,3);cEyes(g,0,0,.8,awake);cBlush(g,0,1,.8);if(awake)cSmile(g,0,3,.8);g.restore();
   if(!op)for(let i=0;i<3;i++){const q=(t*.4+i/3)%1;g.fillStyle="rgba(230,225,255,"+(1-q).toFixed(2)+")";g.font="bold "+(6+q*4).toFixed(1)+"px sans-serif";g.fillText("z",x+10+q*10,y-10-q*18)}   // fast asleep
   else for(let i=0;i<16;i++){const q=(t*.8+R(i))%1;cSpark(g,x-12+R(i+5)*24,y+8+q*36,1.4,.9*(1-q)*up)}        // glitter rain
   return[120,88]},
 bellfairies(g,t,o){const op=o!=null,cx=120,cy=74,k=op?cE(o/.6):0;
   cGlow(g,cx,cy,30+10*k,"rgba(255,230,170,.45)");
   for(let i=0;i<6;i++){const ph=i*1.047,w=op?t*4:t*1.4,r=op?14+12*k:10+5*Math.sin(t*1.1+i),
     x=cx+Math.cos(w+ph)*r*1.4,y=cy+Math.sin(w+ph)*r*.7+(op?0:3*Math.sin(t*3+i)),fl=Math.abs(Math.sin(t*20+i));
     cGlow(g,x,y,7,"rgba(255,240,200,.8)");
     g.fillStyle="rgba(220,240,255,.8)";for(const d of[-1,1]){g.beginPath();g.ellipse(x+d*2.2,y-1.5,2.4,1.1*fl+.3,d*.5,0,7);g.fill()}   // wings
     blob(g,["#ffd6e8","#d6f0ff","#fff2b8"][i%3],x,y,1.6,2.2)}
   if(op)for(let i=0;i<6;i++){const q=clamp(o*.8-i*.12);if(q<=0||q>=1)continue;const a=i*1.047+o;cNote(g,cx+Math.cos(a)*(20+q*40),cy+Math.sin(a)*(10+q*25),1-q)}   // their tune
   return[120,74]},
 starwhale(g,t,o){const op=o!=null,k=op?cE(o/.7):0,x0=120+8*Math.sin(t*.6),y0=64+3*Math.sin(t*.9);
   const pts=[[-34,0],[-24,-10],[-6,-14],[14,-12],[30,-4],[36,4],[24,10],[0,12],[-20,10],[-34,0],[-44,-8],[-46,4],[-34,0]];   // her outline, then her tail
   g.save();g.globalCompositeOperation="lighter";glow(g,x0,y0,46+20*k,"rgba(150,180,255,"+(.25+.3*k).toFixed(2)+")");
   if(k>0){g.strokeStyle="rgba(255,236,170,"+(.9*k).toFixed(2)+")";g.lineWidth=1.1;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x0+x,y0+y):g.moveTo(x0+x,y0+y));g.stroke();
     blob(g,"rgba(200,220,255,"+(.25*k).toFixed(2)+")",x0,y0,32,10)}
   if(!op)blob(g,"rgba(190,210,255,.16)",x0,y0,34,11);pts.forEach(([x,y],i)=>{if(i!==9&&i!==12)cSpark(g,x0+x,y0+y,3+k*1.2,Math.min(1,.5+.5*Math.sin(t*3+i)+k))});
   blob(g,"#fff6d0",x0+24,y0-2,1.4,1.4);                                                                      // her eye
   const s=op?clamp((o-.5)/1):0;if(s>0)for(let i=0;i<14;i++){const q=(s*1.4+R(i)*.4)%1,a=-1.5708+(R(i+3)-.5)*1.4;
     cSpark(g,x0+6+Math.cos(a)*q*40,y0-14+Math.sin(a)*q*40+q*q*30,1.6,1-q)}                                    // a fountain of stars
   g.restore();return[120,64]},
};
const CRITTER_ON={moonmoth:"window",hatch:"hearth",papersprite:"library",snowbunnies:"snowman",glowfish:"lake",puffling:"stairs",bellfairies:"bells",starwhale:"twinkle"};
for(const[n,base]of Object.entries(CRITTER_ON)){const draw=(g,t,nt,o)=>{SCENES[base].chapter(g,t,nt);return CRITTER[n](g,t,o)};
  SCENES[n]={chapter:(g,t,nt)=>draw(g,t,nt),place:(g,t)=>{draw(g,t,0)},found:(g,t,nt)=>draw(g,t,nt,t)}}

// ---- 28-scenes-more.js
/* More friends for the acts (v1.23): twelve small scenes, each over its day's own picture held still (so a clip
   stores only the friend's tiles, CONTRACTS SPV2), each with a found state (o: seconds since the move was done).
   THE RULES of story.mjs hold: round, bright, smiling; nobody chased, cold, lost or hungry; no fire, no teeth.
   Loops run on mW(t), so every idle motion closes in the 2 s clip. Registered after 27 (its helpers), before 29. */
const mW=t=>t*Math.PI;
const mEye=(g,x,y,r,shut)=>{if(shut){g.strokeStyle="#1a1430";g.lineWidth=r*.5;g.beginPath();g.arc(x,y-r*.2,r*.8,.3,2.84);g.stroke();return}
  blob(g,"#fff",x,y,r,r);blob(g,"#1a1430",x+r*.15,y+r*.1,r*.6,r*.65);blob(g,"#fff",x+r*.4,y-r*.3,r*.25,r*.25)};
const mTwinkle=(g,t,P,a)=>P.forEach(([x,y,r],i)=>cSpark(g,x,y,r||2.4,a*(.55+.45*Math.sin(t*7+i*2))));
const MORE={
 // Dec 4: an owlet who naps in a teacup on the tower wall. Hold: she hops out and bows.
 owlet(g,t,o){const op=o!=null,p=op?cE((o-.2)/.6):0,bow=op?Math.sin(Math.PI*clamp((o-.95)/.45)):0,peek=!op&&(t%2)>1.35,
   ox=107+19*p,oy=115-13*Math.sin(Math.PI*p)+6*p+(op?0:.8*Math.sin(mW(t)));
   g.fillStyle="#2c3048";g.fillRect(90,130,46,4);g.fillStyle="#f4f7fb";g.fillRect(90,128.5,46,2);                 // a snowy ledge
   cGlow(g,112,116,26,"rgba(255,226,170,.38)");
   const bird=()=>{g.save();g.translate(ox,oy+9);g.rotate(.4*bow);g.translate(0,-9);
     blob(g,"#cdb48e",0,0,9.5,9.5);blob(g,"#f3e6cc",0,3,6,5.5);for(const d of[-1,1]){tri(g,"#cdb48e",[d*3,-7],[d*7.5,-12.5],[d*8,-5]);blob(g,"#b89a70",d*9,2,2.6,4.6)}
     blob(g,"#f6ecd8",-3.6,-2,3.9,3.9);blob(g,"#f6ecd8",3.6,-2,3.9,3.9);
     mEye(g,-3.6,-2,2.5,!op);mEye(g,3.6,-2,2.5,!op&&!peek);
     tri(g,"#f29b3a",[-1.5,.6],[1.5,.6],[0,3.2]);cBlush(g,0,1,.9);g.restore()};
   const cup=()=>{g.fillStyle="#f6f3ea";g.beginPath();g.moveTo(96,116);g.lineTo(118,116);g.quadraticCurveTo(117,129,112,129);g.lineTo(102,129);g.quadraticCurveTo(97,129,96,116);g.fill();
     g.strokeStyle="#f6f3ea";g.lineWidth=2;g.beginPath();g.arc(95,121,4,1.2,5);g.stroke();g.fillStyle="#7fa8e0";g.fillRect(97.2,119.5,19.6,2.2);blob(g,"#e3ddcf",107,116,11,1.6)};
   if(p<.45){bird();cup()}else{cup();bird()}
   if(!op)for(let i=0;i<2;i++){const q=(t*.5+i/2)%1;g.fillStyle="rgba(255,246,220,"+(1-q).toFixed(2)+")";g.font="bold "+(6+q*4).toFixed(1)+"px sans-serif";g.fillText("z",118+q*8,104-q*16)}
   else{cBurst(g,ox,oy,clamp((o-.5)/.6),"255,236,170",12,32);if(o>1)mTwinkle(g,t,[[ox-13,oy-14],[ox+13,oy-10],[ox+2,oy-22]],clamp((o-1)/.3))}
   return[112,116]},
 // Dec 6: a pixie shining the boots for Saint Nicholas. Rub: the boots gleam and she twirls.
 pixie(g,t,o){const op=o!=null,k=op?cE(o/.7):0,tw=op?clamp(o/.9):1,x=165,y=122-(op?7*Math.sin(Math.PI*tw):0),sc=op&&tw<1?Math.cos(tw*6.283*1.5):1,
   rub=op?0:Math.sin(mW(t)*4),hx=op?x+9:155.6+1.7*rub,hy=op?y-16-2*Math.sin(t*12):123.4+Math.cos(mW(t)*4);
   cGlow(g,x,y-6,20,"rgba(190,255,220,.35)");
   if(k>0){g.save();g.globalAlpha=k;g.strokeStyle="rgba(255,255,255,.75)";g.lineWidth=2.2;g.lineCap="round";
     for(const bx of[92,134]){g.beginPath();g.moveTo(bx-5,98);g.lineTo(bx-5,120);g.stroke();g.beginPath();g.moveTo(bx+10,128);g.lineTo(bx+18,129);g.stroke()}g.restore();
     mTwinkle(g,t,[[127,100,3.4],[100,112,2.8],[148,127,3],[86,96,2.4]],k)}
   g.save();g.translate(165,128);g.scale(1.5,1.5);g.translate(-165,-128);                                                // big enough to see
   g.save();g.translate(x,y);g.scale(sc,1);
   const fl=.5+.5*Math.abs(Math.sin(t*18));g.fillStyle="rgba(225,245,255,.8)";for(const d of[-1,1]){g.beginPath();g.ellipse(d*6,-6,5.5,2.2*fl+.6,d*.5,0,7);g.fill()}
   g.fillStyle="#58c79a";g.beginPath();g.moveTo(-6,5);g.quadraticCurveTo(0,-9,6,5);g.closePath();g.fill();blob(g,"#3a8f6c",-2.5,6,2,1.4);blob(g,"#3a8f6c",2.5,6,2,1.4);
   blob(g,"#ffe2c6",0,-9,5.6,5.4);tri(g,"#e2574c",[-5.6,-11.5],[5.6,-11.5],[1.5,-23]);blob(g,"#fff6d0",1.6,-23,1.6,1.6);
   cEyes(g,0,-9,.62,true);cBlush(g,0,-8.6,.6);cSmile(g,0,-7.4,.55);g.restore();
   g.strokeStyle="#ffe2c6";g.lineWidth=1.8;g.lineCap="round";g.beginPath();g.moveTo(x-4*sc,y-2);g.lineTo(hx,hy);g.stroke();blob(g,"#fff",hx,hy,3.2,2.4);   // her arm and the cloth
   if(!op)for(let i=0;i<3;i++){const q=(t*.5+i/3)%1;blob(g,"rgba(255,255,255,"+(.7*(1-q)).toFixed(2)+")",153+i*2,121-q*8,1.1,1.1)}
   g.restore();return[134,112]},
 // Dec 8: a gold frog on a stool by the cauldron. Three taps: three hops, then a ride in a bubble.
 honeyfrog(g,t,o){const op=o!=null,x=197,hops=op&&o<.6?Math.abs(Math.sin(o/.6*Math.PI*3))*7:0,b=op?cE((o-.6)/.3):0,up=op?cE((o-.75)/.7):0,
   idle=op?0:Math.max(0,Math.sin(mW(t)))*3,y=107-hops-idle-22*up+(up>=1?1.5*Math.sin(t*3):0);
   g.fillStyle="#4a2f1c";g.fillRect(183,118,4,26);g.fillRect(208,118,4,26);g.fillStyle="#7a5232";g.fillRect(178,113,39,6);g.fillStyle="#9a6c44";g.fillRect(178,113,39,1.6);   // a stool
   cGlow(g,x,104,22,"rgba(255,220,120,.4)");
   if(!op)for(let i=0;i<3;i++){const q=(t*.5+i/3)%1,bx=176+i*16+3*Math.sin(q*6+i),by=96-q*40;g.strokeStyle="rgba(255,236,170,"+(.8*(1-q)).toFixed(2)+")";g.lineWidth=1;
     g.beginPath();g.arc(bx,by,3+i,0,7);g.stroke()}
   g.save();g.translate(x,y);const sq=1+.05*Math.sin(mW(t)*2);g.scale(1/sq,sq);
   for(const d of[-1,1]){blob(g,"#d99a2b",d*9,3,4.6,3);blob(g,"#f2c14e",d*5.5,-6.5,3.8,3.8);mEye(g,d*5.5,-7,2.3,false)}
   blob(g,"#f2c14e",0,0,10.5,7.5);blob(g,"#fff3c4",0,2.6,6.5,4);blob(g,"#d99a2b",-5,-2.5,1.5,1.1);blob(g,"#d99a2b",6,-1,1.2,.9);
   cBlush(g,0,-1.6,1.1);cSmile(g,0,-1.6,1.1);g.restore();
   if(b>0){g.save();g.globalAlpha=b;blob(g,"rgba(255,225,130,.2)",x,y-1,17*b,17*b);g.strokeStyle="rgba(255,244,200,.95)";g.lineWidth=1.3;g.beginPath();g.arc(x,y-1,17*b,0,7);g.stroke();
     blob(g,"rgba(255,255,255,.75)",x-8,y-10,3.6,2.2);g.restore();mTwinkle(g,t,[[x-22,y+6],[x+21,y-4],[x+4,y+24]],up)}
   return[197,104]},
 // Dec 9: a snail on the glasshouse sill, a little garden on its shell. Tiptoe closer: it peeks out and the bud blooms.
 gardensnail(g,t,o){const op=o!=null,k=op?cE((o-.15)/.6):0,bl=op?cE((o-.6)/.6):0,x=54+(op?0:2.5*Math.sin(mW(t))),y=121,wob=op?0:.04*Math.sin(mW(t)*2);
   cGlow(g,56,110,26,"rgba(210,255,200,.36)");
   blob(g,"#ead2a8",x+3+5*k,y-1,13+4*k,3.4);                                                                     // its foot
   if(k>0){const hx=x+15+8*k,hy=y-5-3*k;blob(g,"#ead2a8",hx,hy,5,5);g.strokeStyle="#ead2a8";g.lineWidth=1.5;
     for(const d of[-1,1]){const ex=hx+d*3+1,ey=hy-9*k-1;g.beginPath();g.moveTo(hx+d*2,hy-3);g.lineTo(ex,ey);g.stroke();blob(g,"#fff",ex,ey,2,2);blob(g,"#1a1430",ex+.3,ey,1.1,1.1)}
     cBlush(g,hx+1,hy+.5,.6);cSmile(g,hx+1,hy+.6,.7)}
   g.save();g.translate(x,y-12);g.rotate(wob);
   blob(g,"#b9794a",0,0,12,11.5);blob(g,"#d39a66",-1,-1,8.5,8);blob(g,"#b9794a",-1,-1,5,4.8);blob(g,"#d39a66",-1.5,-1,2.2,2.2);                  // the shell, in rings
   for(const[mx,my,r]of[[-6,-9,4.5],[1,-11.5,5],[7,-8,4]])blob(g,"#5aa55e",mx,my,r,r*.7);blob(g,"#7cc47a",0,-12.5,3,1.6);                       // moss
   g.strokeStyle="#3f8a4a";g.lineWidth=1.3;g.beginPath();g.moveTo(1,-13);g.lineTo(1,-19);g.stroke();
   if(bl<=0)blob(g,"#f08aa6",1,-21,2.2,3);else{for(let i=0;i<5;i++){const a=i*1.2566-1.5708;blob(g,"#f59ab4",1+Math.cos(a)*4.4*bl,-21+Math.sin(a)*4.4*bl,3.2*bl+.8,3.2*bl+.8)}blob(g,"#ffe58a",1,-21,2.2,2.2)}
   g.restore();
   if(op){cBurst(g,x+1,y-33,clamp((o-.7)/.6),"255,214,230",10,26);if(o>1.1)mTwinkle(g,t,[[x-11,y-40],[x+14,y-36],[x+2,y-46]],clamp((o-1.1)/.3))}
   return[56,110]},
 // Dec 11: two wooden spoons in a mixing bowl. Shake: they dance a jig round it.
 spoons(g,t,o){const op=o!=null,k=op?clamp(o/1.5):0;
   cGlow(g,56,104,30,"rgba(255,214,150,.36)");
   for(let i=0;i<2;i++){const d=i?1:-1,ph=k*6.283,bx=56+d*9*Math.cos(ph),hop=op?Math.abs(Math.sin(o*8.4+i*1.57))*7*Math.sin(Math.PI*Math.min(1,k*1.05)):0,
     a=op?d*.22+.45*Math.sin(o*8.4+i*3.14)*Math.sin(Math.PI*k):d*.22+.07*Math.sin(mW(t)*2+i*3.14);
     g.save();g.translate(bx,122-hop);g.rotate(a);g.fillStyle="#b98a55";g.fillRect(-1.8,-30,3.6,30);blob(g,"#cfa06a",0,-37,7,9);blob(g,"#ddb580",-1.5,-39,4,5);
     cEyes(g,0,-38,.62,true);cBlush(g,0,-37.4,.62);cSmile(g,0,-36,.6);g.restore()}
   g.fillStyle="#e9dcc3";g.beginPath();g.moveTo(34,119);g.quadraticCurveTo(38,145,56,145);g.quadraticCurveTo(74,145,78,119);g.closePath();g.fill();                 // the bowl, in front
   g.fillStyle="#7fa8e0";g.fillRect(36.5,126,39,2.4);blob(g,"#f6efdc",56,119,22,3.2);
   if(op)for(let i=0;i<4;i++){const q=clamp(o*.9-i*.18);if(q>0&&q<1)cNote(g,36+i*13,96-q*26,1-q)}
   if(op&&o>1.1)mTwinkle(g,t,[[30,100],[82,98],[56,72]],clamp((o-1.1)/.3));
   return[56,106]},
 // Dec 15: three round bugs on the windowsill, humming with the choir, biggest to smallest. Hold: one chord, and they glow.
 humbugs(g,t,o){const op=o!=null,B=[[96,117,10.5,"#e8695c"],[124,119.5,8.6,"#f0b548"],[148,121.5,7,"#63c2ab"]];
   B.forEach(([x,y0,r,c],i)=>{const k=op?cE((o-.22*i)/.35):0,y=y0-(op?2.4*Math.abs(Math.sin(o*6.3)):1.2*Math.max(0,Math.sin(mW(t)+i*2.1))),fl=.35+.65*Math.abs(Math.sin(t*22+i));
     cGlow(g,x,y,r*1.5+r*1.3*k,"rgba(255,226,140,"+(.3+.45*k).toFixed(2)+")");
     g.fillStyle="rgba(230,244,255,.85)";for(const d of[-1,1]){g.beginPath();g.ellipse(x+d*r*.75,y-r*.95,r*.75,r*.36*fl+.5,d*.6,0,7);g.fill()}
     blob(g,c,x,y,r,r*.9);blob(g,"rgba(255,255,255,.3)",x-r*.3,y-r*.45,r*.45,r*.3);blob(g,k>0?"#fff0a8":"#ffd76a",x,y+r*.84,r*.42,r*.28);
     const s=r/8.5;cEyes(g,x,y-r*.12,.72*s,true);cBlush(g,x,y+r*.1,.72*s);
     if(k>.5)blob(g,"#1a1430",x,y+r*.42,1.3*s,1.5*s);else cSmile(g,x,y+r*.2,.7*s);
     if(op){const q=clamp((o-.22*i-.2)/.9);if(q>0&&q<1)cNote(g,x+r+1,y-r-q*20,1-q)}});
   if(!op){const q=(t*.5)%1;cNote(g,110,102-q*14,.8*(1-q))}
   else if(o>1.1)mTwinkle(g,t,[[84,98],[136,100],[160,106]],clamp((o-1.1)/.3));
   return[96,116]},
 // Dec 16: a small painting of a pony. Rub its nose: it trots round its meadow and painted flowers come up.
 pony(g,t,o){const op=o!=null,tr=op?clamp(o/1.05):0,go=op&&tr<1,px=go?188+11*Math.sin(tr*6.283):188,dir=go&&Math.cos(tr*6.283)<0?-1:1,
   bow=op?Math.sin(Math.PI*clamp((o-1.05)/.4))*.0+cE((o-1.1)/.3)*.5:0,nod=op?0:.12*Math.sin(mW(t)),sw=Math.sin(op?t*14:mW(t)*2);
   g.fillStyle="rgba(0,0,0,.3)";g.fillRect(166,81,52,44);g.fillStyle="#c9a241";g.fillRect(164,79,52,44);g.fillStyle="#e2c060";g.fillRect(164,79,52,2);
   g.save();g.beginPath();g.rect(168,83,44,36);g.clip();
   const sk=g.createLinearGradient(0,83,0,108);sk.addColorStop(0,"#9fd0f0");sk.addColorStop(1,"#e4f4fb");g.fillStyle=sk;g.fillRect(168,83,44,36);
   blob(g,"#fff",178,90,6,2.6);blob(g,"#fff",203,93,5,2);blob(g,"#8fd08a",180,120,30,13);blob(g,"#74bf74",204,121,24,12);
   if(op)[[172,114],[180,116],[188,113.5],[196,116],[204,114],[209,116.5]].forEach(([fx,fy],i)=>{const q=cE((o-.12*i-.15)/.35);if(q<=0)return;
     for(let j=0;j<4;j++)blob(g,["#f59ab4","#ffe58a","#fff","#c9a0f0"][i%4],fx+Math.cos(j*1.57)*1.7*q,fy+Math.sin(j*1.57)*1.7*q,1.4*q,1.4*q);blob(g,"#f2b632",fx,fy,.9*q,.9*q)});
   g.save();g.translate(px,104-(go?Math.abs(Math.sin(tr*25))*1.6:0));g.scale(dir,1);
   g.strokeStyle="#f08ab0";g.lineWidth=2.6;g.lineCap="round";g.beginPath();g.moveTo(-8,-1);g.quadraticCurveTo(-13,2+sw,-13,7+sw);g.stroke();      // tail
   g.strokeStyle="#efe2cc";g.lineWidth=2;for(let i=0;i<4;i++){const lx=[-6,-3,4,7][i],a=go?Math.sin(tr*25+i*1.57)*.5:0;g.beginPath();g.moveTo(lx,3);g.lineTo(lx+Math.sin(a)*6,3+Math.cos(a)*7);g.stroke()}
   blob(g,"#fff8ea",0,0,9.5,5.6);g.save();g.translate(7,-2);g.rotate(nod+bow);
   g.strokeStyle="#fff8ea";g.lineWidth=5;g.beginPath();g.moveTo(0,0);g.lineTo(3,-7);g.stroke();blob(g,"#fff8ea",5.5,-9,4.6,3.2);tri(g,"#fff8ea",[2,-11],[3,-15],[5,-11]);
   blob(g,"#f08ab0",.5,-6,2,4.5);blob(g,"#f08ab0",2.5,-11.5,2,1.6);blob(g,"#1a1430",6.5,-9.8,.9,1);blob(g,"rgba(255,140,170,.6)",8,-7.8,1.3,.9);g.restore();
   g.restore();g.restore();
   cGlow(g,190,100,30,"rgba(255,236,170,"+(op?.3:.2)+")");
   if(op&&o>1.1)mTwinkle(g,t,[[166,80,3],[214,82,2.6],[212,122,2.6]],clamp((o-1.1)/.3));else if(!op)cSpark(g,214,81,2.6,.5+.5*Math.sin(mW(t)));
   return[205,96]},
 // Dec 18: an ink blob with a star stamp, on the sorting desk. Hold: it presses the stamp and a gold star stays.
 inkling(g,t,o){const op=o!=null,dn=op?Math.sin(Math.PI*clamp((o-.1)/.5)):0,done=op&&o>.38,joy=op&&o>.7?Math.abs(Math.sin((o-.7)*7.8))*6*clamp((1.5-o)/.3+.2):0,
   x=76,y=101+10*dn-joy+(op?0:2*Math.sin(mW(t))),sq=1-.22*(dn>.85?1:0);
   g.fillStyle="#5a3a22";g.fillRect(36,126,66,22);g.fillStyle="#7a5232";g.fillRect(33,122,72,5);g.fillStyle="#94683f";g.fillRect(33,122,72,1.5);            // the desk
   g.fillStyle="#27305a";g.fillRect(40,111,13,11);g.fillStyle="#3a4680";g.fillRect(39,109.5,15,2.5);blob(g,"#4b57c9",46.5,110,5,1.3);                         // the inkwell
   g.fillStyle="#f6efdc";g.beginPath();g.moveTo(60,121.5);g.lineTo(96,121.5);g.lineTo(92,113);g.lineTo(64,113);g.closePath();g.fill();                       // a letter
   g.strokeStyle="#d8c8a8";g.lineWidth=.8;g.beginPath();g.moveTo(64,113);g.lineTo(78,117.5);g.lineTo(92,113);g.stroke();
   if(done){const q=cE((o-.38)/.25);g.save();g.translate(78,117.5);g.scale(1,.5);star5(g,0,0,5.5*q,"#f2b632");g.restore();cBurst(g,78,116,clamp((o-.38)/.5),"255,226,140",12,30)}
   cGlow(g,x,y-2,20,"rgba(170,190,255,.4)");
   g.fillStyle="#8a5a33";g.fillRect(x-2.2,y+7,4.4,5);g.fillStyle="#6b4428";g.fillRect(x-4.5,y+11,9,2.2);                                                     // its stamp
   g.save();g.translate(x,y);g.scale(2-sq,sq);tri(g,"#5c69dc",[-4,-6],[0,-14],[4,-6]);blob(g,"#5c69dc",0,0,9,8.5);blob(g,"#8f9af2",-3,-3.5,3.4,2.4);
   for(const d of[-1,1])mEye(g,d*3.4,-.5,2.6,false);cBlush(g,0,1.6,.95);cSmile(g,0,2.4,.8);blob(g,"#5c69dc",-8.5,5,2.2,2.2);blob(g,"#5c69dc",8.5,5,2.2,2.2);g.restore();
   if(!op)for(let i=0;i<2;i++){const q=(t*.5+i/2)%1;blob(g,"rgba(120,135,235,"+(.8*(1-q)).toFixed(2)+")",46.5+i*2,108-q*10,1.2,1.5)}
   else if(o>1.1)mTwinkle(g,t,[[60,106],[94,104],[78,84]],clamp((o-1.1)/.3));
   return[76,108]},
 // Dec 19: a little wooden house beside the great clock. Three taps (the clock says three): its brass bird comes out and sings.
 cuckoo(g,t,o){const op=o!=null,k=op?cE(o/.45):0,sw=.16*Math.sin(mW(t)),sing=op?Math.abs(Math.sin(o*8.38)):0;
   cGlow(g,200,92,30,"rgba(255,220,150,.36)");
   for(const[dx,l]of[[-7,20],[7,26]]){g.save();g.translate(200+dx,110);g.rotate(sw*(dx<0?1:-1));g.strokeStyle="#2a1b12";g.lineWidth=.8;g.beginPath();g.moveTo(0,0);g.lineTo(0,l);g.stroke();
     blob(g,"#8a5a33",0,l+3,2.6,4);g.restore()}                                                                                                          // two pine-cone weights
   const wd=g.createLinearGradient(186,0,214,0);wd.addColorStop(0,"#6a3f22");wd.addColorStop(.5,"#8f5a34");wd.addColorStop(1,"#6a3f22");g.fillStyle=wd;g.fillRect(186,80,28,31);
   tri(g,"#4a2c18",[180,82],[200,62],[220,82]);g.fillStyle="#f4f7fb";g.beginPath();g.moveTo(200,62);g.lineTo(190,72);g.quadraticCurveTo(200,68,210,72);g.closePath();g.fill();
   blob(g,"#f6efdc",200,75.5,3.4,3.4);blob(g,"#3a2414",200,75.5,.8,.8);
   arch(g,200,84,15,19);g.fillStyle="#1e120a";g.fill();g.fillStyle="#a8703e";g.fillRect(190,105,20,2.2);                                                    // its door, its perch
   {const by=97-2*k-1.5*sing*(o>.45?1:0),sc=.55+.55*k,bl=!op&&(t%2)>1.75;g.save();g.translate(200+(op?0:2.2),by);g.scale(sc,sc);                    // the brass bird: looking out, then out on her perch
     for(const d of[-1,1]){g.save();g.scale(d,1);g.rotate(-.3-.5*sing);blob(g,"#d9a83e",8,0,5.5,2.6);g.restore()}
     blob(g,"#f2cf6a",0,0,7.5,7);blob(g,"#fff0b0",-2,-2.4,3,2.2);tri(g,"#e8862e",[-1.6,1.6],[1.6,1.6],[0,4.4+2.4*sing]);mEye(g,-2.8,-1.2,1.9,bl);mEye(g,2.8,-1.2,1.9,bl);cBlush(g,0,.6,.85);g.restore()}
   if(op){for(let i=0;i<3;i++){const q=clamp((o-.4-i*.3)/.6);if(q>0&&q<1)cNote(g,214+i*3+q*8,86-q*22-i*2,1-q)}
     if(o>1.1)mTwinkle(g,t,[[180,70],[222,96],[200,54,2]],clamp((o-1.1)/.3))}
   g.fillStyle="#7a4a2a";if(!op)g.fillRect(192.5,86,4.5+.6*Math.sin(mW(t)),17);else g.fillRect(192.5-9*k,86,4.5*(1-k)+1.5,17);                             // the door, ajar, swings aside
   return[200,94]},
 // Dec 21: a hedgehog out stargazing, berries on its back. Rub: each berry lights up gold.
 hedgehog(g,t,o){const op=o!=null,x=60,y=122-(op?3*Math.abs(Math.sin(clamp((o-.9)/.5)*6.283)):0)+(op?0:.6*Math.sin(mW(t))),snf=op?0:.7*Math.sin(mW(t)*3);
   const sn=g.createLinearGradient(0,128,0,150);sn.addColorStop(0,"#8a96bf");sn.addColorStop(1,"#4a5680");g.fillStyle=sn;g.beginPath();g.ellipse(64,153,70,24,0,0,7);g.fill();   // a snowy bank, moonlit
   cGlow(g,x,y-6,30,"rgba(255,214,150,"+(op?.5:.32)+")");
   g.fillStyle="#6e5140";g.beginPath();for(let i=0;i<=12;i++){const a=Math.PI+i/12*Math.PI,rr=i%2?19:15.5;g.lineTo(x-2+Math.cos(a)*rr,y+3+Math.sin(a)*rr*.86)}g.closePath();g.fill();
   blob(g,"#8a6a54",x-2,y-1,14,10);blob(g,"#f0d9b5",x+11,y+1,8.5,6.2);blob(g,"#f0d9b5",x+18.5,y+2.4,4,2.8);blob(g,"#1a1430",x+22+snf*.4,y+2+snf*.3,1.7,1.5);
   mEye(g,x+12.5,y-1.2,2.3,false);blob(g,"rgba(255,140,170,.55)",x+9.5,y+3.4,2,1.3);g.strokeStyle="#1a1430";g.lineWidth=.8;g.beginPath();g.arc(x+16,y+3.6,2.2,.4,2.4);g.stroke();
   blob(g,"#f0d9b5",x-8,y+7.5,3.4,1.8);blob(g,"#f0d9b5",x+6,y+7.5,3.4,1.8);
   [[-13,-5],[-7,-11],[1,-12.5],[8,-9],[-2,-5],[-10,1]].forEach(([dx,dy],i)=>{const q=op?cE((o-.1-.14*i)/.3):0,bx=x+dx,by=y+dy;
     if(q>0)cGlow(g,bx,by,7*q+1.2*Math.sin(t*6+i),"rgba(255,220,120,.8)");blob(g,q>.4?"#ffd75a":"#d2546c",bx,by,2.7,2.7);blob(g,"rgba(255,255,255,.7)",bx-.8,by-.9,.9,.7)});
   if(!op)cSpark(g,x+1,y-19,2.2,.4+.4*Math.sin(mW(t)));else if(o>1)mTwinkle(g,t,[[x-22,y-16],[x+14,y-22],[x-4,y-27]],clamp((o-1)/.3));
   return[62,116]},
 // Dec 22: three pinecone folk in the Christmas tree. Tiptoe closer: they pop up, wave, and hang a gold star.
 conekins(g,t,o){const op=o!=null,P=[[98,104],[143,84],[114,128]];
   cGlow(g,98,98,24,"rgba(255,226,150,.36)");
   P.forEach(([x,y],i)=>{const k=op?cE((o-.15*i)/.4):.42+.2*Math.sin(mW(t)+i*2.1),by=y-11*k,wv=op?Math.sin(o*11+i)*.6:0;
     g.save();g.translate(x,y+3);g.scale(1.4,1.4);g.translate(-x,-y-3);g.save();g.beginPath();g.rect(x-16,y-34,32,35);g.clip();
     for(const d of[-1,1]){g.save();g.translate(x+d*5.5,by+1);g.rotate(d*(-.9-wv*(op?1:0))*(op?k:.2));g.strokeStyle="#6b4428";g.lineWidth=1.6;g.lineCap="round";g.beginPath();g.moveTo(0,0);g.lineTo(d*6,0);g.stroke();g.restore()}
     blob(g,"#8a5a33",x,by,6.8,8.6);for(let r=0;r<3;r++)for(let c=-1;c<=1;c++){g.strokeStyle="#5f3c20";g.lineWidth=.9;g.beginPath();g.arc(x+c*4+(r%2)*2-1,by+2+r*2.6,2.1,.2,2.9);g.stroke()}
     blob(g,"#a8703e",x,by-3.4,5.4,4.4);for(const d of[-1,1])mEye(g,x+d*2.5,by-3.6,1.9,false);cBlush(g,x,by-2.2,.62);cSmile(g,x,by-2,.5);
     blob(g,"#4f9a54",x+1,by-9.5,2.6,1.3);g.restore();
     blob(g,"#1f6a3f",x,y+3,13,4.2);blob(g,"#2a8050",x-3,y+2,7,2.4);g.restore()});                                                                              // the bough it peeks over
   if(op){const q=cE((o-.55)/.5),sx=112,sy=86-12*q;cGlow(g,sx,sy,9+2*Math.sin(t*6),"rgba(255,236,150,.8)");star5(g,sx,sy,2+3.6*q,"#ffd75a");
     if(o>1.05)mTwinkle(g,t,[[86,82],[124,74],[150,66],[128,112]],clamp((o-1.05)/.3))}
   return[98,100]},
 // The elf on the snowy hill. Hold their hand: the lantern's light draws a heart in the air.
 tailtrick(g,t,o){const op=o!=null,k=op?clamp((o-.15)/1):0;
   night(g,0,190);g.save();g.translate(14,52);g.scale(.42,.42);workshop(g,0,1);g.restore();
   const sn=g.createLinearGradient(0,128,0,160);sn.addColorStop(0,"#eef3fb");sn.addColorStop(1,"#b9c6de");g.fillStyle=sn;g.beginPath();g.ellipse(120,196,170,62,0,0,7);g.fill();
   const pt=Math.floor(t*7.5)/7.5;g.save();g.translate(63.6,36.8);g.scale(.8,.8);drawFriend(g,pt,{bare:true,happy:op&&o>.2});g.restore();   // WHY 7.5 fps: the whole body is many tiles
   const H=a=>{const s=Math.sin(a),c=Math.cos(a);return[196+15.5*s*s*s,58-(12.6*c-4.8*Math.cos(2*a)-1.9*Math.cos(3*a)-Math.cos(4*a))]};
   if(!op){const a=mW(t);cSpark(g,187+8*Math.cos(a),96+7*Math.sin(a),2.2,.8);cSpark(g,187-8*Math.cos(a),96-7*Math.sin(a),1.6,.6)}
   else if(k>0){g.save();g.lineCap="round";g.lineJoin="round";
     for(const[w,c]of[[8,"rgba(255,200,80,.3)"],[3.4,"#ffc94a"],[1.2,"#fff3c0"]]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();for(let i=0;i<=40*k;i++){const p=H(Math.PI+i/40*6.283);i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])}g.stroke()}
     g.restore();const p=H(Math.PI+k*6.283);if(k<1)cSpark(g,p[0],p[1],4,1);else{blob(g,"rgba(255,226,140,"+(.16+.06*Math.sin(t*5)).toFixed(2)+")",196,57,12,11);mTwinkle(g,t,[[174,44],[219,50],[196,30,2],[212,76,2]],clamp((o-1.15)/.25))}}
   return[150,134]},
};
const MORE_ON={owlet:"owlery",pixie:"boots",honeyfrog:"cauldron",gardensnail:"rose",spoons:"ginger",humbugs:"window",pony:"knight",inkling:"parcel",cuckoo:"clock",
  hedgehog:"longnight",conekins:"tree",tailtrick:null};
// Big enough to see on a 44 mm screen: a scene drawn 1.25-1.35x about a point on its floor ([x, y, scale, shift left]).
const MORE_ZOOM={owlet:[112,131,1.3],honeyfrog:[197,144,1.35],gardensnail:[56,124,1.25],pony:[190,101,1.25],inkling:[47,146,1.3,22],cuckoo:[200,86,1.35],hedgehog:[62,130,1.3]};
for(const[n,base]of Object.entries(MORE_ON)){const z=MORE_ZOOM[n],draw=(g,t,nt,o)=>{if(base)SCENES[base].chapter(g,0,nt);   // the day's picture at t = 0: it holds still
    if(!z)return MORE[n](g,t,o);g.save();g.translate(z[0],z[1]);g.scale(z[2],z[2]);g.translate(-z[0]-(z[3]||0),-z[1]);const p=MORE[n](g,t,o);g.restore();
    return[Math.round(z[0]+(p[0]-(z[3]||0)-z[0])*z[2]),Math.round(z[1]+(p[1]-z[1])*z[2])]};
  SCENES[n]={chapter:(g,t,nt)=>draw(g,t,nt),place:(g,t)=>{draw(g,t,0)},found:(g,t,nt)=>draw(g,t,nt,t)}}

// ---- 29-scenes-final.js
/* The last word on scenes: every scene, however it was registered (home, workshop, places, sky surprises), draws in its
   own room (LOOK) and under the same vignette. Before this, a scene that did not set LOOK drew in whatever room the
   previous clip left behind, so the kitchen could come out in library wood. */
for(const n of Object.keys(SCENES)){const sc=SCENES[n];
  for(const k of["place","chapter"])if(typeof sc[k]==="function"&&!sc[k].looked)sc[k]=looked(n,sc[k]);
}

// ---- 30-render.js
/* Frames: the same logic as index.html renderClip (black, the 240-circle clip, the sky by hour, the scene), drawn at
   466 px straight into a 466 x 284 canvas (the top band; the words are drawn by the charm), encoded as baseline JPEG. */
const PX=466,BAND=284,KS=PX/240;
// The light of a chapter's day: morning, afternoon, golden hour or dusk, varied by chapter so days look different.
const hourFor=c=>[11,13.5,15.3,16.6,17.3][((c&&c.index)||0)%5];
const seasonOf=m=>m===11||m<2?"winter":m<5?"spring":m<8?"summer":"autumn";
function canvas(w,h){const c=document.createElement("canvas");c.width=w;c.height=h;return c}
let SCRATCH=null;
// The scene's own glow point at t=0, so a story's find moves the point but keeps the scene's motion.
function scenePoint(name,night){if(!SCRATCH)SCRATCH=canvas(4,4).getContext("2d");SCRATCH.save();const p=SCENES[name].chapter(SCRATCH,0,night);SCRATCH.restore();return p}

// Scenes that show the star themselves (in the dragon's crown) draw no progress star over it.
const OWN_STAR={};
// Matched transitions: where the from-scene's subject sits (origin x, y and scale) and where the place draws it.
// zoomTo maps "at" to the screen's (120, 78) at scale s, which puts the one exactly on the other.
const MATCH={};
// Places whose loop keeps walking: a phased walk into one lands on its frame (phase + length), not on frame 0.
const WALKERS={home:1,friend:1};
function matchPair(from,to,a,b){const s=b[2]/a[2];MATCH[from+">"+to]={s,at:[a[0]+(120-b[0])/s,a[1]+(78-b[1])/s]}}
function huntOverlay(g,t,c,hx,hy,f){
  if(c.epilogue||OWN_STAR[c.scene&&c.scene.name]){if(f==null||t<f){glow(g,hx,hy,10+4*Math.sin(t*5),"rgba(255,243,176,.55)");return}
    const k=clamp((t-f)/1.4);for(let i=0;i<14;i++){const a=i/14*6.283,r=10+k*60;blob(g,"rgba(255,243,176,"+(1-k).toFixed(2)+")",hx+Math.cos(a)*r,hy+Math.sin(a)*r,2.2,2.2)}return}
  if(!c.collect){                                   // the lead-up: a whole star, wobbling on the last night
    const on=f!=null&&t>=f,k=on?clamp((t-f)/1.4):0,wob=c.wobble&&on?Math.sin(t*6)*4*k:0,r=15*(1+.3*Math.sin(k*Math.PI));
    glow(g,120+wob,38,r*2.2,"rgba(255,243,176,"+(.2+.3*Math.sin(k*Math.PI)).toFixed(2)+")");skyStar(g,120+wob,38,r,24,t);
    if(on&&k<1)for(let i=0;i<10;i++){const u=clamp(k*1.3-R(i)*.3),e=1-Math.pow(1-u,3);blob(g,"rgba(255,243,176,"+(1-u).toFixed(2)+")",hx+(R(i+3)-.5)*50+(120-hx)*e,hy+(38-hy)*e,2.4,2.4)}
    return}
  const C=c.collect,n0=Math.round((C.k-1)*24/C.total),n1=Math.round(C.k*24/C.total);
  if(f==null||t<f){glow(g,hx,hy,10+4*Math.sin(t*5),"rgba(255,243,176,.55)");skyStar(g,120,30,15,n0,t,.6);return}
  const k=clamp((t-f)/1.4),e=1-Math.pow(1-k,3);
  if(C.last){glow(g,120,50,40+e*40,"rgba(255,243,176,"+(.5*e).toFixed(2)+")");skyStar(g,120,50-e*20,14+e*24,k>=1?n1:n0,t);
    if(k<1)shard(g,hx+(120-hx)*e,hy+(30-hy)*e,7,t);return}
  skyStar(g,120,30,15,k>=1?n1:n0,t);
  if(k<1){shard(g,hx+(120-hx)*e,hy+(30-hy)*e,6+e*4,t);for(let i=0;i<6;i++)blob(g,"rgba(255,243,176,"+(1-k).toFixed(2)+")",hx+(R(i)-.5)*40*k,hy+(R(i+9)-.5)*40*k,2,2)}
  else{shard(g,120,92,9,t);glow(g,120,30,26,"rgba(255,243,176,.25)")}
}
function frameOn(g,draw){
  g.setTransform(KS,0,0,KS,0,0);g.globalAlpha=1;g.fillStyle="#000";g.fillRect(0,0,240,240);
  g.save();g.beginPath();g.arc(120,120,120,0,7);g.clip();SEASON=ENV.season;sky(g,ENV.hour);draw();g.restore();
}
// Draws a place-style scene ({name} or {svg} with its frame image in img).
function drawPlace(g,t,scene,img){if(scene.svg){g.drawImage(img,0,0,240,146);return}SCENES[scene.name].place(g,t)}
function zoneCenter(z){return[(z[0]+z[2])/2*240/PX,(z[1]+z[3])/2*240/PX]}

/* spec: {type:"chapter",c,found} | {type:"place",scene} | {type:"walk",scene,from,zone} | {type:"fx",scene,base}
   | {type:"banner",letter}; plus secs, fps, env {companion, season, hour}, q (JPEG quality). Returns JPEG byte arrays. */
async function renderClip(spec,onFrame){
  // A full clip (§2h) is the whole round screen, 466 x 466; every other clip is the picture band above the words.
  const cv=canvas(PX,spec.full?PX:BAND),g=cv.getContext("2d",{willReadFrequently:true}),n=Math.round(spec.fps*spec.secs),out=[],st=clipState(spec);
  let key=null;const W=cv.width,H=cv.height,all=Math.ceil(W/TILE)*Math.ceil(H/TILE);
  const T=spec.seam?Math.min(.5,spec.secs/4):0,cv2=T?canvas(W,H):null,g2=cv2&&cv2.getContext("2d",{willReadFrequently:true});   // GOT: the same rasteriser as g, or the seam frames differ at every edge and store ~100 tiles each
  for(let i=0;i<n;i++){
    const t=T+i/spec.fps;await drawFrame(g,spec,t,st);
    if(T&&t>=spec.secs){await drawFrame(g2,spec,t-spec.secs,st);g.save();g.setTransform(1,0,0,1,0,0);g.globalAlpha=Math.min(1,(t-spec.secs+1/spec.fps)/T);g.drawImage(cv2,0,0);g.restore()}   // the last T s fade into the first: a seamless loop
    const jpg=await toJpeg(cv,spec.q||.55);
    const info=jpegInfo(jpg);if(info.sof!==0xC0&&info.sof!==0xC1)throw new Error("this WebView writes progressive JPEG (SOF "+info.sof.toString(16)+"); the charm needs baseline");
    if(spec.delta===false||n<2){out.push(jpg);if(onFrame)onFrame(i,n);continue}
    const px=g.getImageData(0,0,W,H).data;
    if(!key){key=px;out.push(jpg);if(onFrame)onFrame(i,n);continue}
    out.push(await tilePatch(cv,key,px,jpg,spec.q||.55,all));if(onFrame)onFrame(i,n);
  }
  return out;
}
// SPV2 (31-media.js): the frame as its changed tiles over the key, when that is smaller than the whole JPEG.
async function tilePatch(cv,key,px,jpg,q,all){
  const t=tilesChanged(key,px,cv.width,cv.height),tw=Math.ceil(cv.width/TILE);
  if(!t.length)return{cols:0,tiles:[],jpg:null};
  if(t.length>all*.7)return jpg;
  const cols=Math.min(32,t.length),rows=Math.ceil(t.length/cols),a=canvas(cols*TILE,rows*TILE),ag=a.getContext("2d");
  ag.fillStyle="#000";ag.fillRect(0,0,a.width,a.height);
  t.forEach((k,j)=>{const sx=k%tw*TILE,sy=Math.floor(k/tw)*TILE,w=Math.min(TILE,cv.width-sx),h=Math.min(TILE,cv.height-sy);
    ag.drawImage(cv,sx,sy,w,h,j%cols*TILE,Math.floor(j/cols)*TILE,w,h)});
  const aj=await toJpeg(a,q);
  return aj.length+4+2*t.length<jpg.length?{cols,tiles:t,jpg:aj}:jpg;
}
function clipState(spec){
  ENV=Object.assign({},ENV,spec.env||{});ENV.night=nightOf(ENV.hour);
  return{def:spec.type==="chapter"&&spec.c.scene.name?scenePoint(spec.c.scene.name,ENV.night):null,off:null};
}
// One frame of a clip at time t into g (a 466 x 284 canvas). The preview calls it live; renderClip for files.
async function drawFrame(g,spec,t,st){
  if(spec.type==="chapter"){
    const c=spec.c,fsv=spec.found!=null&&c.foundScene?c.foundScene.svg:null,img=fsv?await svgImage(fsv,t,PX):c.scene.svg?await svgImage(c.scene.svg,t,PX):null,def=st.def;
    frameOn(g,()=>{let p;if(img){g.drawImage(img,0,0,240,146);p=[c.find.x,c.find.y]}
      else{const S=SCENES[c.scene.name],r=(spec.open!=null&&S.found?S.found:S.chapter)(g,t,ENV.night);p=[c.find.x+(r[0]-def[0]),c.find.y+(r[1]-def[1])]}
      huntOverlay(g,t,c,p[0],p[1],spec.found)});
  }else if(spec.type==="place"){
    const img=spec.scene.svg?await svgImage(spec.scene.svg,t,PX):null;frameOn(g,()=>drawPlace(g,t,spec.scene,img));
  }else if(spec.type==="banner"){frameOn(g,()=>bannerScene(g,t,spec.letter,spec.title));
  }else if(spec.type==="door"){frameOn(g,()=>doorScene(g,t,spec.open?clamp(t/1.4):0));
  }else if(spec.type==="countdown"){frameOn(g,()=>countdownScene(g,t+.5,spec.phrase,spec.n,spec.max));
  }else if(spec.type==="fx"){
    const u=clamp(t/2.2),fx=spec.scene.name&&SCENES[spec.scene.name].fx,bimg=spec.base.svg?await svgImage(spec.base.svg,t,PX):null;
    if(fx)frameOn(g,()=>fx(g,t,u,(lit,starR)=>{if(spec.base.name&&SCENES[spec.base.name].base)homeBase(g,t,lit,starR);else drawPlace(g,t,spec.base,bimg)}));
    else{const img=spec.scene.svg?await svgImage(spec.scene.svg,t,PX):null;frameOn(g,()=>drawPlace(g,t,spec.scene,img))}
  }else if(spec.type==="walk"){
    // u reaches 1 on the last frame, so the clip ends exactly on the place's first frame.
    // A phased clip (§2k) starts at the from-loop's time "phase", so both scenes keep their own clocks running.
    const tt=((spec.phase||0)+t)%WALK_P,phased=spec.phase!=null;   // wrapped with the 4 s loop, stars and all
    const u=clamp(t/Math.max(.001,spec.secs-1/spec.fps)),e=u*u*(3-2*u),S=spec.scene.name&&SCENES[spec.scene.name];
    if(S&&S.walk&&(!S.walkFrom||(spec.from.name===S.walkFrom))){
      // A drawn walk (the zoom into the companion or the workshop) is held at t = 0 like the screen that was tapped, then fades
      // into the place's first frame over its last 30%, so whatever the walk ends on, the place takes over smoothly.
      frameOn(g,()=>{S.walk(g,phased?tt:0,e);vignette(g)});const lands=phased&&WALKERS[spec.scene.name],a=lands?0:clamp((u-.7)/.3),b=1-clamp(u/.3);
      // ...and it begins on the exact screen that was tapped, fading out of it over its first 30%.
      if(b>0&&spec.from){if(!st.from){st.from=canvas(PX,BAND);const fg=st.from.getContext("2d");frameOn(fg,()=>drawPlace(fg,phased?spec.phase%WALK_P:0,spec.from,null))}
        g.setTransform(1,0,0,1,0,0);g.globalAlpha=b;g.drawImage(st.from,0,0);g.globalAlpha=1}
      if(a>0){if(!st.off){st.off=canvas(PX,BAND);const og=st.off.getContext("2d");frameOn(og,()=>drawPlace(og,0,spec.scene,null))}
        g.setTransform(1,0,0,1,0,0);g.globalAlpha=a;g.drawImage(st.off,0,0);g.globalAlpha=1}}
    else{                                            // any other place: zoom into the zone, then fade the place in
      // Both ends are held at their first frame (t = 0): the clip starts on the screen that was tapped and ends exactly
      // on the place's first frame. A matched pair (MATCH) zooms its subject onto where the place draws it, so the fade
      // joins two pictures that already line up; any other pair fades in late while the place settles from 92%.
      const m=MATCH[(spec.from.name||"")+">"+(spec.scene.name||"")],z=m?m.at:zoneCenter(spec.zone),s1=m?m.s:clamp(PX/(spec.zone[2]-spec.zone[0])*.8,1.5,3.2);
      const fimg=spec.from.svg?await svgImage(spec.from.svg,0,PX):null,timg=spec.scene.svg?await svgImage(spec.scene.svg,0,PX):null;
      frameOn(g,()=>zoomTo(g,e,z[0],z[1],s1,()=>drawPlace(g,0,spec.from,fimg)));
      const a=m?clamp((u-.7)/.3):clamp((u-.6)/.35),grow=m?1:.92+.08*clamp((u-.6)/.4);
      if(a>0){if(!st.off){st.off=canvas(PX,BAND);const og=st.off.getContext("2d");frameOn(og,()=>drawPlace(og,0,spec.scene,timg))}
        g.setTransform(1,0,0,1,0,0);g.globalAlpha=a;g.drawImage(st.off,PX/2*(1-grow),BAND/2*(1-grow),PX*grow,BAND*grow);g.globalAlpha=1}
    }
  }else throw new Error("unknown clip type "+spec.type);
}
function toJpeg(cv,q){
  return new Promise((res,rej)=>cv.toBlob(b=>{if(!b)return rej(new Error("JPEG encoding failed"));const fr=new FileReader();
    fr.onload=()=>res(new Uint8Array(fr.result));fr.onerror=()=>rej(fr.error);fr.readAsArrayBuffer(b)},"image/jpeg",q));
}
// The frame marker of a JPEG: 0xC0 baseline, 0xC2 progressive; with size and the luma sampling factors.
function jpegInfo(u8){
  if(u8[0]!==0xFF||u8[1]!==0xD8)throw new Error("not a JPEG");
  let i=2;while(i+4<u8.length){if(u8[i]!==0xFF){i++;continue}const m=u8[i+1],len=u8[i+2]<<8|u8[i+3];
    if(m>=0xC0&&m<=0xCF&&m!==0xC4&&m!==0xC8&&m!==0xCC)return{sof:m,h:u8[i+5]<<8|u8[i+6],w:u8[i+7]<<8|u8[i+8],comps:u8[i+9],samp:u8[i+11]};
    i+=2+len}
  throw new Error("JPEG without a frame header");
}

// ---- 31-media.js
/* The charm's file formats: SPV video, SPA narration (IMA ADPCM), 16 kHz WAV; and the sounds.
   SPV: "SPV1" u16 w u16 h u16 fps u16 0 u32 n, u32 offsets[n+1] from file start, then baseline JPEGs (SPV2 below).
   SPA: "SPA1" u32 samples, then IMA ADPCM nibbles (low first), 16 kHz mono, predictor and index starting at 0. */
const SR=16000;
/* SPV2 (v1.22): frame 0 is a baseline JPEG, the key. A later frame is a JPEG, drawn whole, or a tile patch:
   "T" u8 cols u16 count, u16 tiles[count] (ty*ceil(w/16)+tx), then one JPEG atlas cols*16 wide holding those 16-px
   tiles in order (none: the key as it is). Every frame is key + its own tiles, so any frame can be shown alone. */
const TILE=16;
const isJpg=f=>ArrayBuffer.isView(f);
const spvBytes=f=>{if(isJpg(f))return f;const n=f.tiles.length,h=new Uint8Array(4+2*n),dv=new DataView(h.buffer);
  h[0]=84;h[1]=f.cols;dv.setUint16(2,n,true);f.tiles.forEach((t,k)=>dv.setUint16(4+2*k,t,true));return f.jpg?concatBytes([h,f.jpg]):h};
function spvFile(frames,fps,w,h){
  const jpgs=frames.map(spvBytes),v2=frames.some(f=>!isJpg(f)),n=jpgs.length,head=new Uint8Array(16+4*(n+1)),dv=new DataView(head.buffer);
  head.set([83,80,86,v2?50:49]);dv.setUint16(4,w||PX,true);dv.setUint16(6,h||BAND,true);dv.setUint16(8,fps,true);dv.setUint32(12,n,true);
  let off=head.length;jpgs.forEach((j,i)=>{dv.setUint32(16+4*i,off,true);off+=j.length});dv.setUint32(16+4*n,off,true);
  return concatBytes([head].concat(jpgs));
}
function spvRead(u8){
  const dv=new DataView(u8.buffer,u8.byteOffset,u8.byteLength),m=String.fromCharCode(u8[0],u8[1],u8[2],u8[3]);
  if(m!=="SPV1"&&m!=="SPV2")throw new Error("not SPV1");
  const n=dv.getUint32(12,true),offs=[];for(let i=0;i<=n;i++)offs.push(dv.getUint32(16+4*i,true));
  const frames=offs.slice(0,n).map((o,i)=>{const f=u8.subarray(o,offs[i+1]);if(m==="SPV1"||f[0]===0xFF)return f;
    const c=f[2]|f[3]<<8,tiles=[];for(let k=0;k<c;k++)tiles.push(f[4+2*k]|f[5+2*k]<<8);return{cols:f[1],tiles,jpg:c?f.subarray(4+2*c):null}});
  return{w:dv.getUint16(4,true),h:dv.getUint16(6,true),fps:dv.getUint16(8,true),n,delta:m==="SPV2",frames};
}
// The 16-px tiles of cur (RGBA) that differ from key by more than tol in any channel, row by row.
function tilesChanged(key,cur,w,h,tol=6){
  const tw=Math.ceil(w/TILE),th=Math.ceil(h/TILE),out=[];
  for(let ty=0;ty<th;ty++)for(let tx=0;tx<tw;tx++){let hit=false;
    for(let y=ty*TILE;y<Math.min(h,ty*TILE+TILE)&&!hit;y++)for(let x=tx*TILE,i=(y*w+x)*4;x<Math.min(w,tx*TILE+TILE);x++,i+=4)
      if(Math.abs(key[i]-cur[i])>tol||Math.abs(key[i+1]-cur[i+1])>tol||Math.abs(key[i+2]-cur[i+2])>tol){hit=true;break}
    if(hit)out.push(ty*tw+tx)}
  return out;
}
const STEP=[7,8,9,10,11,12,13,14,16,17,19,21,23,25,28,31,34,37,41,45,50,55,60,66,73,80,88,97,107,118,130,143,157,173,190,209,230,253,279,307,337,371,408,449,494,544,598,658,724,796,876,963,1060,1166,1282,1411,1552,1707,1878,2066,2272,2499,2749,3024,3327,3660,4026,4428,4871,5358,5894,6484,7132,7845,8630,9493,10442,11487,12635,13899,15289,16818,18500,20350,22385,24623,27086,29794,32767];
const IDX=[-1,-1,-1,-1,2,4,6,8];
function spaFile(pcm){                      // Int16Array, 16 kHz -> SPA bytes (IMA ADPCM, 4 bits a sample)
  const out=new Uint8Array(8+Math.ceil(pcm.length/2));out.set([83,80,65,49]);new DataView(out.buffer).setUint32(4,pcm.length,true);
  let pred=0,idx=0;
  for(let i=0;i<pcm.length;i++){
    const step=STEP[idx];let d=pcm[i]-pred,nib=0;
    if(d<0){nib=8;d=-d}
    let q=step>>3;
    if(d>=step){nib|=4;d-=step;q+=step}
    if(d>=step>>1){nib|=2;d-=step>>1;q+=step>>1}
    if(d>=step>>2){nib|=1;q+=step>>2}
    pred=Math.max(-32768,Math.min(32767,pred+(nib&8?-q:q)));
    idx=Math.max(0,Math.min(88,idx+IDX[nib&7]));
    out[8+(i>>1)]|=i&1?nib<<4:nib;
  }
  return out;
}
function spaDecode(u8){                     // what the charm does; for tests and the preview
  const n=new DataView(u8.buffer,u8.byteOffset).getUint32(4,true),pcm=new Int16Array(n);let pred=0,idx=0;
  for(let i=0;i<n;i++){const nib=i&1?u8[8+(i>>1)]>>4:u8[8+(i>>1)]&15,step=STEP[idx];
    let q=step>>3;if(nib&4)q+=step;if(nib&2)q+=step>>1;if(nib&1)q+=step>>2;
    pred=Math.max(-32768,Math.min(32767,pred+(nib&8?-q:q)));idx=Math.max(0,Math.min(88,idx+IDX[nib&7]));pcm[i]=pred}
  return pcm;
}
function wavFile(pcm,rate){
  const n=pcm.length,u8=new Uint8Array(44+n*2),dv=new DataView(u8.buffer),w=(o,s)=>{for(let i=0;i<s.length;i++)u8[o+i]=s.charCodeAt(i)};
  w(0,"RIFF");dv.setUint32(4,36+n*2,true);w(8,"WAVEfmt ");dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,1,true);
  dv.setUint32(24,rate,true);dv.setUint32(28,rate*2,true);dv.setUint16(32,2,true);dv.setUint16(34,16,true);w(36,"data");dv.setUint32(40,n*2,true);
  for(let i=0;i<n;i++)dv.setInt16(44+i*2,pcm[i],true);
  return u8;
}
function pcmFromBytes(u8){const n=u8.length>>1,dv=new DataView(u8.buffer,u8.byteOffset,n*2),p=new Int16Array(n);for(let i=0;i<n;i++)p[i]=dv.getInt16(i*2,true);return p}
// Windowed-sinc resampler (any rate -> 16 kHz), low-passed below the lower Nyquist.
function resample(pcm,from,to){
  to=to||SR;if(from===to)return Float32Array.from(pcm);
  const ratio=from/to,n=Math.floor(pcm.length/ratio),out=new Float32Array(n),fc=Math.min(1,to/from)*.94,W=16;
  for(let i=0;i<n;i++){const x=i*ratio,c=Math.floor(x);let s=0,ws=0;
    for(let k=c-W+1;k<=c+W;k++){if(k<0||k>=pcm.length)continue;const d=x-k,a=Math.PI*d*fc,sinc=d===0?1:Math.sin(a)/a,win=.5+.5*Math.cos(Math.PI*d/W),w=sinc*win;s+=pcm[k]*w;ws+=w}
    out[i]=ws?s/ws:0}
  return out;
}
/* Narration clean-up: drop the leading and trailing silence (-50 dB, 20 ms RMS), pad 0.25 s, 16 kHz, peak to 26000 (gain ≤ 4). */
function narrationPcm(pcm,rate){
  const thr=32768*Math.pow(10,-50/20),win=Math.max(1,Math.round(rate*.02));let start=0;
  for(;start+win<=pcm.length;start+=win){let e=0;for(let i=start;i<start+win;i++)e+=pcm[i]*pcm[i];if(Math.sqrt(e/win)>thr)break}
  let end=pcm.length;for(;end-win>start;end-=win){let e=0;for(let i=end-win;i<end;i++)e+=pcm[i]*pcm[i];if(Math.sqrt(e/win)>thr)break}
  end=Math.min(pcm.length,end+Math.round(rate*.06));                 // the voice's own tail of silence, past a 60 ms fade
  const body=pcm.subarray?pcm.subarray(start,end):pcm.slice(start,end),padded=new Float32Array(body.length+Math.round(rate*.25));padded.set(body);
  const r=resample(padded,rate,SR);let peak=1;for(let i=0;i<r.length;i++)peak=Math.max(peak,Math.abs(r[i]));
  const g=Math.min(4,26000/peak),out=new Int16Array(r.length);for(let i=0;i<r.length;i++)out[i]=Math.max(-32768,Math.min(32767,Math.round(r[i]*g)));
  return out;
}
// ---------- the music box and the bark ----------
const CAROLS=[[[64,1],[64,1],[64,2],[64,1],[64,1],[64,2],[64,1],[67,1],[60,1.5],[62,.5],[64,4]],[[72,1.5],[71,.5],[69,1],[67,1.5],[65,.5],[64,1],[62,1],[60,3]],
  [[67,1.5],[69,.5],[67,1],[64,3],[67,1.5],[69,.5],[67,1],[64,3]],[[74,1.5],[72,.5],[71,1],[69,1],[67,1],[69,1],[71,1],[67,1]],[[64,.5],[62,.5],[60,1.5],[62,.5],[64,.5],[65,.5],[67,2]],
  [[62,1],[67,1],[67,.5],[69,.5],[67,.5],[66,.5],[64,1],[64,1]],[[67,1],[67,2],[62,1],[67,1],[69,2],[62,2]],[[62,1],[67,1],[67,1.5],[66,.5],[67,1],[71,1],[71,1],[69,1]]];
function musicBox(secs,carol,sparkleAt){
  const n=Math.round(secs*SR),buf=new Float32Array(n),beat=.42;
  const note=(t0,midi,amp=.28)=>{const f=440*Math.pow(2,(midi+12-69)/12),s0=Math.round(t0*SR);
    for(let i=0;i<SR*1.6&&s0+i<n;i++){const t=i/SR,e=Math.exp(-t*3.2)*Math.min(1,t*400);
      buf[s0+i]+=amp*e*(Math.sin(6.283*f*t)+.35*Math.sin(6.283*f*2*t)*Math.exp(-t*4)+.12*Math.sin(6.283*f*3.01*t)*Math.exp(-t*7))}};
  let t=.25;for(const[m,b]of CAROLS[carol%CAROLS.length]){if(t>secs-.3)break;note(t,m);t+=b*beat}
  if(sparkleAt!=null)for(let k=0;k<7;k++)note(sparkleAt+k*.07,84+[0,4,7,12,16,19,24][k],.14);
  let peak=1e-6;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(buf[i]));const g=.7/peak,pcm=new Int16Array(n);
  for(let i=0;i<n;i++)pcm[i]=Math.round(Math.max(-1,Math.min(1,buf[i]*g))*32767);
  return wavFile(pcm,SR);
}
// A car horn: two blasts of a two-tone horn (about 420 and 525 Hz, a major third), reedy like a real
// electric horn: odd harmonics through a horn-shaped resonance, quick attack, a short bounce between blasts.
function honk(){
  const n=Math.round(SR*.95),buf=new Float32Array(n);
  const body=f=>1/(1+Math.pow((f-1100)/700,2))+.35;
  [[0.02,.30],[0.42,.42]].forEach(([t0,len])=>{const s0=Math.round(t0*SR),L=Math.round(len*SR);
    [420,525].forEach(f0=>{let ph=0;for(let i=0;i<L&&s0+i<n;i++){const u=i/L;ph+=2*Math.PI*f0*(1-.012*u)/SR;
      let v=0;for(let h=1;h<=13&&h*f0<7500;h+=2)v+=Math.sin(ph*h)*body(h*f0)/h;
      const env=Math.min(1,i/(SR*.012))*Math.min(1,(L-i)/(SR*.03));buf[s0+i]+=env*v}})});
  let peak=1e-6;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(buf[i]));const pcm=new Int16Array(n);
  for(let i=0;i<n;i++)pcm[i]=Math.round(Math.tanh(buf[i]/peak*1.6)/Math.tanh(1.6)*24000);   // a little grit, like a horn
  return wavFile(pcm,SR);
}
function bark(seed){                        // three small-dog yips (a small, soft voice), 0.8 s
  const n=Math.round(SR*.8),buf=new Float32Array(n),rnd=rng(seed||7);
  const formant=f=>1/(1+Math.pow((f-1300)/500,2))+.6/(1+Math.pow((f-2600)/600,2))+.15;
  [[0.02,1],[0.24,1.08],[0.5,.94]].forEach(([t0,pitch])=>{let ph=0;const len=Math.round(SR*.13),s0=Math.round(t0*SR);
    for(let i=0;i<len;i++){const u=i/len,f0=pitch*(620+520*Math.sin(Math.min(1,u*1.6)*Math.PI)*(1-u*.5));ph+=2*Math.PI*f0/SR;
      let v=0;for(let h=1;h<=7&&h*f0<7000;h++)v+=Math.sin(ph*h)*formant(h*f0)/Math.pow(h,.6);
      const env=Math.min(1,u*14)*Math.exp(-u*3.2)*(1+.25*Math.sin(2*Math.PI*75*i/SR));buf[s0+i]+=env*(v*.5+(rnd()*2-1)*.18)}});
  let peak=1e-6;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(buf[i]));const pcm=new Int16Array(n);for(let i=0;i<n;i++)pcm[i]=Math.round(buf[i]/peak*26000);
  return wavFile(pcm,SR);
}

// ---- 32-plan.js
/* What a story becomes on the charm (CONTRACTS.md §2): the job list, the build plan, and /story.json. */
// A music-box carol is the same bytes on every chapter that uses it, so the chapters share one file (CONTRACTS §2).
const soundPath=c=>/^musicbox:\d$/.test(c.sound)?"/snd/musicbox"+c.sound.slice(9)+".wav":"/c/"+c.id+"/found.wav";
const SCENE_SECS={};
// §2k: a place reached from a walking loop gets one walk clip per phase of that loop (every second of its 4 s).
const PHASES=[0,1,2,3],walksScene=(story,sc)=>story.companion!=="none"&&!!sc&&(sc.name==="friend"||sc.name==="home");
const CLIP={scene:[2,15],found:[2.4,12],open:[1.5,12],done:[2,8],loop:[2,15],walk:[2.2,10],fx:[2.4,15],banner:[3,8],still:[1,1],door:[1.8,10],walkp:[1.2,10]};   // banner: full screen draws ~107 ms a frame on the charm, so 8 fps. 15 fps since SPV2 (v1.22): a frame is its tiles
const EST={frame:6400,tiles:2900,line:21000,wait:22400,block:2048};   // packed (§2f), measured on a 28-chapter story at quality .58; tiles: a later SPV2 frame
const WAIT_MAX=21;   // CONTRACTS §2e: countdown voices only for the last three weeks
const sayBanner=b=>"Welcome to "+b.replace(/[.!?]+$/,"")+"!";
const waitLine=(n,phrase)=>n+" "+(n===1?"sleep":"sleeps")+" until "+phrase;
const bannerLetter=b=>{const w=b.split(/\s+/).filter(x=>/^[A-Z]/.test(x)&&!/^(The|A|An|Mr|Mrs|Ms|Dr)$/.test(x));return(w[0]||b||"S")[0].toUpperCase()};
function chapterLines(c){return[c.letter].concat(c.pages,[c.found,c.after])}
function homeEnv(story){const d=story.chapters.find(c=>c.when&&c.when.date);return{companion:story.companion,hour:story.homeHour||18.5,season:d?seasonOf(+d.when.date.slice(5,7)-1):"winter"}}

// The background track of a scene (CONTRACTS §2b): its own music: key, else the scene's default.
const isXmas=(story,sec)=>!!(sec&&sec.when&&sec.when.date&&story.carolsFrom&&sec.when.date>=story.carolsFrom);
const findJ=f=>Object.assign({x:Math.round(f.x),y:Math.round(f.y),taps:f.taps},f.how&&f.how!=="tap"?{how:f.how}:{},f.closer?{closer:true}:{},
  f.path?{path:f.path.map(p=>p.map(Math.round))}:{},f.to?{to:f.to.map(Math.round)}:{},f.beats?{beats:f.beats.map(Math.round)}:{},f.x2!=null?{x2:Math.round(f.x2),y2:Math.round(f.y2)}:{});
// REF: CONTRACTS §2s — a drawn scene marked data-still is one picture, not a loop: a photo costs one frame.
const opens=sc=>!!(sc&&!sc.svg&&SCENES[sc.name]&&SCENES[sc.name].found);
const isStill=sc=>!!(sc&&sc.svg&&/<svg[^>]*\bdata-still=/.test(sc.svg));
const trackOf=(story,sec,scene)=>!story.musicOn?null:(sec&&sec.music)==="none"?null:(sec&&sec.music)||musicFor(scene,isXmas(story,sec));
function musicJobs(story,J){const seen={};
  const add=t=>{if(t&&!seen[t]){seen[t]=1;J.push({path:"/music/"+t+".spa",kind:"music",track:t})}};
  add(trackOf(story,null,"banner"));add(trackOf(story,story.home,story.home.scene.name));
  story.places.forEach(p=>add(trackOf(story,p,p.scene.name)));
  // GOT: an act's own track was named in story.json but never written unless a chapter or place used it too.
  story.chapters.forEach(c=>{add(trackOf(story,c,c.scene.name));c.acts.forEach(a=>add(trackOf(story,Object.assign({when:c.when},a),a.scene.name)))})}
function jobsFor(story,voice){
  // Scenes where the companion trots get WALK_P-second loops (10 fps), so his walk is slow and loops cleanly.
  const walks=sc=>story.companion!=="none"&&sc&&(sc.name==="friend"||sc.name==="home");
  const J=[],clip=(path,spec,kind)=>{let[secs,fps]=CLIP[kind];
    if((kind==="loop"||kind==="scene"||kind==="done")&&walks(spec.scene||(spec.c&&spec.c.scene))){secs=WALK_P;fps=10}
    const sn=(spec.scene||(spec.c&&spec.c.scene)||{}).name;if(kind==="scene"&&SCENE_SECS[sn])secs=SCENE_SECS[sn];   // a told moment plays out in full
    const seam=(kind==="loop"||kind==="scene")&&!walks(spec.scene||(spec.c&&spec.c.scene))&&!SCENE_SECS[sn];   // loops: no jump at the wrap
    J.push({path,kind:"clip",spec:Object.assign({secs,fps,seam},spec)})};
  // A line with pauses is said in parts: parts[k] is text, pauses[k] the silence after it (s).
  // ends[k]: how many characters of the shown words part k completes, for the caption cues (§2g).
  const say=(path,text)=>{if(!voice||!text)return;const w=(story.speech||{})[text]||{},raw=w.raw||text,parts=[],pauses=[],ends=[];let shown=0;
    raw.split(/(\((?:long\s+)?pause\))/i).forEach(x=>{if(/^\(/.test(x)){if(parts.length)pauses[parts.length-1]=/long/i.test(x)?1.6:1}
      else if(x.trim()){shown+=(parts.length?1:0)+x.trim().length;parts.push(spoken(x.trim()));pauses.push(0);ends.push(shown)}});
    J.push({path,kind:"voice",id:path.slice(1).replace(/\.spa$/,""),text:parts.join(" "),parts,pauses,ends,voice:w.voice||story.narrator,deep:!!w.deep,speed:w.speed||0})};
  let season=homeEnv(story).season;
  // The banner is full screen, with no words box (§2h); its voice is the welcome line.
  // REF: CONTRACTS §2 banner — "banner: none" (v1.16): no start screen and no welcome; a wake goes straight to the day.
  if(story.banner){clip("/home/banner.spv",{type:"banner",full:true,title:story.banner,letter:bannerLetter(story.banner),env:homeEnv(story)},"banner");say("/home/banner.spa",sayBanner(story.banner))}
  for(const c of story.chapters){
    if(c.when&&c.when.date)season=seasonOf(+c.when.date.slice(5,7)-1);
    const env={companion:story.companion,season,hour:hourFor(c)},d="/c/"+c.id+"/";
    clip(d+"scene.spv",{type:"chapter",c,found:null,env},isStill(c.scene)?"still":"scene");clip(d+"found.spv",{type:"chapter",c,found:0,env},isStill(c.foundScene||c.scene)?"still":"found");   // no done.spv: the charm holds the find's last frame (§2e)
    c.acts.forEach((a,k)=>{const ac=Object.assign({},c,{scene:a.scene,find:a.find});
      clip(d+"a"+(k+1)+".spv",{type:"chapter",c:ac,found:null,env},isStill(a.scene)?"still":"scene");
      if(opens(a.scene))clip(d+"a"+(k+1)+"-found.spv",{type:"chapter",c:ac,found:null,open:0,env},"open");   // the act's find, drawn opening (§2e)
      a.pages.concat([a.reveal],a.reveal2?[a.reveal2]:[]).forEach((l,n)=>say(d+"a"+(k+1)+"-v"+n+".spa",l))});
    if(c.sound!=="none"){const sp=soundPath(c);if(!J.some(j=>j.path===sp))J.push({path:sp,kind:"wav",sound:c.sound,seed:c.index+1})}
    chapterLines(c).forEach((l,k)=>say(d+"v"+k+".spa",l));
  }
  const env=homeEnv(story),sceneOf=id=>id==="home"?story.home.scene:(story.places.find(p=>p.id===id)||{}).scene;
  clip("/pl/home.spv",{type:"place",scene:story.home.scene,env},"loop");say("/pl/home.spa",story.home.words);
  if(story.home.guest){clip("/pl/home-guest.spv",{type:"place",scene:story.home.scene,env:Object.assign({},env,{companion:story.home.guest})},"loop");say("/pl/home-guest.spa",story.home.guestWords)}   // §2ad
  for(const p of story.places){
    clip("/pl/"+p.id+".spv",{type:"place",scene:p.scene,env},isStill(p.scene)?"still":"loop");say("/pl/"+p.id+".spa",p.words);if(p.chore){(p.rest||[]).forEach((w,k)=>say("/pl/"+p.id+"-rest"+k+".spa",w));(p.moreWords||[]).forEach((w,k)=>say("/pl/"+p.id+"-w"+(k+1)+".spa",w));(p.chore.stepWords||[]).forEach((w,k)=>say("/pl/"+p.id+"-s"+(k+1)+".spa",w));(p.chore.looks||[]).forEach((w,k)=>say("/pl/"+p.id+"-look"+(k+1)+".spa",w));(p.chore.cook||[]).forEach((r,j)=>{say("/pl/"+p.id+"-c"+j+".spa",r.ready);r.steps.forEach((w,k)=>say("/pl/"+p.id+"-c"+j+"-"+(k+1)+".spa",w));say("/pl/"+p.id+"-c"+j+"-d.spa",r.done)});(p.chore.sad||[]).forEach((w,k)=>say("/pl/"+p.id+"-sad"+k+".spa",w));if(p.chore.call)say("/pl/"+p.id+"-call.spa",p.chore.call);if(p.chore.grows&&p.chore.grows.words)say("/pl/"+p.id+"-grown.spa",p.chore.grows.words);if(p.chore.arrives){if(p.chore.arrives.locked)say("/pl/"+p.id+"-locked.spa",p.chore.arrives.locked);if(p.chore.arrives.words)say("/pl/"+p.id+"-arrived.spa",p.chore.arrives.words)}}
    if(isStill(p.scene)){}   // no walk-in clip: the charm goes straight there, through the dream spiral
    else if(walksScene(story,sceneOf(p.from)))for(const k of PHASES)clip("/pl/to_"+p.id+"_p"+k+".spv",{type:"walk",scene:p.scene,from:sceneOf(p.from),zone:p.zone,phase:k,env},"walkp");
    else clip("/pl/to_"+p.id+".spv",{type:"walk",scene:p.scene,from:sceneOf(p.from),zone:p.zone,env},"walk");
    if(p.scene.name==="friend"&&story.companion!=="none")J.push({path:"/pl/"+p.id+".wav",kind:"wav",sound:"yip",seed:1});
  }
  // The app's "pup yips" (§3 `sound bark`) plays /pl/friend.wav, else /fx/bark.wav: every story carries one.
  if(story.companion!=="none"&&!J.some(j=>j.path==="/pl/friend.wav")&&!story.surprises.some(s=>s.id==="bark"))J.push({path:"/fx/bark.wav",kind:"wav",sound:"yip",seed:1});
  for(const s of story.surprises){
    clip("/fx/"+s.id+".spv",{type:"fx",scene:s.scene,base:sceneOf(s.in),env},isStill(s.scene)?"still":"fx");say("/fx/"+s.id+".spa",s.words);
    if(s.sound!=="none")J.push({path:"/fx/"+s.id+".wav",kind:"wav",sound:s.sound,seed:7});
  }
  musicJobs(story,J);
  J.push({path:"/snd/tap1.wav",kind:"tap",step:1},{path:"/snd/tap2.wav",kind:"tap",step:2});
  for(const k of Object.keys(MAGIC_SND))J.push({path:"/snd/"+k+".wav",kind:"magic",snd:k});
  // §2v step_fx: each named noise stored once, shared by every job that uses it (the firmware plays /snd/fx-<name>.wav).
  for(const p of story.places)for(const f of (p.chore&&p.chore.stepFx)||[]){const sp="/snd/fx-"+f+".wav";if(!J.some(j=>j.path===sp))J.push({path:sp,kind:"wav",sound:f,seed:1})}
  // v1.21: a pet that breathes (`alive`) purrs when he is rubbed; the firmware plays /snd/fx-purr.wav.
  if(story.places.some(p=>p.alive)&&!J.some(j=>j.path==="/snd/fx-purr.wav"))J.push({path:"/snd/fx-purr.wav",kind:"wav",sound:"purr",seed:1});
  if(story.countdown&&story.countdownTo)for(let n=1;n<=(story.waitMax||WAIT_MAX);n++)say("/wait/"+pad2(n)+".spa",waitLine(n,story.cdPhrase));
  // §2i: a still for each sleep (the workshop nearer every day) and the day's signboard.
  if(story.countdown&&story.countdownTo){const mx=story.waitMax||WAIT_MAX;
    for(let n=1;n<=mx;n++){clip("/wait/v"+pad2(n)+".spv",{type:"countdown",full:true,phrase:story.cdPhrase,n,max:mx,env:homeEnv(story)},"still");
      if(!((story.homeHour||18.5)<16.5))J.push({path:"/wait/s"+pad2(n)+".jpg",kind:"sign",n})}}   // a day home writes the number into the scene: no board
  J.push({path:"/ui/band.jpg",kind:"band"});
  if(story.door){clip("/ui/door.spv",{type:"door",open:false,env:homeEnv(story)},"loop");clip("/ui/door-open.spv",{type:"door",open:true,env:homeEnv(story)},"door");   // §2j
    say("/ui/door.spa",DOOR_WORDS);say("/ui/door-yes.spa",DOOR_YES)}
  return J;
}
// A surprise's or a place's sound and voice is stored once however often it is used (CONTRACTS §2z): the build and
// the size estimate both go by this.
const storedOnce=p=>(/^\/fx\/.+\.(wav|spa)$/.test(p)||/^\/pl\/.+\.spa$/.test(p))&&p!=="/fx/bark.wav";
function buildPlan(story){
  const J=jobsFor(story,true),seen={};let frames=0,lines=0,bytes=0;
  for(const j of J){
    if(j.path&&storedOnce(j.path)&&(j.kind==="voice"||j.kind==="wav")){const key=j.kind==="voice"?"v|"+(j.voice||"")+"|"+j.text:"w|"+j.sound+"|"+j.seed;if(j.kind==="voice")lines++;if(seen[key])continue;seen[key]=1;if(j.kind==="voice")lines--}
    if(j.kind==="clip"){const f=Math.round(j.spec.secs*j.spec.fps);frames+=f;bytes+=(EST.frame+Math.max(0,f-1)*EST.tiles)*(j.spec.full?PX/BAND:1)}   // a full frame is 466 tall
    else if(j.kind==="sign")bytes+=6500;
    else if(j.kind==="band")bytes+=30000;
    else if(j.kind==="voice"){lines++;bytes+=j.path.startsWith("/wait/")?EST.wait:EST.line}
    else if(j.kind==="music")bytes+=MUSIC_BYTES[j.track]||300000;
    else if(j.kind==="tap")bytes+=11244;
    else if(j.kind==="magic")bytes+=18000;
    else bytes+=j.sound==="bark"?25644:j.sound==="honk"?30444:SFX_BYTES[j.sound]?SFX_BYTES[j.sound]:Math.round(4*SR*2)+44;
    bytes+=EST.block;
  }
  return{chapters:story.chapters.length,places:story.places.length+1,fx:story.surprises.length,lines,frames,bytes:bytes+8192};
}
function storyJson(story,have,built){
  const has=p=>{const h=have(p);return h?(typeof h==="string"?h:p):null};   // a string: the file that holds the same bytes (40-build.js)
  const zonesOf=id=>{const z=[],key=r=>r.join(",");
    for(const s of story.surprises.filter(s=>s.in===id)){const hit=z.find(x=>x.fx&&key(x.rect)===key(s.zone));if(hit)hit.fx.push(s.id);else z.push({rect:s.zone,fx:[s.id]})}
    for(const p of story.places.filter(p=>p.from===id))z.push({rect:p.zone,go:p.id});
    return z};
  const mus=(sec,scene)=>{const t=trackOf(story,sec,scene);return t?has("/music/"+t+".spa"):null};
  const place=(id,words,sec)=>{const o={id,clip:"/pl/"+id+".spv",words,voice:has("/pl/"+id+".spa"),zones:zonesOf(id),music:mus(sec,sec.scene.name)};
    if(id!=="home"&&!zonesOf(id).length){const sp=spotsOf(sec);if(sp.length)o.spots=sp}
    // The place this one is reached from, and its scene: a walking loop there means phased walk clips (§2k).
    const pf=id==="home"?null:sec.from,fs=pf==null?null:pf==="home"?story.home.scene:(story.places.find(q=>q.id===pf)||{}).scene;
    if(id!=="home"&&isStill(sec.scene)){}
    else if(id!=="home"&&walksScene(story,fs)){const[wsecs,wfps]=CLIP.walkp,toWalks=walksScene(story,sec.scene),loop=WALK_P*10;
      // older firmware plays phase 0
      o.walk="/pl/to_"+id+"_p0.spv";
      o.walks=PHASES.map(k=>({clip:"/pl/to_"+id+"_p"+k+".spv",at:k*10,lands:toWalks?Math.round((k+wsecs)*wfps)%loop:0}))}
    else if(id!=="home")o.walk="/pl/to_"+id+".spv";if(sec.alive)o.alive=sec.alive;if(sec.chore){o.chore={how:sec.chore.how,need:sec.chore.need,every:sec.chore.every};const R=sec.rest||[],W=[sec.words].concat(sec.moreWords||[]);o.chore.rest=R;o.chore.rest_voices=R.map((w,k)=>has("/pl/"+id+"-rest"+k+".spa"));o.chore.ready=W;o.chore.ready_voices=W.map((w,k)=>k?has("/pl/"+id+"-w"+k+".spa"):has("/pl/"+id+".spa"));if(sec.chore.steps){o.chore.steps=sec.chore.steps;o.chore.step_words=sec.chore.stepWords;o.chore.step_voices=sec.chore.stepWords.map((w,k)=>has("/pl/"+id+"-s"+(k+1)+".spa"));if(sec.chore.stepFx)o.chore.step_fx=sec.chore.stepFx}
      // §2w: a pet. Older firmware ignores all of it.
      const C=sec.chore;if(C.sad&&C.sad.length){o.chore.sad=C.sad;o.chore.sad_voices=C.sad.map((w,k)=>has("/pl/"+id+"-sad"+k+".spa"))}
      if(C.misses)o.chore.sad_after=C.misses;
      if(C.call){o.chore.call=C.call;o.chore.call_voice=has("/pl/"+id+"-call.spa")}
      if(C.game)o.chore.game=C.game;
      if(C.cook)o.chore.cook=C.cook.map((r,j)=>({id:r.id,ready:r.ready,ready_voice:has("/pl/"+id+"-c"+j+".spa"),steps:r.steps,step_voices:r.steps.map((w,k)=>has("/pl/"+id+"-c"+j+"-"+(k+1)+".spa")),done:r.done,done_voice:has("/pl/"+id+"-c"+j+"-d.spa")}));
      if(C.looks){o.chore.looks=C.looks;o.chore.looks_voices=C.looks.map((w,k)=>has("/pl/"+id+"-look"+(k+1)+".spa"))}
      if(C.arrives){const A=o.chore.arrives=C.arrives.day?{day:C.arrives.day}:{after:C.arrives.after};if(C.arrives.locked){A.locked=C.arrives.locked;A.locked_voice=has("/pl/"+id+"-locked.spa")}if(C.arrives.words){A.words=C.arrives.words;A.voice=has("/pl/"+id+"-arrived.spa")}}
      if(C.grows){o.chore.grows={into:C.grows.into,after:C.grows.after};if(C.grows.words){o.chore.grows.words=C.grows.words;o.chore.grows.voice=has("/pl/"+id+"-grown.spa")}}}
    if(sec.deal)o.deal=sec.deal;if(have("/pl/"+id+".wav"))o.sound="/pl/"+id+".wav";return o};
  const fx={};for(const s of story.surprises)fx[s.id]={clip:"/fx/"+s.id+".spv",words:s.words,voice:has("/fx/"+s.id+".spa"),sound:has("/fx/"+s.id+".wav")};
  const j={charm:1,title:story.title,built,
    banner:{words:story.banner,clip:story.banner?"/home/banner.spv":"",voice:has("/home/banner.spa"),music:mus(null,"banner")},
    countdown:story.countdown&&story.countdownTo?{to:story.countdownTo,voice:have("/wait/01.spa")?"/wait/%02d.spa":null,max:story.waitMax||WAIT_MAX,words:"%d sleeps until "+story.cdPhrase,
      scene:have("/wait/v01.spv")?"/wait/v%02d.spv":null,sign:have("/wait/s01.jpg")?"/wait/s%02d.jpg":null,sign_at:SIGN}:null,
    chapters:story.chapters.map(c=>({id:c.id,title:c.title,when:c.when,dir:"/c/"+c.id,letter:c.letter,pages:c.pages,found:c.found,after:c.after,
      find:findJ(c.find),sound:c.sound!=="none"?has(soundPath(c)):null,music:mus(c,c.scene.name),spots:spotsOf(c,c.find),
      ...(c.acts.length?{acts:c.acts.map((a,k)=>({clip:"/c/"+c.id+"/a"+(k+1)+".spv",...(opens(a.scene)?{found:"/c/"+c.id+"/a"+(k+1)+"-found.spv"}:{}),pages:a.pages,voice:have("/c/"+c.id+"/a"+(k+1)+"-v0.spa")?"/c/"+c.id+"/a"+(k+1)+"-v%d.spa":null,
        find:findJ(a.find),reveal:a.reveal,...(a.reveal2?{reveal2:a.reveal2}:{}),music:mus(Object.assign({when:c.when},a),a.scene.name),spots:spotsOf(a,a.find)}))}:{}),
      ...(c.finale?{finale:true,finale_fx:c.finaleFx}:{})})),
    places:[Object.assign(place("home",story.home.words,story.home),story.home.guest?{guest:{clip:"/pl/home-guest.spv",words:story.home.guestWords,voice:has("/pl/home-guest.spa"),companion:story.home.guest}}:{})].concat(story.places.map(p=>place(p.id,p.words,p))),fx,
    ui:{band:has("/ui/band.jpg"),ink:UI_INK,dot:UI_DOT,dim:UI_DIM,text:UI_TEXT},
    door:story.door?{idle:has("/ui/door.spv"),open:has("/ui/door-open.spv"),words:DOOR_WORDS,voice:has("/ui/door.spa"),yes_words:DOOR_YES,yes:has("/ui/door-yes.spa"),
      keyhole:[Math.round(KEYHOLE[0]*KS),Math.round(KEYHOLE[1]*KS)],listen:{min_ms:300,max_ms:2500,db:10,tries:3}}:null};   // 2.5 s: a slow two-word whisper with its breath runs past 2 s; 3 tries (~30 s) give a child time   // §2j: the morning door   // §2i: the words band and its colours
  // Caption cues (§2g): for a voice said in parts, [ms, chars]: from ms on, show the first chars of its words.
  const cues={};for(const p of Object.keys(story.cues||{}))if(have(p))cues[p]=story.cues[p];if(Object.keys(cues).length)j.cues=cues;
  return JSON.stringify(j);
}
function localIso(d){const o=-d.getTimezoneOffset(),s=o>=0?"+":"-",a=Math.abs(o);
  return d.getFullYear()+"-"+pad2(d.getMonth()+1)+"-"+pad2(d.getDate())+"T"+pad2(d.getHours())+":"+pad2(d.getMinutes())+":"+pad2(d.getSeconds())+s+pad2(a/60|0)+":"+pad2(a%60)}

// ---- 33-sfx.js
// Sound effects for surprises (16 kHz mono WAV, deterministic: the same story builds the same bytes).
//   whoosh    a shooting star: filtered noise sweeping across, then a sparkle of bells
//   fireworks a rising whistle, a soft boom, then crackles
//   roar      a friendly little dragon "rawr" and two wing flaps (never scary: low level, short)
//   chimes    glassy chimes, like stars twinkling
// All are normalised below full scale so nothing is louder than the narration.

function sfxPcm(secs,fill,level){
  const n=Math.round(secs*SR),buf=new Float32Array(n);fill(buf,n);
  let peak=1e-6;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(buf[i]));
  const pcm=new Int16Array(n),g=(level||22000)/peak;for(let i=0;i<n;i++)pcm[i]=Math.round(buf[i]*g);
  return wavFile(pcm,SR);
}
const bell=(buf,n,t0,f,amp,decay)=>{const s0=Math.round(t0*SR);
  for(let i=0;i<SR*1.2&&s0+i<n;i++){const t=i/SR,e=Math.exp(-t*(decay||4))*Math.min(1,t*600);
    buf[s0+i]+=amp*e*(Math.sin(6.283*f*t)+.4*Math.sin(6.283*f*2.76*t)*Math.exp(-t*6)+.2*Math.sin(6.283*f*5.4*t)*Math.exp(-t*9))}};

function whoosh(){
  return sfxPcm(1.6,(buf,n)=>{const r=rng(11);let lp=0,bp=0;const L=Math.round(SR*.9);
    for(let i=0;i<L;i++){const u=i/L,fc=600+3400*Math.sin(u*Math.PI*.9),a=2*Math.sin(Math.PI*fc/SR);   // a swept band-pass
      const x=r()*2-1;lp+=a*bp;bp+=a*(x-lp-.7*bp);buf[i]+=bp*Math.sin(u*Math.PI)*.9}
    [88,92,95,100,104].forEach((m,k)=>bell(buf,n,.78+k*.07,440*Math.pow(2,(m-69)/12),.35,5))},20000);
}
function fireworks(){
  return sfxPcm(2.2,(buf,n)=>{const r=rng(23);let ph=0;const W=Math.round(SR*.7);
    for(let i=0;i<W;i++){const u=i/W;ph+=6.283*(900+1600*u)/SR;buf[i]+=.25*Math.sin(ph)*Math.min(1,u*8)*(1-u*.3)}   // the whistle
    let lp=0;const B=Math.round(SR*.75);for(let i=0;i<SR*.8&&B+i<n;i++){const t=i/SR;lp+=.08*((r()*2-1)-lp);              // the boom
      buf[B+i]+=1.6*lp*Math.exp(-t*5)+.5*Math.sin(6.283*55*t)*Math.exp(-t*7)}
    for(let k=0;k<26;k++){const s0=Math.round(SR*(1.0+r()*1.0)),len=Math.round(SR*(.004+r()*.01)),amp=.35*(1-k/40);   // crackles
      for(let i=0;i<len&&s0+i<n;i++)buf[s0+i]+=amp*(r()*2-1)*(1-i/len)}},21000);
}
function roar(){
  return sfxPcm(1.5,(buf,n)=>{const r=rng(31);let ph=0;const s0=Math.round(SR*.05),L=Math.round(SR*.62);
    for(let i=0;i<L;i++){const u=i/L,f0=170+90*Math.sin(Math.min(1,u*1.3)*Math.PI)-40*u;ph+=6.283*f0/SR;
      let v=0;for(let h=1;h<=9;h++)v+=Math.sin(ph*h)*(1/(1+Math.pow((h*f0-700)/450,2))+.2)/h;   // a growly "rawr", vowel near "ah"
      const grit=1+.35*Math.sin(6.283*28*i/SR),env=Math.min(1,u*9)*Math.pow(1-u,.6);buf[s0+i]+=env*grit*(v*.6+(r()*2-1)*.08)}
    for(const t0 of[.85,1.12]){let lp=0;const s1=Math.round(SR*t0);                                // two wing flaps
      for(let i=0;i<SR*.16&&s1+i<n;i++){lp+=.05*((r()*2-1)-lp);buf[s1+i]+=.9*lp*Math.sin(Math.PI*i/(SR*.16))}}},18000);
}
function chimes(){
  return sfxPcm(2.0,(buf,n)=>{const r=rng(41),notes=[84,88,91,96,93,89,86,91];
    notes.forEach((m,k)=>bell(buf,n,.05+k*.17+r()*.04,440*Math.pow(2,(m-69)/12),.3+.15*r(),3.2))},19000);
}
// The hunt's in-between taps (CONTRACTS §2c): a soft glassy "tink", higher on the second tap.
function tink(step){
  return sfxPcm(.35,(buf,n)=>{const base=step===2?91:86;bell(buf,n,.005,440*Math.pow(2,(base-69)/12),.6,9);
    bell(buf,n,.06,440*Math.pow(2,(base+7-69)/12),.3,11)},step===2?15000:13000);
}
const SFX={whoosh:whoosh,fireworks:fireworks,roar:roar,chimes:chimes};
const SFX_BYTES={whoosh:51244,fireworks:70444,roar:48044,chimes:64044};

// Everyday magic (CONTRACTS §2d): short shared sounds for wisps, shakes and secret spots.
function popSnd(){return sfxPcm(.3,(buf,n)=>{bell(buf,n,0,1760,.5,14);bell(buf,n,.03,2637,.3,16)},12000)}
function swirlSnd(){return sfxPcm(.9,(buf,n)=>{const r=rng(53);let lp=0,bp=0;
  for(let i=0;i<n;i++){const u=i/n,fc=900+2600*u,a=2*Math.sin(Math.PI*fc/SR),x=r()*2-1;lp+=a*bp;bp+=a*(x-lp-.6*bp);buf[i]+=bp*Math.sin(u*Math.PI)*.8}
  [93,97,100,105].forEach((m,k)=>bell(buf,n,.35+k*.09,440*Math.pow(2,(m-69)/12),.25,7))},14000)}
function bubblesSnd(){return sfxPcm(.6,(buf,n)=>{const r=rng(61);for(let k=0;k<7;k++){const t0=k*.07+r()*.03,f0=500+r()*500,s0=Math.round(t0*SR),L=Math.round(SR*.06);let ph=0;
  for(let i=0;i<L&&s0+i<n;i++){const u=i/L;ph+=6.283*f0*(1+u*1.6)/SR;buf[s0+i]+=Math.sin(ph)*Math.sin(Math.PI*u)*.6}}},12000)}
function shingSnd(){return sfxPcm(.55,(buf,n)=>{[96,100,103,108].forEach((m,k)=>bell(buf,n,k*.04,440*Math.pow(2,(m-69)/12),.35,8))},13000)}
const MAGIC_SND={pop:popSnd,swirl:swirlSnd,bubbles:bubblesSnd,shing:shingSnd};

// ---- 33-sounds-animals.js
// Animal calls (16 kHz mono WAV, deterministic), one per kind of animal: `sound: <name>` on a surprise.
// Nobody has heard a dinosaur, so each is built from what its living relatives and its body suggest: deep
// closed-mouth booms for the giants (as crocodiles and big birds make), a hollow horn for a crested head,
// squawks and chirps for the small feathered ones, whistles and clicks for swimmers. Never scary: low level, short.
// WHY harmonics through a resonance: the charm's speaker has no bass, so "big" is a low pitch heard through its
// overtones near 400 to 800 Hz, plus a slow roughness; "small" is a high pitch with a high, wide resonance.
// A segment: t0 and len (seconds), f [start, middle, end] Hz, fm and bw (the resonance and its width), grit and gd
// (roughness Hz and depth), vib and vd (vibrato), noise (0-1 breath), nlp (how bright the breath), att, dec, amp.
function callSeg(buf,n,r,o){const s0=Math.round(o.t0*SR),L=Math.round(o.len*SR),nz=o.noise||0;let ph=0,lp=0;
  for(let i=0;i<L&&s0+i<n;i++){const u=i/L,t=i/SR;
    const f0=(u<.5?o.f[0]+(o.f[1]-o.f[0])*u*2:o.f[1]+(o.f[2]-o.f[1])*(u-.5)*2)*(1+(o.vd||0)*Math.sin(6.283*(o.vib||0)*t));
    ph+=6.283*f0/SR;let v=0;const H=Math.max(1,Math.min(24,Math.floor(7000/f0)));
    for(let h=1;h<=H;h++)v+=Math.sin(ph*h)*(1/(1+Math.pow((h*f0-o.fm)/(o.bw||400),2))+.1)/Math.sqrt(h);
    lp+=(o.nlp||.2)*((r()*2-1)-lp);
    const grit=1+(o.gd||0)*Math.sin(6.283*(o.grit||0)*t),env=Math.min(1,u/(o.att||.08))*Math.pow(1-u,o.dec||.5);
    buf[s0+i]+=(o.amp||1)*env*grit*(v*(1-nz)*.5+lp*nz*2.5)}}
const callBubbles=(buf,n,r,t0,k)=>{for(let j=0;j<k;j++){const s0=Math.round((t0+j*.08+r()*.03)*SR),L=Math.round(SR*.06),f0=420+r()*520;let ph=0;
  for(let i=0;i<L&&s0+i<n;i++){const u=i/L;ph+=6.283*f0*(1+u*1.6)/SR;buf[s0+i]+=.35*Math.sin(ph)*Math.sin(Math.PI*u)}}};
const callClicks=(buf,n,r,t0,k)=>{for(let j=0;j<k;j++){const s0=Math.round((t0+j*.045)*SR),L=Math.round(SR*.004);
  for(let i=0;i<L&&s0+i<n;i++)buf[s0+i]+=.7*(r()*2-1)*(1-i/L)}};
// [seconds, seed, segments, extra(buf, n, r)]
const CALLS={
  rex:[1.3,101,[{t0:.04,len:1.15,f:[72,96,54],fm:520,bw:380,grit:26,gd:.5,noise:.18,nlp:.25,att:.12,dec:.7}]],
  threehorn:[1.2,102,[{t0:0,len:.14,f:[200,200,200],fm:900,noise:.9,nlp:.5,amp:.5,att:.2},{t0:.2,len:.95,f:[112,152,98],fm:650,bw:300,grit:18,gd:.25,noise:.08,att:.15,dec:.6}]],
  plates:[1.35,103,[{t0:.03,len:1.25,f:[86,102,70],fm:450,bw:250,grit:14,gd:.3,noise:.1,att:.25,dec:.5}]],
  longneck:[1.7,104,[{t0:.03,len:1.6,f:[92,164,118],fm:420,bw:220,vib:5,vd:.03,noise:.05,att:.3,dec:.4}]],
  armour:[1.0,105,[{t0:.02,len:.3,f:[124,112,90],fm:500,bw:300,grit:30,gd:.4,noise:.15,dec:.6},{t0:.42,len:.48,f:[116,104,80],fm:480,bw:300,grit:30,gd:.45,noise:.15,dec:.6}]],
  crest:[1.6,106,[{t0:.02,len:.55,f:[196,196,190],fm:600,bw:500,vib:6,vd:.01,noise:.03,att:.06,dec:.3},{t0:.62,len:.9,f:[147,147,139],fm:520,bw:500,vib:6,vd:.012,noise:.03,att:.06,dec:.35}]],
  bonehead:[.8,107,[{t0:0,len:.12,f:[220,220,220],fm:1000,noise:.9,nlp:.6,amp:.5,att:.2},{t0:.2,len:.4,f:[164,184,120],fm:700,bw:350,grit:35,gd:.4,noise:.1,dec:.6}]],
  raptor:[1.05,108,[{t0:.02,len:.25,f:[700,1100,620],fm:2200,bw:900,grit:60,gd:.5,noise:.15},{t0:.33,len:.22,f:[760,1150,650],fm:2300,bw:900,grit:60,gd:.5,noise:.15},{t0:.62,len:.36,f:[820,1300,500],fm:2200,bw:900,grit:55,gd:.5,noise:.15}]],
  sailback:[1.25,109,[{t0:.03,len:1.15,f:[76,86,60],fm:480,bw:300,grit:22,gd:.6,noise:.4,nlp:.5,att:.2,dec:.5}]],
  compy:[.75,110,[0,.12,.22,.42,.52].map((t0,k)=>({t0:t0+.02,len:.075,f:[2200+k*90,3000+k*60,2400],fm:3000,bw:1500,noise:.02,att:.15,dec:.4}))],
  flyer:[1.1,111,[{t0:.02,len:.5,f:[900,1400,1000],fm:2600,bw:1200,grit:45,gd:.5,noise:.2},{t0:.6,len:.42,f:[1000,1320,800],fm:2500,bw:1200,grit:45,gd:.5,noise:.2}]],
  sealizard:[1.3,112,[{t0:.03,len:1.0,f:[62,82,50],fm:350,bw:220,grit:12,gd:.4,noise:.1,att:.3,dec:.5}],(b,n,r)=>callBubbles(b,n,r,.7,6)],
  seaneck:[1.6,113,[{t0:.03,len:1.45,f:[220,440,300],fm:900,bw:400,vib:4,vd:.02,noise:.02,att:.3,dec:.4}]],
  mother:[1.3,114,[{t0:.02,len:.5,f:[260,300,240],fm:700,bw:300,vib:7,vd:.02,noise:.03,att:.2},{t0:.6,len:.62,f:[240,282,220],fm:680,bw:300,vib:7,vd:.02,noise:.03,att:.2}]],
  hatchling:[.85,115,[{t0:.02,len:.14,f:[1200,1700,1400],fm:2400,bw:900,noise:.03,att:.15},{t0:.22,len:.18,f:[1300,1900,1500],fm:2500,bw:900,noise:.03,att:.15},{t0:.5,len:.26,f:[1100,1800,1200],fm:2400,bw:900,noise:.03,att:.15}]],
  youngster:[.95,116,[{t0:.02,len:.5,f:[320,420,280],fm:1200,bw:600,grit:40,gd:.4,noise:.1},{t0:.62,len:.22,f:[700,1000,800],fm:2000,bw:800,noise:.05}]],
  bigpurr:[1.45,117,[{t0:.03,len:1.35,f:[60,70,55],fm:420,bw:300,grit:24,gd:.75,noise:.12,att:.2,dec:.3}]],
  bull:[1.15,118,[{t0:0,len:.13,f:[210,210,210],fm:950,noise:.9,nlp:.55,amp:.5,att:.2},{t0:.2,len:.9,f:[132,172,110],fm:750,bw:350,grit:24,gd:.45,noise:.12,att:.1,dec:.6}]],
  fishlizard:[1.05,119,[{t0:.36,len:.6,f:[2500,4200,3000],fm:3500,bw:2000,att:.15,dec:.4,amp:.8}],(b,n,r)=>callClicks(b,n,r,.02,7)],
  seaturtle:[1.0,120,[{t0:.02,len:.5,f:[142,152,110],fm:500,bw:300,noise:.2,att:.2,dec:.5}],(b,n,r)=>callBubbles(b,n,r,.5,5)],
  // Two quick bright yips: the ball game's catch (34-sfx-steps).
  yip:[.75,122,[{t0:.03,len:.13,f:[520,780,560],fm:1500,bw:700,noise:.05,att:.1,dec:.5},{t0:.27,len:.17,f:[560,840,540],fm:1600,bw:700,noise:.05,att:.1,dec:.5}]],
  hoot:[1.25,123,[{t0:.03,len:.4,f:[345,352,322],fm:620,bw:300,vib:5,vd:.01,noise:.02,att:.2,dec:.5},{t0:.56,len:.58,f:[332,346,300],fm:600,bw:300,vib:5,vd:.01,noise:.02,att:.2,dec:.5}]],
  calf:[.75,121,[{t0:.02,len:.62,f:[380,520,360],fm:1100,bw:500,vib:8,vd:.02,noise:.04,att:.1,dec:.5}]],
};
for(const k of Object.keys(CALLS)){const[secs,seed,segs,extra]=CALLS[k];
  // WHY the squash: a rough low call is all peaks, so at a safe peak level it was half as loud as the chimes.
  SFX[k]=()=>sfxPcm(secs,(buf,n)=>{const r=rng(seed);for(const s of segs)callSeg(buf,n,r,s);if(extra)extra(buf,n,r);
    let pk=1e-6;for(let i=0;i<n;i++)pk=Math.max(pk,Math.abs(buf[i]));for(let i=0;i<n;i++)buf[i]=Math.tanh(2.4*buf[i]/pk)},17500);
  SFX_BYTES[k]=44+2*Math.round(secs*SR)}
// The elf, glad: sleigh bells in two shakes. The format's older name for the companion's own sound is "yip".
SFX.yip=()=>sfxPcm(.75,(buf,n)=>{for(const[t0,a]of[[.02,.7],[.07,.5],[.13,.4],[.3,1],[.36,.6],[.43,.45]])for(const[f,k]of[[2093,1],[2637,.7],[3520,.5],[4435,.3]])bell(buf,n,t0,f*(1+t0*.02),a*k,.09)},17000);

// ---- 34-music.js
// Background music (CONTRACTS §2b): seamless loops, celesta + music box over a soft pad, a little shimmer.
//   home   Silent Night (Gruber, 1818)             gentle, the default
//   merry  Deck the Halls (Welsh traditional)       cheery: the lane, the kitchen, the train, the hearth
//   bells  the Shchedryk ostinato (Leontovych, 1914; "Carol of the Bells")   the banner
//   mystic an original slow minor piece             dark scenes: the cave, the longest night, the tower, the woods
//   magic  an original celesta waltz in E minor     the banner, the home world, the places, and every chapter
//          before carols_from (default Dec 13): wonder first, carols as Christmas comes
//   harvest an original sunny folk tune in G       asked for by name (music: harvest): the farm, harvest days
//   lullaby an original cradle waltz in F, 12 s     asked for by name: small sleepy friends (the owlet, the snail, the pup's trick)
//   bounce  an original hopping tune in C, 12.8 s   asked for by name: bouncy friends (the frog, the spoons, the conekins)
// All public domain or original. Rendered at 16 kHz, note tails wrapped round so the loop has no seam,
// mastered quiet (peak ~6000): the charm plays it under the narration and ducks it further.

const MUSIC_LEVEL=6000;
function loopRender(secs,fill){
  const n=Math.round(secs*SR),buf=new Float32Array(n);fill(buf,n);
  let peak=1e-6;for(let i=0;i<n;i++)peak=Math.max(peak,Math.abs(buf[i]));
  const pcm=new Int16Array(n),g=MUSIC_LEVEL/peak;for(let i=0;i<n;i++)pcm[i]=Math.round(buf[i]*g);return pcm;
}
const hz=m=>440*Math.pow(2,(m-69)/12);
// A struck tone (celesta / music box) written round the loop: i wraps at n.
function strike(buf,n,t0,midi,amp,decay){const f=hz(midi),s0=Math.round(t0*SR),len=Math.round(SR*Math.min(3,5/decay));
  for(let i=0;i<len;i++){const t=i/SR,e=Math.exp(-t*decay)*Math.min(1,t*500);
    buf[(s0+i)%n]+=amp*e*(Math.sin(6.283*f*t)+.3*Math.sin(6.283*f*2*t)*Math.exp(-t*3)+.12*Math.sin(6.283*f*4.07*t)*Math.exp(-t*8))}}
// A pad chord: slow swell and fade, three detuned sines per note.
function pad(buf,n,t0,dur,midis,amp){const s0=Math.round(t0*SR),len=Math.round(dur*SR),att=Math.min(len/3,SR*.8);
  for(const m of midis){const f=hz(m);for(let i=0;i<len+SR*.6;i++){const t=i/SR,e=(i<att?i/att:1)*(i>len?Math.max(0,1-(i-len)/(SR*.6)):1);
    buf[(s0+i)%n]+=amp*e*(Math.sin(6.283*f*t)+.5*Math.sin(6.283*f*1.003*t)+.5*Math.sin(6.283*f*.997*t))/2}}}
// Sleigh-bell shimmer: tiny high noise grains (deterministic).
function shimmer(buf,n,count,amp,seed){const r=rng(seed);for(let k=0;k<count;k++){const s0=Math.floor(r()*n),len=Math.round(SR*.03);let a=0,b=0;
  for(let i=0;i<len;i++){const x=r()*2-1;a=.6*a+.4*x;b=x-a;buf[(s0+i)%n]+=amp*b*Math.exp(-i/(SR*.008))}}}

// A melody as [midi, length in beats]; chords as [[midis], beats]. beat = seconds per beat.
function song(secs,beat,melody,chords,o){
  return loopRender(secs,(buf,n)=>{let t=0;
    for(const[m,b]of melody){if(m)strike(buf,n,t,m+(o.up||0),.5,o.decay||2.2);t+=b*beat}
    t=0;for(const[ch,b]of chords){pad(buf,n,t,b*beat,ch,.09);if(o.bass)strike(buf,n,t,ch[0]-12,.22,1.4);t+=b*beat}
    if(o.arp){t=0;for(const[ch,b]of chords){for(let k=0;k<b*2;k++)strike(buf,n,t+k*beat/2,ch[k%ch.length]+12,.12,3);t+=b*beat}}
    shimmer(buf,n,o.shimmer||12,.05,5)});
}
const C=[48,52,55],F=[53,57,60],G7=[43,53,59],G=[55,59,62],Cg=[48,55,64],D=[50,54,57],Em=[52,55,59],Am=[45,52,57],B=[47,51,54],Gm=[43,50,55],Eb=[51,55,58];

function trackHome(){       // Silent Night in C, 6/8: eighth = 0.25 s, 12 phrases of 12 eighths = 36 s
  const M=[[67,3],[69,1],[67,2],[64,6],[67,3],[69,1],[67,2],[64,6],[74,4],[74,2],[71,6],[72,4],[72,2],[67,6],
    [69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],[69,4],[69,2],[72,3],[71,1],[69,2],[67,3],[69,1],[67,2],[64,6],
    [74,4],[74,2],[77,3],[74,1],[71,2],[72,6],[76,6],[72,3],[67,1],[64,2],[67,3],[65,1],[62,2],[60,12]];
  const H=[[C,12],[C,12],[G7,12],[C,12],[F,12],[C,12],[F,12],[C,12],[G7,12],[C,12],[G7,12],[C,12]];
  return song(36,.25,M,H,{up:12,decay:1.8,bass:true,shimmer:10});
}
function trackMerry(){      // Deck the Halls in G, 4/4: beat = 0.42 s, 16 bars ≈ 26.9 s, played twice in the loop
  const P=[[74,1.5],[72,.5],[71,1],[69,1],[67,1],[69,1],[71,1],[67,1],[69,.5],[71,.5],[72,.5],[69,.5],[71,1.5],[69,.5],[67,1],[66,1],[67,4]];
  const M=[...P,...P,...P,...P].slice(0),H=[];for(let k=0;k<4;k++)H.push([G,2],[[48,52,55],2],[G,2],[D,2]);
  return song(4*12*.42,.42,M,H,{up:0,decay:2.6,bass:true,shimmer:24});
}
function trackBells(){      // Carol of the Bells ostinato in G minor, 3/4: beat = 0.4 s, 32 bars = 38.4 s
  const fig=[[70,1],[69,.5],[70,.5],[67,1]],M=[];for(let k=0;k<24;k++)M.push(...fig);   // 24 bars = 28.8 s
  const H=[];for(let k=0;k<6;k++)H.push([Gm,3],[Gm,3],[Eb,3],[[50,54,57],3]);
  return song(24*3*.4,.4,M,H,{up:12,decay:2.4,shimmer:24});
}
function trackMystic(){     // original: slow minor arpeggios over a pad, Em C Am B, 8 bars of 4 s = 32 s
  const H=[[Em,6],[[48,52,55],6],[Am,6],[B,6],[Em,6],[[48,52,55],6],[Am,6],[[47,50,54],6]],M=[];
  for(const[c]of H)for(let k=0;k<6;k++)M.push([c[[0,1,2,1,2,0][k]]+24,1]);
  return song(32,4/6,M,H,{up:0,decay:1.4,shimmer:8});
}
function trackMagic(){      // original: a celesta waltz in E minor (harmonic minor: the D# is the magic), 3/4, beat 0.42 s
  // 8 bars of melody over Em Am B7 Em C Am B7 Em, played three times with the arpeggio rising each time: 24 bars = 30.2 s.
  const A=[[76,1],[71,1],[67,1],[69,1],[72,1],[76,1],[75,2],[71,1],[76,3],
           [79,1],[78,1],[76,1],[72,2],[71,1],[69,1],[66,1],[63,1],[64,3]];
  const B=[[83,1],[79,1],[76,1],[81,1],[76,1],[72,1],[78,1],[75,1],[71,1],[79,2],[76,1],
           [84,1],[79,1],[76,1],[81,2],[76,1],[78,1],[75,1],[71,1],[76,3]];
  const M=[...A,...B,...A],ch=[Em,Am,[47,51,57],Em,[48,52,55],Am,[47,51,57],Em],H=[];
  for(let r=0;r<3;r++)for(const c of ch)H.push([c,3]);
  return song(24*3*.42,.42,M,H,{up:0,decay:1.6,arp:true,shimmer:36});
}
function trackHarvest(){    // original: a sunny pentatonic folk tune in G for the farm and harvest days, 4/4, beat 0.42 s, 16 bars = 26.9 s
  const A=[[67,1],[71,1],[74,1],[71,1],[76,1],[74,1],[71,2],[69,1],[71,1],[74,1],[69,1],[67,2],[62,2]];
  const B=[[74,1],[76,1],[79,1],[76,1],[74,1],[71,1],[69,2],[71,1],[74,1],[71,1],[69,1],[67,3],[0,1]];
  const B2=[[79,1],[76,1],[74,1],[76,1],[74,1],[71,1],[69,2],[71,1],[69,1],[67,1],[64,1],[67,4]];
  const M=[...A,...B,...A,...B2],H=[];
  for(const row of [[G,C,D,G],[Em,C,D,G],[G,C,D,G],[Em,C,D,G]])for(const c of row)H.push([c,4]);
  return song(16*4*.42,.42,M,H,{up:0,decay:2.2,bass:true,arp:true,shimmer:14});
}
function trackLullaby(){    // original: a cradle waltz in F for small sleepy friends, 3/4, beat 0.5 s, 8 bars = 12 s
  const M=[[69,1],[72,1],[74,1],[72,2],[69,1],[67,1],[70,1],[69,1],[65,3],[74,1],[72,1],[69,1],[70,1],[74,1],[72,1],[69,1],[67,1],[65,1],[67,2],[0,1]];
  const Bb=[46,53,58],Dm=[50,53,57],H=[[F,3],[C,3],[Bb,3],[F,3],[Dm,3],[Bb,3],[C,3],[C,3]];
  return song(12,.5,M,H,{up:12,decay:1.5,bass:true,shimmer:5});
}
function trackBounce(){     // original: a hopping tune in C for bouncy friends, 4/4, beat 0.4 s, 8 bars = 12.8 s; short plucks, rests that hop
  const M=[[72,.5],[0,.5],[76,.5],[79,.5],[81,1],[79,1],[77,.5],[76,.5],[74,1],[76,1],[0,1],[74,.5],[0,.5],[77,.5],[81,.5],[79,1],[76,1],[74,1],[72,1],[67,2],
    [76,.5],[79,.5],[84,1],[81,.5],[79,.5],[76,1],[77,.5],[81,.5],[79,1],[74,2],[76,.5],[74,.5],[72,1],[74,.5],[76,.5],[79,1],[72,1],[0,1],[67,1],[0,1]];
  const H=[[C,4],[G,4],[F,4],[G,4],[C,4],[G,4],[C,4],[G7,4]];
  return song(12.8,.4,M,H,{up:0,decay:3.4,bass:true,shimmer:10});
}
const MUSIC={lullaby:trackLullaby,bounce:trackBounce,harvest:trackHarvest,home:trackHome,merry:trackMerry,bells:trackBells,mystic:trackMystic,magic:trackMagic};
const MUSIC_BYTES={lullaby:96008,bounce:102408,harvest:215048,home:288008,merry:161288,bells:230408,mystic:256008,magic:241928};   // SPA: 8 + samples/2
// The default track for a scene (CONTRACTS §2b). xmas: the chapter opens on or after carols_from.
// The banner, the home world and early chapters are gentle magic; carols only as Christmas comes.
function musicFor(scene,xmas){
  if(/^(cave|longnight|owlery|stable|tower|knight|forest)$/.test(scene))return"mystic";
  if(!xmas)return"magic";
  if(scene==="eve")return"bells";
  if(/^(lane|kitchen|ginger|platform|hearth|choir|bells)$/.test(scene))return"merry";
  return"home";
}

// ---- 34-sfx-steps.js
// Real noises for the steps of a job (CONTRACTS §2v `step_fx`), so the voice never has to say "crunch".
//   crunch  a biscuit bitten: three crackly bites, each a little softer
//   pant    a happy pup panting: quick breathy puffs, in and out
//   whisk   a spoon round a bowl: three swishes and a wooden tick each turn
//   cut     a cutter pressed into dough, then a soft pop as the cookie lifts out
//   fetch   a ball thrown (a whoosh), two bounces, then two happy yips: the catch
//   ding    the oven timer
//   purr    a pup's happy rumble when his ears are rubbed: two soft hums, the second a sigh (never a bark)
// Each is also a plain `sound:` for a surprise. Deterministic, like 33-sfx.js.
const STEP_FX=["crunch","pant","whisk","cut","fetch","ding","purr"];
const bpNoise=(buf,s0,L,n,r,fc,q,amp,env)=>{let lp=0,bp=0;const a=2*Math.sin(Math.PI*fc/SR);
  for(let i=0;i<L&&s0+i<n;i++){const x=r()*2-1;lp+=a*bp;bp+=a*(x-lp-q*bp);buf[s0+i]+=amp*bp*env(i/L)}};
function crunchSnd(){return sfxPcm(.8,(buf,n)=>{const r=rng(71);
  for(let b=0;b<3;b++){const t0=.02+b*.24,L=Math.round(SR*.13);
    bpNoise(buf,Math.round(t0*SR),L,n,r,2200-b*250,.9,.9*(1-b*.18),u=>Math.min(1,u*30)*Math.pow(1-u,2));   // the bite
    for(let k=0;k<22;k++){const s0=Math.round((t0+r()*.12)*SR),len=Math.round(SR*(.002+r()*.005)),amp=(.12+r()*.16)*(1-b*.18);   // crumbs cracking
      for(let i=0;i<len&&s0+i<n;i++)buf[s0+i]+=amp*(r()*2-1)*(1-i/len)}}},17000)}
function pantSnd(){return sfxPcm(1.1,(buf,n)=>{const r=rng(83);
  for(let k=0;k<6;k++){const out=k%2===0,L=Math.round(SR*(out?.09:.07));
    bpNoise(buf,Math.round((.02+k*.17)*SR),L,n,r,out?1300:1700,.7,out?.8:.45,u=>Math.sin(Math.PI*u)*Math.min(1,u*8))}},14000)}
function whiskSnd(){return sfxPcm(1.3,(buf,n)=>{const r=rng(89);
  for(let k=0;k<3;k++){const t0=.03+k*.4;bpNoise(buf,Math.round(t0*SR),Math.round(SR*.34),n,r,900+k*120,.5,.6,u=>Math.sin(Math.PI*u));
    bell(buf,n,t0+.3,1250,.25,22)}},14000)}
function cutSnd(){return sfxPcm(.55,(buf,n)=>{const r=rng(97);
  for(let i=0;i<SR*.12;i++){const t=i/SR;buf[i]+=.8*Math.sin(6.283*150*t)*Math.exp(-t*38)}   // the press
  bpNoise(buf,0,Math.round(SR*.05),n,r,600,.8,.5,u=>1-u);
  const s0=Math.round(SR*.22);let ph=0;for(let i=0;i<SR*.09&&s0+i<n;i++){const u=i/(SR*.09);ph+=6.283*(420+900*u)/SR;buf[s0+i]+=.55*Math.sin(ph)*Math.sin(Math.PI*u)}},14000)}   // the pop
function fetchSnd(){return sfxPcm(1.7,(buf,n)=>{const r=rng(101);
  bpNoise(buf,0,Math.round(SR*.38),n,r,1400,.55,.7,u=>Math.sin(Math.PI*u));                        // the throw
  for(const[t0,a]of[[.55,.8],[.82,.45]]){let ph=0;const s0=Math.round(t0*SR);                     // the bounces
    for(let i=0;i<SR*.16&&s0+i<n;i++){const t=i/SR;ph+=6.283*(260-500*t)/SR;buf[s0+i]+=a*Math.sin(ph)*Math.exp(-t*24)}}
  for(const s of CALLS.yip[2])callSeg(buf,n,r,Object.assign({},s,{t0:s.t0+1.02}))},18000)}         // caught: yip yip
function dingSnd(){return sfxPcm(1.6,(buf,n)=>{bell(buf,n,.01,1568,.8,2.4);bell(buf,n,.012,3136,.18,4)},17000)}
function purrSnd(){return sfxPcm(1.3,(buf,n)=>{const r=rng(107);
  for(const[t0,len,f0,f1,amp]of[[.02,.62,150,128,1],[.7,.55,128,104,.7]]){const s0=Math.round(t0*SR),L=Math.round(len*SR);let ph=0;
    for(let i=0;i<L&&s0+i<n;i++){const u=i/L,f=f0+(f1-f0)*u;ph+=6.283*f/SR;
      const rumble=.55+.45*Math.sin(6.283*24*i/SR),env=Math.sin(Math.PI*Math.min(1,u*1.15))*amp;   // a 24 Hz throb, soft in and out
      buf[s0+i]+=env*rumble*(Math.sin(ph)+.5*Math.sin(2*ph)+.25*Math.sin(3*ph)+.12*Math.sin(4*ph))}
    bpNoise(buf,s0,L,n,r,700,.6,.18*amp,u=>Math.sin(Math.PI*u))}},12000)}   // a little breath in it
Object.assign(SFX,{purr:purrSnd,crunch:crunchSnd,pant:pantSnd,whisk:whiskSnd,cut:cutSnd,fetch:fetchSnd,ding:dingSnd});
Object.assign(SFX_BYTES,{purr:44+2*Math.round(1.3*SR),crunch:44+2*Math.round(.8*SR),pant:44+2*Math.round(1.1*SR),whisk:44+2*Math.round(1.3*SR),cut:44+2*Math.round(.55*SR),fetch:44+2*Math.round(1.7*SR),ding:44+2*Math.round(1.6*SR)});

// ---- 35-spots.js
// Secret spots (CONTRACTS §2d): extra taps in a scene that play a little spell. [x, y, fx] in the 240-px space.
const SPOT_FX=["sparkle","bubbles","snow","notes","hearts","stars"];
const SPOT_SOUND={sparkle:"shing",stars:"shing",bubbles:"bubbles",snow:"swirl",notes:"shing",hearts:"pop"};
const SCENE_SPOTS={
  moonmoth:[[50,60,"stars"],[190,100,"sparkle"],[60,120,"snow"]],hatch:[[60,60,"sparkle"],[180,110,"stars"],[40,120,"hearts"]],
  papersprite:[[60,48,"notes"],[180,60,"sparkle"],[200,120,"hearts"]],snowbunnies:[[40,100,"snow"],[200,100,"hearts"],[180,50,"sparkle"]],
  glowfish:[[50,118,"bubbles"],[190,118,"bubbles"],[180,50,"stars"]],puffling:[[50,60,"sparkle"],[190,110,"hearts"],[60,120,"stars"]],
  bellfairies:[[50,110,"notes"],[190,110,"notes"],[180,50,"sparkle"]],starwhale:[[40,40,"stars"],[200,110,"sparkle"],[60,120,"hearts"]],
  window:[[120,70,"snow"],[60,120,"sparkle"]],hearth:[[120,118,"stars"],[60,60,"sparkle"]],library:[[60,48,"notes"],[180,78,"sparkle"]],
  owlery:[[70,100,"hearts"],[150,96,"notes"]],stable:[[70,100,"hearts"],[150,96,"notes"]],snowman:[[121,94,"snow"],[180,60,"sparkle"]],boots:[[92,100,"sparkle"],[180,60,"snow"]],
  lake:[[70,130,"bubbles"],[180,60,"snow"]],cauldron:[[120,108,"bubbles"],[60,60,"sparkle"]],rose:[[120,74,"hearts"],[50,60,"sparkle"]],
  stairs:[[90,110,"stars"],[170,70,"sparkle"]],ginger:[[96,103,"hearts"],[120,60,"sparkle"]],bells:[[138,80,"notes"],[60,40,"sparkle"]],
  lumpkins:[[72,128,"hearts"],[168,128,"bubbles"]],cave:[[70,100,"sparkle"],[150,40,"stars"]],choir:[[70,64,"notes"],[170,56,"notes"]],
  knight:[[102,62,"sparkle"],[180,100,"stars"]],forest:[[60,100,"snow"],[160,80,"sparkle"]],parcel:[[120,116,"hearts"],[60,70,"sparkle"]],
  clock:[[120,82,"stars"],[90,130,"sparkle"]],fountain:[[120,100,"bubbles"],[180,60,"snow"]],longnight:[[60,50,"stars"],[150,40,"sparkle"]],
  tree:[[120,40,"stars"],[100,90,"sparkle"]],friend:[[100,90,"hearts"],[190,60,"sparkle"]],eve:[[120,40,"stars"],[60,110,"sparkle"]],
  lane:[[50,105,"sparkle"],[190,105,"hearts"]],platform:[[37,90,"sparkle"],[140,110,"stars"]],letter:[[120,40,"sparkle"],[60,80,"hearts"]],
  owlet:[[50,60,"stars"],[190,60,"sparkle"],[196,128,"hearts"]],pixie:[[60,60,"sparkle"],[92,110,"stars"],[200,70,"hearts"]],
  honeyfrog:[[120,108,"bubbles"],[60,60,"sparkle"],[60,120,"hearts"]],gardensnail:[[120,74,"hearts"],[186,60,"snow"],[180,120,"sparkle"]],
  spoons:[[143,103,"hearts"],[120,60,"sparkle"],[190,120,"notes"]],humbugs:[[40,70,"notes"],[200,70,"notes"],[190,124,"stars"]],
  pony:[[102,62,"sparkle"],[60,120,"hearts"],[120,124,"stars"]],inkling:[[120,116,"hearts"],[180,60,"sparkle"],[190,112,"stars"]],
  cuckoo:[[120,82,"stars"],[90,130,"sparkle"],[50,70,"notes"]],
  hedgehog:[[186,44,"stars"],[120,60,"sparkle"],[170,120,"hearts"]],conekins:[[190,60,"stars"],[170,110,"sparkle"],[50,70,"hearts"]],
  tailtrick:[[60,60,"stars"],[60,120,"hearts"],[110,50,"sparkle"]],
  hall:[[120,118,"stars"],[60,60,"sparkle"]],tower:[[70,100,"hearts"],[150,96,"notes"]],kitchen:[[96,103,"hearts"],[120,60,"sparkle"]],
};
// A section's spots: its own `spots:` line, else the scene's defaults; never on the find point itself.
function spotsOf(sec,find){
  const raw=sec.spots||SCENE_SPOTS[sec.scene&&sec.scene.name]||[];
  return raw.filter(s=>!find||Math.hypot(s[0]-find.x,s[1]-find.y)>36).slice(0,4)
    .map(s=>({x:s[0],y:s[1],fx:s[2],sound:"/snd/"+SPOT_SOUND[s[2]]+".wav"}));
}
// Parse "[x, y, fx]; [x, y, fx]" (the story format).
function parseSpots(v){const out=[],re=/\[\s*(\d+)\s*,\s*(\d+)\s*,\s*([a-z]+)\s*\]/g;let m;
  while((m=re.exec(String(v))))out.push([+m[1],+m[2],m[3]]);return out}

// ---- 36-pack.js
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

// ---- 37-ui.js
/* The charm's own furniture, painted by the core (CONTRACTS §2i):
   /ui/band.jpg      the words band under every picture: deep plum velvet with a soft sheen and a gold braided rope
                     along its top, cut to the round screen (466 x 182, the screen's y 284-466). The charm writes the
                     words over it in ui.ink.
   /wait/vNN.spv     the countdown for N sleeps, full screen, one still frame: the workshop on a far hill, which comes
                     closer every day; snow in front, the elf by a wooden signpost, "until Door 1 opens!".
   /wait/sNN.jpg     the signboard for N sleeps; the charm draws it over the scene's board at countdown.sign_at. */
const BAND_H=466-BAND,SIGN=[290,206,100,82];                  // the signboard's place on the screen, in px
const UI_INK="#fbe9c3",UI_DOT="#f0c86e",UI_DIM="#8a6a3a";
// Where the words may go on the screen (px): below the rope and above the page dots (§2i). The charm centres its
// lines in this box and shrinks the line gap to fit, so no line ever touches the rope.
const UI_TEXT={top:298,bottom:408};
function bandImage(){
  const cv=canvas(PX,BAND_H),g=cv.getContext("2d");g.fillStyle="#000";g.fillRect(0,0,PX,BAND_H);
  g.save();g.beginPath();g.arc(233,233-BAND,233,0,7);g.clip();
  const v=g.createLinearGradient(0,0,0,BAND_H);v.addColorStop(0,"#4c1339");v.addColorStop(.55,"#330b29");v.addColorStop(1,"#1d0517");g.fillStyle=v;g.fillRect(0,0,PX,BAND_H);
  const sh=g.createRadialGradient(150,30,10,150,30,260);sh.addColorStop(0,"rgba(255,190,230,.13)");sh.addColorStop(1,"rgba(255,190,230,0)");g.fillStyle=sh;g.fillRect(0,0,PX,BAND_H);   // the velvet's sheen
  for(let k=0;k<4;k++){const y=40+k*34,f=g.createLinearGradient(0,y-12,0,y+12);f.addColorStop(0,"rgba(0,0,0,0)");f.addColorStop(.5,"rgba(0,0,0,.10)");f.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=f;g.fillRect(0,y-12,PX,24)}   // soft folds
  g.fillStyle="#7a5a22";g.fillRect(0,0,PX,8);                                                      // the braided gold rope, slim, at the very top
  for(let x=-6;x<PX+6;x+=7){g.save();g.translate(x,4);g.rotate(-.7);const r=g.createLinearGradient(0,-4,0,4);r.addColorStop(0,"#fff0b0");r.addColorStop(.5,"#f0c86e");r.addColorStop(1,"#a8782a");
    g.fillStyle=r;g.beginPath();g.ellipse(0,0,5.4,2.6,0,0,7);g.fill();g.restore()}
  g.fillStyle="rgba(240,200,110,.35)";g.fillRect(0,10,PX,1);
  g.restore();return cv;
}
// The signboard: wood planks, nails, a gold inset line, the number big, "sleeps" under it.
function drawBoard(g,x,y,w,h,n){
  const wd=g.createLinearGradient(0,y,0,y+h);wd.addColorStop(0,"#9a6a3c");wd.addColorStop(1,"#6b4223");g.fillStyle=wd;g.fillRect(x,y,w,h);
  g.strokeStyle="rgba(60,30,10,.45)";g.lineWidth=1.5;for(const k of[1,2]){g.beginPath();g.moveTo(x,y+h*k/3);g.lineTo(x+w,y+h*k/3);g.stroke()}
  g.strokeStyle="rgba(240,200,110,.8)";g.lineWidth=2;g.strokeRect(x+5,y+5,w-10,h-10);
  for(const[a,b]of[[x+8,y+8],[x+w-8,y+8],[x+8,y+h-8],[x+w-8,y+h-8]]){g.fillStyle="#3a2414";g.beginPath();g.arc(a,b,2,0,7);g.fill()}
  if(n==null)return;
  g.textAlign="center";g.textBaseline="alphabetic";g.font="700 "+Math.round(h*.56)+"px Georgia,'Times New Roman',serif";   // lettering scaled to the board
  g.lineWidth=4;g.strokeStyle="#3a2414";g.strokeText(String(n),x+w/2,y+h*.64);g.fillStyle="#fff1b0";g.fillText(String(n),x+w/2,y+h*.64);
  g.font="italic 600 "+Math.round(h*.17)+"px Georgia,'Times New Roman',serif";g.fillStyle="#fbe9c3";g.fillText(n===1?"sleep":"sleeps",x+w/2,y+h*.88);
}
function signImage(n){const cv=canvas(SIGN[2],SIGN[3]),g=cv.getContext("2d");drawBoard(g,0,0,SIGN[2],SIGN[3],n);return cv}
// n sleeps of max: the workshop grows from far (n = max) to near (n = 1), and its windows light up as the day gets close.
function countdownScene(g,t,phrase,n,max){
  const z=max>1?clamp(1-(n-1)/(max-1)):1,sc=.5+z*.85,cx=100+z*20,base=134+z*16;
  const day=homeDay();if(day)sky(g,ENV.hour);else{nightSky(g);stars(g,t,1,60)}
  g.fillStyle=day?"#cfdef2":"#26304f";g.beginPath();g.ellipse(cx,150-z*6,150+z*60,30+z*18,0,0,7);g.fill();             // the far hill, rising as it nears
  g.save();g.translate(cx-125*sc,base-140*sc);g.scale(sc,sc);workshop(g,t,day?0:1,1+z*.6);g.restore();
  const gr=g.createLinearGradient(0,150,0,240);gr.addColorStop(0,day?"#f2f6fd":"#8a97c0");gr.addColorStop(.4,day?"#b4c6e6":"#4a5886");gr.addColorStop(1,day?"#6f86b8":"#232d55");
  g.fillStyle=gr;g.beginPath();g.moveTo(0,162);g.quadraticCurveTo(120,140,240,160);g.lineTo(240,240);g.lineTo(0,240);g.closePath();g.fill();   // the snow
  for(let i=0;i<34;i++){const x=R(i)*240,y=156+Math.abs(x-120)*.04+R(i+9)*30,a=.35+.35*Math.sin(t*2+i);blob(g,"rgba(255,255,255,"+a.toFixed(2)+")",x,y,1,1)}   // glints
  if(day)magicTree(g,196,162,1.25,t);   // a day home has no board: the small glowing tree, and the number in the words below
  else{g.fillStyle="#5a3a20";for(const px of[SIGN[0]/KS+12,SIGN[0]/KS+SIGN[2]/KS-16])g.fillRect(px,(SIGN[1]+SIGN[3])/KS-2,4,170-(SIGN[1]+SIGN[3])/KS);   // the posts
    g.save();g.setTransform(1,0,0,1,0,0);drawBoard(g,SIGN[0],SIGN[1],SIGN[2],SIGN[3],null);g.restore()}                              // the board (the charm draws the number)
  g.save();g.translate(80-122*.55,170-141*.55);g.scale(.55,.55);drawFriend(g,t);g.restore();                                          // the elf on the snow
  for(let i=0;i<6;i++){const k=(t*.3+R(i))%1;g.save();g.globalCompositeOperation="lighter";glow(g,20+R(i+4)*200,150+R(i+2)*40-k*10,4,"rgba(220,255,150,"+(.7*Math.sin(k*Math.PI)).toFixed(2)+")");g.restore()}   // motes of light
  g.textAlign="center";g.font="700 15px Georgia,'Times New Roman',serif";g.lineWidth=3;g.strokeStyle="#1c2a55";
  const s="until "+phrase;
  if(day){const top=n+(n===1?" sleep":" sleeps");g.font="700 21px Georgia,'Times New Roman',serif";g.strokeText(top,120,190);g.fillStyle="#ffe9a6";g.fillText(top,120,190);
    g.font="700 14px Georgia,'Times New Roman',serif";g.strokeText(s,120,209);g.fillStyle="#fbe9c3";g.fillText(s,120,209)}
  else{g.strokeText(s,120,204);g.fillStyle="#fbe9c3";g.fillText(s,120,204)}
}

// ---- 38-door.js
/* The morning door (CONTRACTS §2j). Each new day the charm first shows a sleeping door; a whispered word-length
   sound wakes it and it swings open onto the day. The core paints the door (a loop) and its opening, and writes
   the two lines; the charm listens. Picture band, 240 space; the keyhole is the sparkle point. */
const DOOR_WORDS="Shh... the door is fast asleep. Whisper today's magic word!",DOOR_YES="The door heard your magic! Come in!";
const KEYHOLE=[120,96];
function doorScene(g,t,u){
  const gr=g.createLinearGradient(0,0,0,146);gr.addColorStop(0,"#2a2638");gr.addColorStop(1,"#3e3850");g.fillStyle=gr;g.fillRect(0,0,240,146);
  wallMaterial(g,"stone","#000");g.fillStyle="#2a2633";g.fillRect(0,138,240,10);
  sconces(g,t);
  const x0=82,x1=158,top=26,bot=140,w=x1-x0;
  const arch=()=>{g.beginPath();g.moveTo(x0,bot);g.lineTo(x0,top+w/2);g.arc(120,top+w/2,w/2,Math.PI,0);g.lineTo(x1,bot);g.closePath()};
  g.fillStyle="#5a4a3a";g.save();g.translate(0,0);g.beginPath();g.moveTo(x0-8,bot);g.lineTo(x0-8,top+w/2);g.arc(120,top+w/2,w/2+8,Math.PI,0);g.lineTo(x1+8,bot);g.closePath();g.fill();g.restore();   // the stone frame
  arch();g.save();g.clip();
  const lit=g.createRadialGradient(120,90,4,120,90,90);lit.addColorStop(0,"#fff4c8");lit.addColorStop(.5,"#f0c86e");lit.addColorStop(1,"#a0602a");
  g.fillStyle=lit;g.fillRect(x0,top,w,bot-top);                                                        // the day's light, behind the door
  const open=clamp(u),dw=w*(1-open*.88);                                                              // the door swings in on its left hinge
  g.save();g.translate(x0,0);g.transform(1-open*.88,open*.12,0,1,0,0);g.translate(-x0,0);
  const wd=g.createLinearGradient(x0,0,x1,0);wd.addColorStop(0,"#6b4223");wd.addColorStop(.5,"#8a5a32");wd.addColorStop(1,"#5a3820");g.fillStyle=wd;g.fillRect(x0,top,w,bot-top);
  g.strokeStyle="rgba(40,20,8,.55)";g.lineWidth=1.2;for(let k=1;k<5;k++){g.beginPath();g.moveTo(x0+k*w/5,top);g.lineTo(x0+k*w/5,bot);g.stroke()}   // planks
  g.fillStyle="#3a3440";for(const y of[58,112]){g.fillRect(x0,y,w,5);for(let k=0;k<4;k++){g.beginPath();g.arc(x0+8+k*20,y+2.5,1.6,0,7);g.fillStyle="#6a6478";g.fill();g.fillStyle="#3a3440"}}   // iron bands
  if(open<.05){g.strokeStyle="#1b1230";g.lineWidth=1.6;for(const k of[-1,1]){g.beginPath();g.arc(120+k*13,46,5,.15*Math.PI,.85*Math.PI);g.stroke()}   // the door, fast asleep
    g.beginPath();g.arc(120,78,3+Math.sin(t*3),0,7);g.stroke();
    for(let i=0;i<3;i++){const k=(t*.5+i/3)%1;g.globalAlpha=1-k;g.fillStyle="#fff7cf";g.font="700 "+(6+k*6)+"px Georgia,serif";g.fillText("z",134+k*18,40-k*22);g.globalAlpha=1}}
  g.fillStyle="#d8b45a";g.beginPath();g.ellipse(KEYHOLE[0],KEYHOLE[1],7,10,0,0,7);g.fill();g.fillStyle="#1a0f08";g.beginPath();g.arc(KEYHOLE[0],KEYHOLE[1]-2,2.6,0,7);g.fill();
  tri(g,"#1a0f08",[KEYHOLE[0]-2.2,KEYHOLE[1]-1],[KEYHOLE[0]+2.2,KEYHOLE[1]-1],[KEYHOLE[0],KEYHOLE[1]+6]);   // the keyhole
  g.restore();
  if(open<.05){g.save();g.globalCompositeOperation="lighter";glow(g,KEYHOLE[0],KEYHOLE[1],16+4*Math.sin(t*4),"rgba(255,226,140,.6)");g.restore()}   // light through the keyhole
  else{g.save();g.globalCompositeOperation="lighter";glow(g,120,90,40+open*70,"rgba(255,236,170,"+(.7*open).toFixed(2)+")");
    for(let i=0;i<16;i++){const a=i/16*6.283+t,r=open*(30+R(i)*60);blob(g,"rgba(255,243,176,"+(1-open*.6).toFixed(2)+")",120+Math.cos(a)*r,90+Math.sin(a)*r*.7,1.8,1.8)}g.restore()}
  g.restore();
  g.strokeStyle="#7a6a5a";g.lineWidth=2;arch();g.stroke();
}

// ---- 40-build.js
/* A build: validate, render every clip, the sounds, the voices (asked of the app), /story.json, the pack summary.
   Files leave as they are made, so the WebView never holds the whole pack. */
let BUILD=null;
const VOICE_WAIT_MS=180000;
function soundBytes(s,seed){if(s==="bark")return bark(seed);if(s==="honk")return honk();if(SFX[s])return SFX[s]();const m=/^musicbox:(\d)$/.exec(s);return musicBox(4,m?+m[1]:0,.15)}

async function runBuild(text,opts){
  if(BUILD&&!BUILD.done)throw new Error("a build is already running");
  const B=BUILD={cancelled:false,done:false,waiting:{}},voice=opts.voice!==false,q=opts.quality||.52,files=[];
  const check=()=>{if(B.cancelled)throw new Error("cancelled")};
  const pack=opts.pack!==false;
  // WHY: every surprise carried its own copy of the same chime or bark: a fifth of the charm. A surprise's or a
  // place's sound and voice whose bytes are already in the pack is not stored again; story.json names the first.
  const first={},alias={},shared=storedOnce;
  const emit=async(path,bytes)=>{if(pack&&packs(path))bytes=await packFile(bytes);const h=sha1(bytes);
    if(shared(path)&&first[h]){alias[path]=first[h];return false}
    if(!first[h])first[h]=path;files.push({path,sha1:h,size:bytes.length});post({type:"file",path,b64:b64enc(bytes)});return true};
  try{
    post({type:"progress",phase:"validate",done:0,total:1});
    const v=checkStory(text,{today:opts.today?new Date(opts.today+"T12:00"):undefined});
    post({type:"progress",phase:"validate",done:1,total:1});
    if(!v.ok)throw new Error("the story has errors: "+v.errors.slice(0,5).map(e=>"line "+e.line+": "+e.msg).join("; "));
    const story=v.story,jobs=jobsFor(story,voice),clips=jobs.filter(j=>j.kind==="clip");
    const total=clips.reduce((a,j)=>a+Math.round(j.spec.secs*j.spec.fps),0);let done=0,lastPost=0;
    dlog("[build] chapters="+story.chapters.length+" clips="+clips.length+" frames="+total+" voice="+voice);
    for(const j of clips){
      check();
      const jpgs=await renderClip(Object.assign({q},j.spec),()=>{done++;if(done-lastPost>=8||done===total){lastPost=done;post({type:"progress",phase:"render",done,total})}});
      await emit(j.path,spvFile(jpgs,j.spec.fps,PX,j.spec.full?PX:BAND));
    }
    for(const j of jobs.filter(j=>j.kind==="wav")){check();await emit(j.path,soundBytes(j.sound,j.seed))}
    for(const j of jobs.filter(j=>j.kind==="sign"||j.kind==="band")){check();await emit(j.path,await toJpeg(j.kind==="band"?bandImage():signImage(j.n),.82))}   // §2i
    for(const j of jobs.filter(j=>j.kind==="tap")){check();await emit(j.path,tink(j.step))}
    for(const j of jobs.filter(j=>j.kind==="magic")){check();await emit(j.path,MAGIC_SND[j.snd]())}
    for(const j of jobs.filter(j=>j.kind==="music")){check();post({type:"progress",phase:"music",done:0,total:1});await emit(j.path,spaFile(MUSIC[j.track]()))}
    const said=jobs.filter(j=>j.kind==="voice"),silent=[];let vd=0;
    for(const j of said){
      check();post({type:"progress",phase:"voice",done:vd,total:said.length});
      // A line the phone could not voice ({id, error}) stays silent: the charm shows its words without narration.
      const got=await sayParts(B,j,story.narrator),pcm=got&&got.pcm;
      if(got&&got.starts.length>1){story.cues=story.cues||{};story.cues["/"+j.id+".spa"]=got.starts.map((s,k)=>[Math.round(s*1000/SR),j.ends[k]])}
      if(pcm){if(!await emit("/"+j.id+".spa",spaFile(pcm))&&story.cues)delete story.cues["/"+j.id+".spa"]}else if(!B.cancelled)silent.push(j.id);
      vd++;
    }
    if(said.length)post({type:"progress",phase:"voice",done:vd,total:said.length});
    post({type:"progress",phase:"pack",done:0,total:1});
    const have={};files.forEach(f=>have[f.path]=1);Object.keys(alias).forEach(p=>have[p]=alias[p]);
    const json=utf8(storyJson(story,p=>have[p]||false,opts.built||localIso(new Date())));
    if(json.length>98304)throw new Error("story.json is "+json.length+" bytes; the charm reads at most 98304");   // v1.21: parsed into PSRAM; 64 KB was an old cap
    await emit("/story.json",json);
    // Does it fit the charm's LittleFS? Counted the way the image tool counts (§2): whole 4 KB blocks per file,
    // two per folder, two for the superblock, and 2% kept free so the charm can still write (Wi-Fi pushes).
    const fit=charmFit(files);
    if(fit.need>fit.cap)throw new Error("the story needs "+fit.need+" blocks of 4 KB; the charm holds "+fit.cap+". Lower the picture quality or shorten some scenes.");
    const pack={format:1,name:story.title,full:true,fit,files:files.slice().sort((a,b)=>a.path<b.path?-1:1)};
    post({type:"progress",phase:"pack",done:1,total:1});
    if(silent.length)dlog("[build] silent="+silent.length);
    post({type:"done",pack,silent});
    return pack;
  }catch(e){post({type:"error",message:String(e&&e.message||e)});throw e}
  finally{B.done=true}
}
const FS_BLOCK=4096,FS_BLOCKS=STORY_BYTES/FS_BLOCK,FS_FREE=.02;
function charmFit(files){
  const dirs=new Set(["/"]);let data=0;
  for(const f of files){data+=Math.max(1,Math.ceil(f.size/FS_BLOCK));const p=f.path.split("/");for(let k=2;k<p.length;k++)dirs.add(p.slice(0,k).join("/"))}
  const need=data+2*dirs.size+2,cap=Math.floor(FS_BLOCKS*(1-FS_FREE));
  return{need,cap,blocks:FS_BLOCKS,pct:Math.round(need/FS_BLOCKS*1000)/10};
}
// Each part of a line is voiced on its own and joined with real silence (Kokoro squeezes "..." to a comma).
// deep: claim a higher rate than the voice was made at, so it stretches: 12% slower and lower.
async function sayParts(B,j,narrator,ask){ask=ask||askVoice;
  const parts=j.parts&&j.parts.length?j.parts:[j.text],out=[],starts=[];let n=0;
  for(let k=0;k<parts.length;k++){
    const r=await ask(B,parts.length>1?j.id+"~"+k:j.id,parts[k],j.voice||narrator,j.speed);
    const pcm=r&&r.pcm16?pcmFromBytes(b64dec(r.pcm16)):null;if(!pcm||!pcm.length)return null;
    const p=narrationPcm(pcm,(+r.sampleRate||24000)/(j.deep?.88:1));starts.push(n);out.push(p);n+=p.length;
    const gap=Math.round(SR*Math.max(0,((j.pauses&&j.pauses[k])||0)-.25));if(gap){out.push(new Int16Array(gap));n+=gap}   // narrationPcm ends in .25 s of quiet
  }
  const all=new Int16Array(n);let o=0;for(const p of out){all.set(p,o);o+=p.length}return{pcm:all,starts};
}
function askVoice(B,id,text,voice,speed){
  return new Promise((res,rej)=>{
    const timer=setTimeout(()=>{delete B.waiting[id];rej(new Error("no voice for "+id+" after "+VOICE_WAIT_MS/1000+" s"))},VOICE_WAIT_MS);
    B.waiting[id]=r=>{clearTimeout(timer);delete B.waiting[id];res(r)};
    post(speed?{type:"voice",id,text,voice,speed}:{type:"voice",id,text,voice});
  });
}

// ---- 41-bridge.js
/* The bridge (CONTRACTS.md §4). App -> core: window.charmCore.<method>(json). Core -> app: window.charmNative.post(s),
   which is the app's webkit.messageHandlers.charm (iOS) or CharmNative (Android) when the app did not define it. */
const arg=a=>typeof a==="string"?JSON.parse(a):(a||{});
function post(msg){
  const s=JSON.stringify(msg),w=typeof window!=="undefined"?window:{};
  if(w.charmNative&&typeof w.charmNative.post==="function")return w.charmNative.post(s);
  if(w.webkit&&w.webkit.messageHandlers&&w.webkit.messageHandlers.charm)return w.webkit.messageHandlers.charm.postMessage(s);
  if(w.CharmNative&&typeof w.CharmNative.post==="function")return w.CharmNative.post(s);
  if(w.__charmPosts)w.__charmPosts.push(msg);
}
const charmCore={
  version:"1.0.0",
  validate(a){return Promise.resolve().then(()=>{const r=checkStory(arg(a).story,{today:arg(a).today?new Date(arg(a).today+"T12:00"):undefined});
    // days (§2j): what the app's Magic Words card lists. Only dated chapters; the word is "" where the story has none.
    const days=r.story?r.story.chapters.filter(c=>c.when&&c.when.date).map(c=>({id:c.id,title:c.title,date:c.when.date,word:c.word||""})):[];
    return{ok:r.ok,errors:r.errors,warnings:r.warnings,plan:r.plan,door:!!(r.story&&r.story.door),days}})},
  build(a){const o=arg(a);const p=runBuild(o.story,o);p.catch(()=>{});return p},
  voiceResult(a){const o=arg(a);const f=BUILD&&BUILD.waiting[o.id];if(f)f(o);return!!f},
  cancel(){if(BUILD&&!BUILD.done){BUILD.cancelled=true;for(const id of Object.keys(BUILD.waiting))BUILD.waiting[id](null)}return true},
  debug(on){CORE_DEBUG=!!on},
};
// For tests, the CLI and the preview: the pieces, not part of the app contract.
const charmLib={soundBytes,charmFit,packFile,unpackFile,isPacked,sayParts,parseStory,checkStory,jobsFor,buildPlan,storyJson,spvFile,spvRead,tilesChanged,spaFile,spaDecode,wavFile,resample,narrationPcm,
  musicBox,bark,honk,SFX,sha1,b64enc,b64dec,jpegInfo,renderClip,drawFrame,clipState,CLIP,SCENES,SCENE_NAMES,fold,spoken,chapterLines,huntOverlay,frameOn,drawPlace,svgImage,
  bannerLetter,seasonOf,setEnv:e=>{ENV=Object.assign({},ENV,e);ENV.night=nightOf(ENV.hour)},hourFor,homeEnv,PX,BAND};


root.charmCore=charmCore;root.charmLib=charmLib;
})(typeof window!=="undefined"?window:this);
