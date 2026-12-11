/* The preview: the charm's behaviour from story.json §2, drawn live with the core's own frame code. */
(function(){"use strict";
const L=charmLib,$=id=>document.getElementById(id),cv=$("charm"),g=cv.getContext("2d"),pic=document.createElement("canvas");
pic.width=L.PX;pic.height=L.BAND;const pg=pic.getContext("2d"),K=L.PX/240;
let S=null,cur=null,busy=false,audio=null;
function esc(s){return String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c])}
function load(text){
  const r=L.checkStory(text);let h="";
  const p=r.plan;h+=`<p>${r.ok?"Ready.":"Not ready."} ${p.chapters} chapters, ${p.places} places, ${p.fx} surprises, ${p.lines} spoken lines, ${p.frames} frames, about ${(p.bytes/1048576).toFixed(1)} MB of 27.9 MB.</p>`;
  if(r.errors.length)h+="<ul>"+r.errors.map(e=>`<li class="err">line ${e.line}: ${esc(e.msg)}</li>`).join("")+"</ul>";
  if(r.warnings.length)h+="<ul>"+r.warnings.map(e=>`<li class="warn">line ${e.line}: ${esc(e.msg)}</li>`).join("")+"</ul>";
  $("report").innerHTML=h;
  if(!r.story.chapters.length)return;
  S=r.story;S.byPlace={home:{id:"home",scene:S.home.scene,words:S.home.words}};S.places.forEach(q=>S.byPlace[q.id]=q);
  const whenOf=c=>c.when&&c.when.date?new Date(c.when.date+"T12:00").toLocaleDateString(undefined,{weekday:"short",day:"numeric"}):c.when&&c.when.event?"mission":"next";
  $("chapters").innerHTML=S.chapters.map((c,i)=>`<button data-c="${i}"><small class="muted">${esc(whenOf(c))}</small> ${esc(c.title)}</button>`).join("");jobs={};
  $("chapters").querySelectorAll("button").forEach(b=>b.onclick=()=>hunt(S.chapters[+b.dataset.c]));
  banner();
}
const env=()=>L.homeEnv(S);
function go(mode,spec,pages,extra){cur=Object.assign({mode,spec,pages:pages||[],page:0,t0:performance.now(),st:L.clipState(spec),taps:0},extra||{});say();
  $("where").textContent=mode==="hunt"?(cur.c.find.how&&cur.c.find.how!=="tap"?`On the charm: ${cur.c.find.how} ${cur.c.find.taps} time(s). Here: tap near the glow.`:`Tap near the glow ${cur.c.find.taps} times.`):mode==="home"||mode==="place"?(S.byPlace[cur.place||"home"]||{}).chore?(jobs[cur.place]&&jobs[cur.place].rest?"This job is resting. Jobs ready again: the button below.":"A job! Tap the picture to do it."):"Tap a zone; tap the words to go back.":""}
function clip(kind,spec){const[secs,fps]=L.CLIP[kind];return Object.assign({secs,fps,env:env()},spec)}
function banner(){go("banner",clip("banner",{type:"banner",letter:L.bannerLetter(S.banner)}),[S.banner])}
function sleeps(){const c=S.chapters.find(x=>x.id===S.countdownTo);if(!c||!c.when.date)return null;
  const n=Math.round((new Date(c.when.date+"T00:00")-new Date(new Date().toDateString()))/864e5);return n>=1&&n<=45?n+" "+(n===1?"sleep":"sleeps")+" until "+S.cdPhrase:null}
let jobs={};
function place(id,walk){const p=S.byPlace[id],resting=p.chore&&jobs[id]&&jobs[id].rest,turn=(jobs[id]&&jobs[id].done)||0,pick=(a,k)=>a&&a.length?a[k%a.length]:null,words=[p.chore?(resting?pick(p.rest,turn)||p.words:pick([p.words].concat(p.moreWords||[]),turn)):p.words].concat(id==="home"&&sleeps()?[sleeps()]:[]).filter(Boolean);
  if(walk&&id!=="home"){const from=S.byPlace[p.from];go("walk",clip("walk",{type:"walk",scene:p.scene,from:from.scene,zone:p.zone}),[],{next:id});if(p.scene.name==="friend")sound("bark");return}
  go(id==="home"?"home":"place",clip("loop",{type:"place",scene:p.scene}),words,{place:id})}
