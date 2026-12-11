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
