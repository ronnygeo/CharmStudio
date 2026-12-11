/* A build: validate, render every clip, the sounds, the voices (asked of the app), /story.json, the pack summary.
   Files leave as they are made, so the WebView never holds the whole pack. */
let BUILD=null;
const VOICE_WAIT_MS=180000;
function soundBytes(s,seed){if(s==="bark")return bark(seed);if(s==="honk")return honk();if(SFX[s])return SFX[s]();const m=/^musicbox:(\d)$/.exec(s);return musicBox(4,m?+m[1]:0,.15)}

async function runBuild(text,opts){
  if(BUILD&&!BUILD.done)throw new Error("a build is already running");
  const B=BUILD={cancelled:false,done:false,waiting:{}},voice=opts.voice!==false,q=opts.quality||.52,files=[];
  const check=()=>{if(B.cancelled)throw new Error("cancelled")};
  const pack=opts.pack!==false;
  // WHY: every surprise carried its own copy of the same chime or bark: a fifth of the charm. A surprise's or a
  // place's sound and voice whose bytes are already in the pack is not stored again; story.json names the first.
  const first={},alias={},shared=storedOnce;
  const emit=async(path,bytes)=>{if(pack&&packs(path))bytes=await packFile(bytes);const h=sha1(bytes);
    if(shared(path)&&first[h]){alias[path]=first[h];return false}
    if(!first[h])first[h]=path;files.push({path,sha1:h,size:bytes.length});post({type:"file",path,b64:b64enc(bytes)});return true};
  try{
    post({type:"progress",phase:"validate",done:0,total:1});
    const v=checkStory(text,{today:opts.today?new Date(opts.today+"T12:00"):undefined});
    post({type:"progress",phase:"validate",done:1,total:1});
    if(!v.ok)throw new Error("the story has errors: "+v.errors.slice(0,5).map(e=>"line "+e.line+": "+e.msg).join("; "));
    const story=v.story,jobs=jobsFor(story,voice),clips=jobs.filter(j=>j.kind==="clip");
    const total=clips.reduce((a,j)=>a+Math.round(j.spec.secs*j.spec.fps),0);let done=0,lastPost=0;
    dlog("[build] chapters="+story.chapters.length+" clips="+clips.length+" frames="+total+" voice="+voice);
    for(const j of clips){
      check();
      const jpgs=await renderClip(Object.assign({q},j.spec),()=>{done++;if(done-lastPost>=8||done===total){lastPost=done;post({type:"progress",phase:"render",done,total})}});
      await emit(j.path,spvFile(jpgs,j.spec.fps,PX,j.spec.full?PX:BAND));
    }
    for(const j of jobs.filter(j=>j.kind==="wav")){check();await emit(j.path,soundBytes(j.sound,j.seed))}
    for(const j of jobs.filter(j=>j.kind==="sign"||j.kind==="band")){check();await emit(j.path,await toJpeg(j.kind==="band"?bandImage():signImage(j.n),.82))}   // §2i
    for(const j of jobs.filter(j=>j.kind==="tap")){check();await emit(j.path,tink(j.step))}
    for(const j of jobs.filter(j=>j.kind==="magic")){check();await emit(j.path,MAGIC_SND[j.snd]())}
    for(const j of jobs.filter(j=>j.kind==="music")){check();post({type:"progress",phase:"music",done:0,total:1});await emit(j.path,spaFile(MUSIC[j.track]()))}
    const said=jobs.filter(j=>j.kind==="voice"),silent=[];let vd=0;
    for(const j of said){
      check();post({type:"progress",phase:"voice",done:vd,total:said.length});
      // A line the phone could not voice ({id, error}) stays silent: the charm shows its words without narration.
      const got=await sayParts(B,j,story.narrator),pcm=got&&got.pcm;
      if(got&&got.starts.length>1){story.cues=story.cues||{};story.cues["/"+j.id+".spa"]=got.starts.map((s,k)=>[Math.round(s*1000/SR),j.ends[k]])}
      if(pcm){if(!await emit("/"+j.id+".spa",spaFile(pcm))&&story.cues)delete story.cues["/"+j.id+".spa"]}else if(!B.cancelled)silent.push(j.id);
      vd++;
    }
    if(said.length)post({type:"progress",phase:"voice",done:vd,total:said.length});
    post({type:"progress",phase:"pack",done:0,total:1});
    const have={};files.forEach(f=>have[f.path]=1);Object.keys(alias).forEach(p=>have[p]=alias[p]);
    const json=utf8(storyJson(story,p=>have[p]||false,opts.built||localIso(new Date())));
    if(json.length>98304)throw new Error("story.json is "+json.length+" bytes; the charm reads at most 98304");   // v1.21: parsed into PSRAM; 64 KB was an old cap
    await emit("/story.json",json);
    // Does it fit the charm's LittleFS? Counted the way the image tool counts (§2): whole 4 KB blocks per file,
    // two per folder, two for the superblock, and 2% kept free so the charm can still write (Wi-Fi pushes).
    const fit=charmFit(files);
    if(fit.need>fit.cap)throw new Error("the story needs "+fit.need+" blocks of 4 KB; the charm holds "+fit.cap+". Lower the picture quality or shorten some scenes.");
    const pack={format:1,name:story.title,full:true,fit,files:files.slice().sort((a,b)=>a.path<b.path?-1:1)};
    post({type:"progress",phase:"pack",done:1,total:1});
    if(silent.length)dlog("[build] silent="+silent.length);
    post({type:"done",pack,silent});
    return pack;
  }catch(e){post({type:"error",message:String(e&&e.message||e)});throw e}
  finally{B.done=true}
}
const FS_BLOCK=4096,FS_BLOCKS=STORY_BYTES/FS_BLOCK,FS_FREE=.02;
function charmFit(files){
  const dirs=new Set(["/"]);let data=0;
  for(const f of files){data+=Math.max(1,Math.ceil(f.size/FS_BLOCK));const p=f.path.split("/");for(let k=2;k<p.length;k++)dirs.add(p.slice(0,k).join("/"))}
  const need=data+2*dirs.size+2,cap=Math.floor(FS_BLOCKS*(1-FS_FREE));
  return{need,cap,blocks:FS_BLOCKS,pct:Math.round(need/FS_BLOCKS*1000)/10};
}
// Each part of a line is voiced on its own and joined with real silence (Kokoro squeezes "..." to a comma).
// deep: claim a higher rate than the voice was made at, so it stretches: 12% slower and lower.
async function sayParts(B,j,narrator,ask){ask=ask||askVoice;
  const parts=j.parts&&j.parts.length?j.parts:[j.text],out=[],starts=[];let n=0;
  for(let k=0;k<parts.length;k++){
    const r=await ask(B,parts.length>1?j.id+"~"+k:j.id,parts[k],j.voice||narrator,j.speed);
    const pcm=r&&r.pcm16?pcmFromBytes(b64dec(r.pcm16)):null;if(!pcm||!pcm.length)return null;
    const p=narrationPcm(pcm,(+r.sampleRate||24000)/(j.deep?.88:1));starts.push(n);out.push(p);n+=p.length;
    const gap=Math.round(SR*Math.max(0,((j.pauses&&j.pauses[k])||0)-.25));if(gap){out.push(new Int16Array(gap));n+=gap}   // narrationPcm ends in .25 s of quiet
  }
  const all=new Int16Array(n);let o=0;for(const p of out){all.set(p,o);o+=p.length}return{pcm:all,starts};
}
function askVoice(B,id,text,voice,speed){
  return new Promise((res,rej)=>{
    const timer=setTimeout(()=>{delete B.waiting[id];rej(new Error("no voice for "+id+" after "+VOICE_WAIT_MS/1000+" s"))},VOICE_WAIT_MS);
    B.waiting[id]=r=>{clearTimeout(timer);delete B.waiting[id];res(r)};
    post(speed?{type:"voice",id,text,voice,speed}:{type:"voice",id,text,voice});
  });
}
