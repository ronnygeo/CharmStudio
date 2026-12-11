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
