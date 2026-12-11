// Secret spots (CONTRACTS §2d): extra taps in a scene that play a little spell. [x, y, fx] in the 240-px space.
const SPOT_FX=["sparkle","bubbles","snow","notes","hearts","stars"];
const SPOT_SOUND={sparkle:"shing",stars:"shing",bubbles:"bubbles",snow:"swirl",notes:"shing",hearts:"pop"};
const SCENE_SPOTS={
  moonmoth:[[50,60,"stars"],[190,100,"sparkle"],[60,120,"snow"]],hatch:[[60,60,"sparkle"],[180,110,"stars"],[40,120,"hearts"]],
  papersprite:[[60,48,"notes"],[180,60,"sparkle"],[200,120,"hearts"]],snowbunnies:[[40,100,"snow"],[200,100,"hearts"],[180,50,"sparkle"]],
  glowfish:[[50,118,"bubbles"],[190,118,"bubbles"],[180,50,"stars"]],puffling:[[50,60,"sparkle"],[190,110,"hearts"],[60,120,"stars"]],
  bellfairies:[[50,110,"notes"],[190,110,"notes"],[180,50,"sparkle"]],starwhale:[[40,40,"stars"],[200,110,"sparkle"],[60,120,"hearts"]],
  window:[[120,70,"snow"],[60,120,"sparkle"]],hearth:[[120,118,"stars"],[60,60,"sparkle"]],library:[[60,48,"notes"],[180,78,"sparkle"]],
  owlery:[[70,100,"hearts"],[150,96,"notes"]],stable:[[70,100,"hearts"],[150,96,"notes"]],snowman:[[121,94,"snow"],[180,60,"sparkle"]],boots:[[92,100,"sparkle"],[180,60,"snow"]],
  lake:[[70,130,"bubbles"],[180,60,"snow"]],cauldron:[[120,108,"bubbles"],[60,60,"sparkle"]],rose:[[120,74,"hearts"],[50,60,"sparkle"]],
  stairs:[[90,110,"stars"],[170,70,"sparkle"]],ginger:[[96,103,"hearts"],[120,60,"sparkle"]],bells:[[138,80,"notes"],[60,40,"sparkle"]],
  lumpkins:[[72,128,"hearts"],[168,128,"bubbles"]],cave:[[70,100,"sparkle"],[150,40,"stars"]],choir:[[70,64,"notes"],[170,56,"notes"]],
  knight:[[102,62,"sparkle"],[180,100,"stars"]],forest:[[60,100,"snow"],[160,80,"sparkle"]],parcel:[[120,116,"hearts"],[60,70,"sparkle"]],
  clock:[[120,82,"stars"],[90,130,"sparkle"]],fountain:[[120,100,"bubbles"],[180,60,"snow"]],longnight:[[60,50,"stars"],[150,40,"sparkle"]],
  tree:[[120,40,"stars"],[100,90,"sparkle"]],friend:[[100,90,"hearts"],[190,60,"sparkle"]],eve:[[120,40,"stars"],[60,110,"sparkle"]],
  lane:[[50,105,"sparkle"],[190,105,"hearts"]],platform:[[37,90,"sparkle"],[140,110,"stars"]],letter:[[120,40,"sparkle"],[60,80,"hearts"]],
  owlet:[[50,60,"stars"],[190,60,"sparkle"],[196,128,"hearts"]],pixie:[[60,60,"sparkle"],[92,110,"stars"],[200,70,"hearts"]],
  honeyfrog:[[120,108,"bubbles"],[60,60,"sparkle"],[60,120,"hearts"]],gardensnail:[[120,74,"hearts"],[186,60,"snow"],[180,120,"sparkle"]],
  spoons:[[143,103,"hearts"],[120,60,"sparkle"],[190,120,"notes"]],humbugs:[[40,70,"notes"],[200,70,"notes"],[190,124,"stars"]],
  pony:[[102,62,"sparkle"],[60,120,"hearts"],[120,124,"stars"]],inkling:[[120,116,"hearts"],[180,60,"sparkle"],[190,112,"stars"]],
  cuckoo:[[120,82,"stars"],[90,130,"sparkle"],[50,70,"notes"]],
  hedgehog:[[186,44,"stars"],[120,60,"sparkle"],[170,120,"hearts"]],conekins:[[190,60,"stars"],[170,110,"sparkle"],[50,70,"hearts"]],
  tailtrick:[[60,60,"stars"],[60,120,"hearts"],[110,50,"sparkle"]],
  hall:[[120,118,"stars"],[60,60,"sparkle"]],tower:[[70,100,"hearts"],[150,96,"notes"]],kitchen:[[96,103,"hearts"],[120,60,"sparkle"]],
};
// A section's spots: its own `spots:` line, else the scene's defaults; never on the find point itself.
function spotsOf(sec,find){
  const raw=sec.spots||SCENE_SPOTS[sec.scene&&sec.scene.name]||[];
  return raw.filter(s=>!find||Math.hypot(s[0]-find.x,s[1]-find.y)>36).slice(0,4)
    .map(s=>({x:s[0],y:s[1],fx:s[2],sound:"/snd/"+SPOT_SOUND[s[2]]+".wav"}));
}
// Parse "[x, y, fx]; [x, y, fx]" (the story format).
function parseSpots(v){const out=[],re=/\[\s*(\d+)\s*,\s*(\d+)\s*,\s*([a-z]+)\s*\]/g;let m;
  while((m=re.exec(String(v))))out.push([+m[1],+m[2],m[3]]);return out}
