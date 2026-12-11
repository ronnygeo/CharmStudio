/* The morning door (CONTRACTS §2j). Each new day the charm first shows a sleeping door; a whispered word-length
   sound wakes it and it swings open onto the day. The core paints the door (a loop) and its opening, and writes
   the two lines; the charm listens. Picture band, 240 space; the keyhole is the sparkle point. */
const DOOR_WORDS="Shh... the door is fast asleep. Whisper today's magic word!",DOOR_YES="The door heard your magic! Come in!";
const KEYHOLE=[120,96];
function doorScene(g,t,u){
  const gr=g.createLinearGradient(0,0,0,146);gr.addColorStop(0,"#2a2638");gr.addColorStop(1,"#3e3850");g.fillStyle=gr;g.fillRect(0,0,240,146);
  wallMaterial(g,"stone","#000");g.fillStyle="#2a2633";g.fillRect(0,138,240,10);
  sconces(g,t);
  const x0=82,x1=158,top=26,bot=140,w=x1-x0;
  const arch=()=>{g.beginPath();g.moveTo(x0,bot);g.lineTo(x0,top+w/2);g.arc(120,top+w/2,w/2,Math.PI,0);g.lineTo(x1,bot);g.closePath()};
  g.fillStyle="#5a4a3a";g.save();g.translate(0,0);g.beginPath();g.moveTo(x0-8,bot);g.lineTo(x0-8,top+w/2);g.arc(120,top+w/2,w/2+8,Math.PI,0);g.lineTo(x1+8,bot);g.closePath();g.fill();g.restore();   // the stone frame
  arch();g.save();g.clip();
  const lit=g.createRadialGradient(120,90,4,120,90,90);lit.addColorStop(0,"#fff4c8");lit.addColorStop(.5,"#f0c86e");lit.addColorStop(1,"#a0602a");
  g.fillStyle=lit;g.fillRect(x0,top,w,bot-top);                                                        // the day's light, behind the door
  const open=clamp(u),dw=w*(1-open*.88);                                                              // the door swings in on its left hinge
  g.save();g.translate(x0,0);g.transform(1-open*.88,open*.12,0,1,0,0);g.translate(-x0,0);
  const wd=g.createLinearGradient(x0,0,x1,0);wd.addColorStop(0,"#6b4223");wd.addColorStop(.5,"#8a5a32");wd.addColorStop(1,"#5a3820");g.fillStyle=wd;g.fillRect(x0,top,w,bot-top);
  g.strokeStyle="rgba(40,20,8,.55)";g.lineWidth=1.2;for(let k=1;k<5;k++){g.beginPath();g.moveTo(x0+k*w/5,top);g.lineTo(x0+k*w/5,bot);g.stroke()}   // planks
  g.fillStyle="#3a3440";for(const y of[58,112]){g.fillRect(x0,y,w,5);for(let k=0;k<4;k++){g.beginPath();g.arc(x0+8+k*20,y+2.5,1.6,0,7);g.fillStyle="#6a6478";g.fill();g.fillStyle="#3a3440"}}   // iron bands
  if(open<.05){g.strokeStyle="#1b1230";g.lineWidth=1.6;for(const k of[-1,1]){g.beginPath();g.arc(120+k*13,46,5,.15*Math.PI,.85*Math.PI);g.stroke()}   // the door, fast asleep
    g.beginPath();g.arc(120,78,3+Math.sin(t*3),0,7);g.stroke();
    for(let i=0;i<3;i++){const k=(t*.5+i/3)%1;g.globalAlpha=1-k;g.fillStyle="#fff7cf";g.font="700 "+(6+k*6)+"px Georgia,serif";g.fillText("z",134+k*18,40-k*22);g.globalAlpha=1}}
  g.fillStyle="#d8b45a";g.beginPath();g.ellipse(KEYHOLE[0],KEYHOLE[1],7,10,0,0,7);g.fill();g.fillStyle="#1a0f08";g.beginPath();g.arc(KEYHOLE[0],KEYHOLE[1]-2,2.6,0,7);g.fill();
  tri(g,"#1a0f08",[KEYHOLE[0]-2.2,KEYHOLE[1]-1],[KEYHOLE[0]+2.2,KEYHOLE[1]-1],[KEYHOLE[0],KEYHOLE[1]+6]);   // the keyhole
  g.restore();
  if(open<.05){g.save();g.globalCompositeOperation="lighter";glow(g,KEYHOLE[0],KEYHOLE[1],16+4*Math.sin(t*4),"rgba(255,226,140,.6)");g.restore()}   // light through the keyhole
  else{g.save();g.globalCompositeOperation="lighter";glow(g,120,90,40+open*70,"rgba(255,236,170,"+(.7*open).toFixed(2)+")");
    for(let i=0;i<16;i++){const a=i/16*6.283+t,r=open*(30+R(i)*60);blob(g,"rgba(255,243,176,"+(1-open*.6).toFixed(2)+")",120+Math.cos(a)*r,90+Math.sin(a)*r*.7,1.8,1.8)}g.restore()}
  g.restore();
  g.strokeStyle="#7a6a5a";g.lineWidth=2;arch();g.stroke();
}
