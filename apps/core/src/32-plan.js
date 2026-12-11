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
