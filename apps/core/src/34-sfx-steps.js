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
