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