function hunt(c,k){k=k||0;const a=c.acts&&c.acts[k];
  if(a){const pc=Object.assign({},c,{scene:a.scene,find:a.find}),e=envOf(c);
    return go("hunt",{type:"chapter",c:pc,found:null,secs:2,fps:8,env:e},a.pages,{c:pc,act:k,parent:c,reveal:a.reveal})}
  huntMain(c)}
const envOf=c=>({companion:S.companion,season:c.when&&c.when.date?L.seasonOf(+c.when.date.slice(5,7)-1):env().season,hour:L.hourFor(c)});
function huntMain(c){const e={companion:S.companion,season:c.when&&c.when.date?L.seasonOf(+c.when.date.slice(5,7)-1):env().season,hour:L.hourFor(c)};
  go("hunt",{type:"chapter",c,found:null,secs:2,fps:8,env:e},[c.letter].concat(c.pages),{c})}
function sound(s){if(!s||s==="none")return;try{const m=/musicbox:(\d)/.exec(s),w=s==="bark"?L.bark(1):L.musicBox(4,m?+m[1]:0,.15);
  audio=audio||new (window.AudioContext||window.webkitAudioContext)();audio.decodeAudioData(w.buffer.slice(0),b=>{const n=audio.createBufferSource();n.buffer=b;n.connect(audio.destination);n.start()})}catch(e){}}
function say(){if(!$("speak").checked||!window.speechSynthesis||!cur.pages.length)return;speechSynthesis.cancel();speechSynthesis.speak(new SpeechSynthesisUtterance(L.spoken(cur.pages[cur.page])))}
cv.addEventListener("click",ev=>{
  if(!cur)return;const r=cv.getBoundingClientRect(),x=(ev.clientX-r.left)/r.width*466,y=(ev.clientY-r.top)/r.height*466;
  if(y>=L.BAND){                                   // the words: next page, or back out of a place
    if(cur.pages.length>1&&cur.page<cur.pages.length-1){cur.page++;say();return}
    if(cur.mode==="place")return place(S.byPlace[cur.place].from||"home");
    if(cur.mode==="hunt"||cur.mode==="done"||cur.mode==="found"){if(cur.pages.length>1){cur.page=0;say()}return}
    return}
  if(cur.mode==="banner")return place("home");
  if(cur.mode==="reveal")return hunt(cur.parent,cur.act+1);
  if(cur.mode==="home"||cur.mode==="place"){
    const id=cur.place,job=S.byPlace[id].chore;
    if(job){const st=jobs[id]=jobs[id]||{n:0,rest:false,done:0};if(st.rest)return;
      if(++st.n<job.need){$("where").textContent=`${st.n} of ${job.need}`+(job.how==="tap"?"":` (on the charm: ${job.how})`);return}
      st.n=0;st.rest=true;const fxs=S.surprises.filter(s=>s.in===id),s=fxs[st.done++%Math.max(fxs.length,1)];
      if(s){go("fx",clip("fx",{type:"fx",scene:s.scene,base:S.byPlace[id].scene}),[s.words].filter(Boolean),{back:id});sound(s.sound)}else place(id);return}
    const hits=S.surprises.filter(s=>s.in===id&&inside(s.zone,x,y)),go2=S.places.find(p=>p.from===id&&inside(p.zone,x,y));
    if(hits.length){const k=(cur.fxTurn=(cur.fxTurn||0))%hits.length,s=hits[k],back=cur;back.fxTurn++;
      go("fx",clip("fx",{type:"fx",scene:s.scene,base:S.byPlace[id].scene}),[s.words].filter(Boolean),{back:id});sound(s.sound);return}
    if(go2)return place(go2.id,true);return}
  if(cur.mode==="hunt"){const c=cur.c,dx=x-c.find.x*K,dy=y-c.find.y*K;if(dx*dx+dy*dy>90*90)return;
    if(++cur.taps>=c.find.taps&&cur.parent){const pa=cur.parent,k=cur.act;go("reveal",cur.spec,[cur.reveal],{parent:pa,act:k});$("where").textContent="Tap to go on.";return}
    if(cur.taps>=c.find.taps){go("found",Object.assign({},cur.spec,{found:0,secs:2.4,fps:10}),[c.found,c.after],{c});sound(c.sound)}}
});
function rings(){if(!cur||(cur.mode!=="home"&&cur.mode!=="place"))return;const ph=performance.now()/1600*6.283;
  S.places.filter(p=>p.from===cur.place&&p.chore&&!(jobs[p.id]&&jobs[p.id].rest)).forEach((p,i)=>{const z=p.zone,r=26+6*Math.sin(ph+i);
    g.strokeStyle="rgba(255,214,90,.9)";g.lineWidth=3;g.beginPath();g.arc((z[0]+z[2])/2,(z[1]+z[3])/2,r,0,7);g.stroke()})}
