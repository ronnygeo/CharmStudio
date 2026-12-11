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
