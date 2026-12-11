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