const inside=(z,x,y)=>x>=z[0]&&x<z[2]&&y>=z[1]&&y<z[3];
function band(){
  g.save();g.beginPath();g.arc(233,233,233,0,7);g.clip();g.fillStyle="rgb(16,10,30)";g.fillRect(0,L.BAND,466,466-L.BAND);
  const text=cur.pages[cur.page]||"";g.font="600 27px Georgia,serif";g.textAlign="center";g.fillStyle="#fbe9c3";
  const W=[198,188,166].map(w=>w*K),lines=[];let line="";for(const w of text.split(" ")){const t=line?line+" "+w:w;if(g.measureText(t).width>W[Math.min(lines.length,2)]&&line){lines.push(line);line=w}else line=t}if(line)lines.push(line);
  const y0=lines.length===1?345:lines.length===2?328:314;lines.slice(0,3).forEach((l,k)=>g.fillText(l,233,y0+k*33));
  const n=cur.pages.length;for(let k=0;k<n;k++){g.fillStyle=k===cur.page?"#f0c86e":"rgba(240,200,110,.3)";g.beginPath();g.arc(233+(k-(n-1)/2)*17,420,k===cur.page?4.6:3.3,0,7);g.fill()}
  g.restore();
}
async function tick(){
  requestAnimationFrame(tick);if(!cur||busy)return;busy=true;
  try{const t=(performance.now()-cur.t0)/1000,once=cur.mode==="walk"||cur.mode==="fx"||cur.mode==="found"||cur.mode==="banner";
    if(once&&t>=cur.spec.secs){if(cur.mode==="walk")place(cur.next);else if(cur.mode==="fx")place(cur.back);
      else if(cur.mode==="found")go("done",Object.assign({},cur.spec,{found:-30,secs:2,fps:8}),cur.pages,{c:cur.c,page:cur.page});else place("home");busy=false;return}
    const sp=cur.spec,tt=once?t:t%sp.secs;await L.drawFrame(pg,sp,Math.floor(tt*sp.fps)/sp.fps,cur.st);
    g.setTransform(1,0,0,1,0,0);g.fillStyle="#000";g.fillRect(0,0,466,466);g.drawImage(pic,0,0);rings();band();
  }catch(e){$("report").insertAdjacentHTML("beforeend",`<p class="err">${esc(e.message)}</p>`);cur=null}
  busy=false;
}
$("check").onclick=()=>load($("src").value);
$("file").onchange=e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>{$("src").value=t;load(t)})};
$("jobs").onclick=()=>{jobs={};if(S&&cur&&cur.place)place(cur.place)};
window.charmPreview={load:t=>{$("src").value=t;load(t)}};
if(/[?&]embed/.test(location.search))document.body.classList.add("embed");
$("banner").onclick=()=>S&&banner();$("home").onclick=()=>S&&place("home");
requestAnimationFrame(tick);
})();
