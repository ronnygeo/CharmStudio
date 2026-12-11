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
