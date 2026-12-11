/* The bridge (CONTRACTS.md §4). App -> core: window.charmCore.<method>(json). Core -> app: window.charmNative.post(s),
   which is the app's webkit.messageHandlers.charm (iOS) or CharmNative (Android) when the app did not define it. */
const arg=a=>typeof a==="string"?JSON.parse(a):(a||{});
function post(msg){
  const s=JSON.stringify(msg),w=typeof window!=="undefined"?window:{};
  if(w.charmNative&&typeof w.charmNative.post==="function")return w.charmNative.post(s);
  if(w.webkit&&w.webkit.messageHandlers&&w.webkit.messageHandlers.charm)return w.webkit.messageHandlers.charm.postMessage(s);
  if(w.CharmNative&&typeof w.CharmNative.post==="function")return w.CharmNative.post(s);
  if(w.__charmPosts)w.__charmPosts.push(msg);
}
const charmCore={
  version:"1.0.0",
  validate(a){return Promise.resolve().then(()=>{const r=checkStory(arg(a).story,{today:arg(a).today?new Date(arg(a).today+"T12:00"):undefined});
    // days (§2j): what the app's Magic Words card lists. Only dated chapters; the word is "" where the story has none.
    const days=r.story?r.story.chapters.filter(c=>c.when&&c.when.date).map(c=>({id:c.id,title:c.title,date:c.when.date,word:c.word||""})):[];
    return{ok:r.ok,errors:r.errors,warnings:r.warnings,plan:r.plan,door:!!(r.story&&r.story.door),days}})},
  build(a){const o=arg(a);const p=runBuild(o.story,o);p.catch(()=>{});return p},
  voiceResult(a){const o=arg(a);const f=BUILD&&BUILD.waiting[o.id];if(f)f(o);return!!f},
  cancel(){if(BUILD&&!BUILD.done){BUILD.cancelled=true;for(const id of Object.keys(BUILD.waiting))BUILD.waiting[id](null)}return true},
  debug(on){CORE_DEBUG=!!on},
};
// For tests, the CLI and the preview: the pieces, not part of the app contract.
const charmLib={soundBytes,charmFit,packFile,unpackFile,isPacked,sayParts,parseStory,checkStory,jobsFor,buildPlan,storyJson,spvFile,spvRead,tilesChanged,spaFile,spaDecode,wavFile,resample,narrationPcm,
  musicBox,bark,honk,SFX,sha1,b64enc,b64dec,jpegInfo,renderClip,drawFrame,clipState,CLIP,SCENES,SCENE_NAMES,fold,spoken,chapterLines,huntOverlay,frameOn,drawPlace,svgImage,
  bannerLetter,seasonOf,setEnv:e=>{ENV=Object.assign({},ENV,e);ENV.night=nightOf(ENV.hour)},hourFor,homeEnv,PX,BAND};
