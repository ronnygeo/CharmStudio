/* The player: chapters, places and surprises as the charm walks through them, drawn with the engine's own frames. */
(function(){"use strict";
const L=charmLib,$=id=>document.getElementById(id),cv=$("charm"),g=cv.getContext("2d"),K=L.PX/240;
const pic=document.createElement("canvas");pic.width=L.PX;pic.height=L.BAND;const pg=pic.getContext("2d");
let S=null,text="",key="",cur=null,move=null,cook=null,busy=false,audio=null,jobs={};

/* sound: only after a touch or a click, as browsers require */
function wake(){if(!audio){const A=window.AudioContext||window.webkitAudioContext;if(A)audio=new A()}if(audio&&audio.state==="suspended")audio.resume()}
function blip(f,secs){if(!audio||!$("sound").checked)return;const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime;
  o.type="triangle";o.frequency.value=f;v.gain.setValueAtTime(.16,t);v.gain.exponentialRampToValueAtTime(.001,t+secs+.08);o.connect(v);v.connect(audio.destination);o.start(t);o.stop(t+secs+.1)}
function sound(name,seed){if(!audio||!name||name==="none"||!$("sound").checked)return;
  const w=L.soundBytes(name,seed||1);audio.decodeAudioData(w.slice().buffer,b=>{const n=audio.createBufferSource(),v=audio.createGain();v.gain.value=.6;n.buffer=b;n.connect(v);v.connect(audio.destination);n.start()},()=>{})}
function speak(){const s=window.speechSynthesis;if(!s)return;s.cancel();if(!$("speak").checked)return;const t=cook?cook.line():cur&&cur.pages[cur.page];if(t)s.speak(new SpeechSynthesisUtterance(L.spoken(t)))}

/* the line under the charm and its buttons */
function coach(msg,tag){const c=$("coach");c.textContent="";const name=tag||(cook?cook.title:move&&!move.over?move.name:"");if(name){const b=document.createElement("b");b.textContent=name;c.appendChild(b)}c.appendChild(document.createTextNode(msg))}
function button(label,fn,primary){const b=document.createElement("button");b.textContent=label;if(primary)b.className="primary";b.onclick=()=>{wake();fn()};$("actions").appendChild(b)}
function clear(){if(move&&move.stop)move.stop();move=null;cook=null;$("actions").textContent="";shell(0,0)}
function shell(x,y){$("shell").style.transform=x||y?`translate(${x}px,${y}px) rotate(${x/6}deg)`:""}

function clip(kind,spec){const[secs,fps]=L.CLIP[kind];return Object.assign({secs,fps,env:L.homeEnv(S)},spec)}
function go(mode,spec,pages,extra){cur=Object.assign({mode,spec,pages:(pages||[]).filter(Boolean),page:0,t0:performance.now(),st:L.clipState(spec)},extra||{});speak()}
const envOf=c=>({companion:S.companion,season:"winter",hour:L.hourFor(c)});
const pagesHint=()=>cur.pages.length>1?" Tap the words to turn the page.":"";

function hunt(c,k){clear();const a=c.acts[k],tc=a?Object.assign({},c,{scene:a.scene,find:a.find}):c,pages=a?a.pages:[c.letter].concat(c.pages);
  go("hunt",{type:"chapter",c:tc,found:null,secs:2,fps:10,env:envOf(c)},pages,{c,k});
  move=charmMoves.make(tc.find,{blip,shell,say:m=>coach(m),button,done:choice=>solved(c,k,choice)});
  coach(move.hint+pagesHint());mark(c);showSource("Chapter",c.title);if(move.start)move.start()}
function solved(c,k,choice){const a=c.acts[k],spec=cur.spec;$("actions").textContent="";
  if(a){go("reveal",spec,[choice===1&&a.reveal2?a.reveal2:a.reveal],{c,k});move=null;coach("Solved.","Nice");button("Go on",()=>hunt(c,k+1),true);return}
  const m=move;go("found",Object.assign({},spec,{found:0,secs:2.4,fps:12}),[c.found,c.after],{c,k});move=null;sound(c.sound,c.index+1);
  coach("Found it!"+pagesHint(),m.name);const nx=S.chapters[c.index+1];
  if(nx)button("Next chapter",()=>hunt(nx,0),true);else button("Visit the home world",()=>place("home"),true);
  button("Play it again",()=>hunt(c,0))}

function place(id,walk){clear();const p=S.byPlace[id],job=p.chore,st=jobs[id]||(jobs[id]={n:0,done:false});mark(null);showSource(id==="home"?"Home":"Place",id==="home"?"":p.title);
  if(walk&&id!=="home"){const from=S.byPlace[p.from];go("walk",clip("walk",{type:"walk",scene:p.scene,from:from.scene,zone:p.zone}),[],{next:id});coach("");return}
  go("place",clip("loop",{type:"place",scene:p.scene}),[job&&st.done&&p.rest&&p.rest[0]||p.words],{place:id});
  if(job&&job.cook){coach("Pick a recipe.","Baking class");job.cook.forEach((r,i)=>{if(charmCook.STEPS[r.id])button(charmCook.TITLE[r.id],()=>startCook(id,r),!i)})}
  else if(job&&job.game)coach("This game runs on the charm itself.","Game");
  else if(job)coach(st.done?"This job is resting.":"Tap the picture to do the job.","Job");
  else coach("Tap things in the picture to explore.","Explore");
  if(id!=="home")button("Go back",()=>place(p.from))}
function startCook(id,r){clear();mark(null);cook=charmCook.make(r,{blip,say:m=>coach(m),line:()=>{speak();if(cook.over){sound("chimes");$("actions").textContent="";recipes(id)}}});cur={mode:"cook",pages:[],page:0};cook.cue();speak();recipes(id)}
function recipes(id){S.byPlace[id].chore.cook.forEach(r=>{if(charmCook.STEPS[r.id])button(charmCook.TITLE[r.id],()=>startCook(id,r))});button("Leave the kitchen",()=>place(S.byPlace[id].from))}

const inside=(z,x,y)=>x>=z[0]&&x<z[2]&&y>=z[1]&&y<z[3];
function tapPlace(x,y){const id=cur.place,p=S.byPlace[id],job=p.chore,st=jobs[id];
  if(job){if(job.cook||job.game||st.done)return;st.n++;blip(480+st.n*90,.12);
    if(st.n<job.need){if(job.stepWords&&job.stepWords[st.n-1]){cur.pages=[job.stepWords[st.n-1]];cur.page=0;speak()}coach(`${st.n} of ${job.need}`,"Job");return}
    st.done=true;sound("chimes");place(id);return}
  const hits=S.surprises.filter(s=>s.in===id&&inside(s.zone,x,y)),next=S.places.find(q=>q.from===id&&inside(q.zone,x,y));
  if(hits.length){const k=(jobs.fx=(jobs.fx||0)+1)%hits.length,s=hits[k];clear();go("fx",clip("fx",{type:"fx",scene:s.scene,base:p.scene}),[s.words],{back:id});sound(s.sound);coach("A surprise!");return}
  if(next)place(next.id,true);else coach("Nothing there. Try another spot.","Explore")}
function words(){if(cur.pages.length>1){cur.page=(cur.page+1)%cur.pages.length;speak()}else if(cur.mode==="place"&&cur.place!=="home")place(S.byPlace[cur.place].from)}

/* pointer: a short still press is a tap; the words under the picture turn the page */
let p0=null;
const at=e=>{const r=cv.getBoundingClientRect(),s=$("shell").style.transform;return[(e.clientX-r.left)/r.width*466,(e.clientY-r.top)/r.height*466,e.clientX,e.clientY,s]};
cv.addEventListener("pointerdown",e=>{wake();e.preventDefault();try{cv.setPointerCapture(e.pointerId)}catch(_){}const[x,y,cx,cy]=at(e);
  p0={x,y,cx,cy,lx:cx,ly:cy,t:performance.now(),moved:0,k:466/cv.getBoundingClientRect().width};
  if(cook)cook.down(x,y);else if(move&&!move.over&&y<L.BAND&&move.down)move.down(x,y)});
cv.addEventListener("pointermove",e=>{if(!p0)return;const dx=(e.clientX-p0.lx)*p0.k,dy=(e.clientY-p0.ly)*p0.k;p0.lx=e.clientX;p0.ly=e.clientY;p0.moved+=Math.hypot(dx,dy);
  /* screen movement, not canvas position: the charm itself moves while it is shaken */
  const x=p0.x+(e.clientX-p0.cx)*p0.k,y=p0.y+(e.clientY-p0.cy)*p0.k;
  if(cook)cook.move(x,y,dx,dy);else if(move&&!move.over&&p0.y<L.BAND&&move.move)move.move(x,y,dx,dy,p0.x,p0.y)});
function up(e,cancel){if(!p0)return;const p=p0;p0=null;const quick=!cancel&&p.moved<18&&performance.now()-p.t<600;
  if(cook){cook.up();if(quick)cook.tap(p.x,p.y);return}
  if(move&&move.up)move.up();shell(0,0);if(!quick||!cur)return;
  if(p.y>=L.BAND)return words();
  if(cur.mode==="hunt"&&move&&!move.over)move.tap&&move.tap(p.x,p.y);
  else if(cur.mode==="reveal")hunt(cur.c,cur.k+1);
  else if(cur.mode==="place")tapPlace(p.x,p.y)}
cv.addEventListener("pointerup",e=>up(e));cv.addEventListener("pointercancel",e=>up(e,true));

function band(){g.save();g.beginPath();g.arc(233,233,233,0,7);g.clip();
  const v=g.createLinearGradient(0,L.BAND,0,466);v.addColorStop(0,"#4c1339");v.addColorStop(1,"#1d0517");g.fillStyle=v;g.fillRect(0,L.BAND,466,466-L.BAND);g.fillStyle="#f0c86e";g.fillRect(0,L.BAND,466,5);
  const t=cur.pages[cur.page]||"";g.font="600 26px Lora,Georgia,serif";g.textAlign="center";g.textBaseline="alphabetic";g.fillStyle="#fbe9c3";
  const W=[390,368,320],lines=[];let line="";for(const w of t.split(" ")){const n=line?line+" "+w:w;if(g.measureText(n).width>W[Math.min(lines.length,2)]&&line){lines.push(line);line=w}else line=n}if(line)lines.push(line);
  const y0=lines.length===1?352:lines.length===2?336:322;lines.slice(0,3).forEach((l,k)=>g.fillText(l,233,y0+k*32));
  const n=cur.pages.length;if(n>1)for(let k=0;k<n;k++){g.fillStyle=k===cur.page?"#f0c86e":"rgba(240,200,110,.3)";g.beginPath();g.arc(233+(k-(n-1)/2)*18,428,k===cur.page?5:3.5,0,7);g.fill()}
  g.restore()}
function kitchen(t){g.save();g.beginPath();g.arc(233,233,233,0,7);g.clip();cook.draw(g,t);
  const words=cook.line().split(" "),lines=[];g.font="600 22px Lora,Georgia,serif";g.textAlign="center";let l="";for(const w of words){const n=l?l+" "+w:w;if(g.measureText(n).width>280&&l){lines.push(l);l=w}else l=n}lines.push(l);
  g.fillStyle="rgba(29,5,23,.82)";g.fillRect(0,48,466,lines.length*28+16);g.fillStyle="#fbe9c3";lines.forEach((s,k)=>g.fillText(s,233,76+k*28));g.restore()}
async function tick(){requestAnimationFrame(tick);if(!cur||busy)return;busy=true;
  try{const now=performance.now();
    if(cook){g.clearRect(0,0,466,466);kitchen(now/1000)}else if(cur.mode!=="cook"){
      const mine=cur,t=(now-mine.t0)/1000,once=mine.mode==="walk"||mine.mode==="fx"||mine.mode==="found";
      if(once&&t>=mine.spec.secs){if(mine.mode==="walk")place(mine.next);else if(mine.mode==="fx")place(mine.back);
        else{cur=Object.assign({},mine,{mode:"done",spec:Object.assign({},mine.spec,{found:-30,secs:2}),t0:now})}}
      else{const sp=mine.spec,tt=once?t:t%sp.secs;await L.drawFrame(pg,sp,Math.floor(tt*sp.fps)/sp.fps,mine.st);
        if(mine===cur){g.fillStyle="#000";g.fillRect(0,0,466,466);
          g.save();g.beginPath();g.rect(0,0,466,L.BAND);g.clip();
          if(move&&move.want){move.zoom+=(move.want-move.zoom)*.15;g.translate(move.tx,move.ty);g.scale(move.zoom,move.zoom);g.translate(-move.tx,-move.ty)}
          g.drawImage(pic,0,0);g.restore();
          if(move&&mine.mode==="hunt"){g.save();g.beginPath();g.arc(233,233,233,0,7);g.clip();move.overlay(g,now/1000);g.restore()}
          band()}}}
  }catch(e){coach("This picture couldn't be drawn in this browser.","Sorry");cur=null;console.error(e)}
  busy=false}

/* chapters, stories and the plain text behind each screen */
function mark(c){Array.from($("chapters").querySelectorAll("button")).forEach((b,i)=>b.setAttribute("aria-pressed",String(!!c&&i===c.index)))}
function showSource(kind,title){const parts=text.split(/^(?=## )/m),head="## "+kind+(title?": "+title:"");
  $("src").textContent=(parts.find(p=>p.split("\n")[0].trim()===head)||parts[0]).trim()}
function moveName(c){const all=c.acts.map(a=>a.find).concat([c.find]);return all.map(f=>charmMoves.NAMES[charmMoves.kindOf(f)]).join(" + ")}
function load(k){key=k;text=CHARM_STORIES[k];const r=L.checkStory(text,{today:new Date("2026-10-30T12:00")});S=r.story;jobs={};
  S.byPlace={home:{id:"home",scene:S.home.scene,words:S.home.words,rest:[]}};S.places.forEach(p=>S.byPlace[p.id]=p);
  const ol=$("chapters");ol.textContent="";S.chapters.forEach(c=>{const li=document.createElement("li"),b=document.createElement("button"),s=document.createElement("small");
    s.textContent=moveName(c);b.appendChild(s);b.appendChild(document.createTextNode(c.title.replace(/\.$/,"")));b.onclick=()=>{wake();hunt(c,0);if(window.innerWidth<860)$("shell").scrollIntoView({behavior:"smooth",block:"start"})};li.appendChild(b);ol.appendChild(li)});
  ["lab","tour","kitchen"].forEach(n=>$("tab-"+n).setAttribute("aria-pressed",String(n===k)));
  const kit=S.places.find(p=>p.chore&&p.chore.cook);$("go-cook").hidden=!kit;if(kit)$("go-cook").onclick=()=>{wake();place(kit.id);$("shell").scrollIntoView({behavior:"smooth",block:"nearest"})};
  hunt(S.chapters[0],0)}
["lab","tour","kitchen"].forEach(n=>$("tab-"+n).onclick=()=>{wake();load(n)});
$("go-home").onclick=()=>{wake();place("home");$("shell").scrollIntoView({behavior:"smooth",block:"nearest"})};
$("speak").onchange=speak;
window.charmDemo={state:()=>({mode:cur&&cur.mode,page:cur&&cur.pages[cur.page],move:move&&move.kind,n:move&&move.n,over:move&&move.over,cook:cook&&cook.line()})};
load(CHARM_STORIES[location.hash.slice(1)]?location.hash.slice(1):"lab");
requestAnimationFrame(tick);
})();
