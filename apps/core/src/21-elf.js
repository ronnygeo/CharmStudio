/* The companion: an elf with a lantern, sitting with the letter (drawn around 120,110 in the 240 space).
   What it has earned (CONTRACTS §2m) fits every elf: all sit in the same frame (shadow at 122,141; head around
   108,80; facing left). hb: the head's bob. */
const star5=(g,x,y,r,c)=>{g.fillStyle=c;g.beginPath();for(let k=0;k<10;k++){const a=-1.571+k*.6283,q=k%2?r*.45:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath();g.fill()};
function wearBack(g,wear){
  if(wear.cape){g.fillStyle="#b8322c";g.beginPath();g.moveTo(100,98);g.quadraticCurveTo(80,118,82,141);g.lineTo(164,141);g.quadraticCurveTo(164,116,140,98);g.closePath();g.fill();   // behind the elf
    g.strokeStyle="#f6f2ea";g.lineWidth=3.4;g.beginPath();g.moveTo(83,140);g.lineTo(163,140);g.stroke();star5(g,152,128,3.2,"#f2c230");star5(g,90,132,2.4,"#f2c230")}
}
function letterAt(g,hb){
  {g.fillStyle="#fff6dc";g.fillRect(95,91+hb,26,16);g.strokeStyle="#c9b27a";g.lineWidth=1;g.strokeRect(95,91+hb,26,16);
  g.beginPath();g.moveTo(95,91+hb);g.lineTo(108,100+hb);g.lineTo(121,91+hb);g.stroke();blob(g,"#8e1f18",108,101.4+hb,4.6,4.6);blob(g,"#c0392b",108,101+hb,4.2,4.2);blob(g,"#e2685c",106.8,99.8+hb,1.3,1.1);blob(g,"#f0c86e",108,101+hb,1.3,1.3)}   // red wax, a gold star pressed in
}
function wearFront(g,t,wear,hb){
  if(wear.scarf){g.fillStyle="#d6402f";g.beginPath();g.moveTo(93,95);g.quadraticCurveTo(109,103,127,95);g.lineTo(128,101);g.quadraticCurveTo(109,109,92,101);g.closePath();g.fill();   // round the neck
    g.fillRect(123,99,8,21);g.fillStyle="#fff6dc";for(const y of[105,112])g.fillRect(123,y,8,2);g.fillStyle="#a52c20";for(let k=0;k<3;k++)g.fillRect(123.5+k*2.7,120,1.6,3.4)}
  if(wear.hat){const y=66+hb;g.fillStyle="#c8362c";g.beginPath();g.moveTo(87,y);g.quadraticCurveTo(98,y-34,128,y-30);g.quadraticCurveTo(146,y-26,146,y-8);g.quadraticCurveTo(136,y-20,130,y);g.closePath();g.fill();   // a red winter hat
    g.fillStyle="#f6f2ea";g.beginPath();g.ellipse(108,y,23,4.6,0,0,7);g.fill();blob(g,"#f6f2ea",146,y-6,5.4,5.4);star5(g,106,y-14,3.6,"#f2c230")}
  if(wear.wand){g.lineCap="round";g.lineWidth=3.4;const p=()=>{g.beginPath();g.moveTo(139,133);g.lineTo(155,104);g.quadraticCurveTo(160,95,165,101);g.stroke()};   // a candy cane
    g.strokeStyle="#f6f2ea";p();g.strokeStyle="#cf3b2e";g.setLineDash([3.4,3.8]);p();g.setLineDash([]);star5(g,167,95,3+Math.sin(t*6)*.8,"#ffe680")}
}
// o (CONTRACTS §2m): bare (no letter), happy (big grin), wear {scarf, hat, cape, wand}, who: which elf.
function drawFriend(g,t,o){return drawElf(g,t,o)}
// The ids are the format's older names: "pup" is Nutmeg, the story's elf; "sunny" is the visiting one.
const ELVES={pup:{c:"#2f9a5e",d:"#1f6e44",trim:"#d94436",hair:"#a3562a",skin:"#f6cfa8",shade:"#e0a984"},
  sunny:{c:"#e8a630",d:"#b87a1c",trim:"#2f8f5b",hair:"#3a2418",skin:"#b9805a",shade:"#996444"}};
function drawElf(g,t,o){
  o=o||{};const wear=o.wear||{},hb=Math.sin(t*2)*1.2,w=Math.sin(t*(o.happy?9:5))*3,K=ELVES[o.who||ENV.companion]||ELVES.pup,INK="#2a2350",GOLD="#f2c230";
  const limb=(c,wd,x0,y0,cx,cy,x1,y1)=>{g.strokeStyle=c;g.lineWidth=wd;g.lineCap="round";g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo(cx,cy,x1,y1);g.stroke()};
  wearBack(g,wear);
  blob(g,"rgba(20,10,30,.28)",122,141,34,4.5);                                                              // the shadow on the floor
  const tx=153+w,ty=78,glowR=(o.happy?19:14)+Math.sin(t*3)*2;
  limb(K.d,6,132,108,148,116,152,100);limb("#6a4326",1.8,150,102,155,92,tx,ty+6);blob(g,K.skin,151,100,4,4);   // the lantern arm
  g.save();g.globalCompositeOperation="lighter";const gl=g.createRadialGradient(tx,ty,1,tx,ty,glowR);gl.addColorStop(0,"rgba(255,224,120,"+(o.happy?.85:.6)+")");gl.addColorStop(1,"rgba(255,224,120,0)");
  g.fillStyle=gl;g.beginPath();g.arc(tx,ty,glowR,0,7);g.fill();g.restore();
  blob(g,"#f2b632",tx,ty,6,7);blob(g,"#ffd75a",tx,ty,5,6);blob(g,"#fff6d0",tx-1.6,ty-2.4,1.8,1.7);g.fillStyle="#5a3a20";g.fillRect(tx-4.4,ty-9,8.8,2.6);g.fillRect(tx-4.4,ty+6,8.8,2.4);
  if(o.happy)for(let k=0;k<3;k++){const a=t*1.4+k*2.09;star5(g,tx+Math.cos(a)*13,ty+Math.sin(a)*11,2.2,"#ffe680")}
  for(const[hip,foot,s]of[[114,96,-1],[128,138,1]]){limb(s<0?"#f6f2ea":"#e8e2d6",8,hip,126,(hip+foot)/2,128,foot,135);       // striped stockings
    g.strokeStyle=K.trim;g.lineWidth=2;for(const k of[.35,.7]){const x=hip+(foot-hip)*k;g.beginPath();g.moveTo(x-1.5,124+k*8);g.lineTo(x+1.5,133+k*4);g.stroke()}
    blob(g,K.d,foot,136,8.5,5);limb(K.d,4,foot+s*5,136,foot+s*14,135,foot+s*12,128);blob(g,GOLD,foot+s*12,127.5,2.4,2.4)}  // curled boots
  const body=g.createLinearGradient(100,96,140,130);body.addColorStop(0,K.c);body.addColorStop(1,K.d);
  g.fillStyle=body;g.beginPath();g.moveTo(104,95);g.quadraticCurveTo(120,90,134,97);g.lineTo(142,128);for(let k=0;k<5;k++){g.lineTo(138-k*9,124);g.lineTo(133.5-k*9,132)}g.lineTo(99,126);g.closePath();g.fill();
  g.fillStyle="#4a2c1c";g.fillRect(101,115,39,5);g.fillStyle=GOLD;g.fillRect(114,114,9,7);g.fillStyle="#4a2c1c";g.fillRect(116.5,116,4,3);
  const ear=s=>{const x=108+s*19;g.fillStyle=K.skin;g.beginPath();g.moveTo(x-s*3,76+hb);g.quadraticCurveTo(x+s*8,74+hb,x+s*14,63+hb+Math.sin(t*2+s));g.quadraticCurveTo(x+s*9,86+hb,x-s*3,88+hb);g.fill();
    tri(g,K.shade,[x,79+hb],[x+s*9,71+hb],[x+s*2,85+hb])};
  ear(-1);ear(1);
  blob(g,K.skin,108,81+hb,20.5,19.5);
  g.fillStyle=K.hair;g.beginPath();g.moveTo(88,78+hb);g.quadraticCurveTo(87,60+hb,108,62+hb);g.quadraticCurveTo(130,60+hb,128,79+hb);g.quadraticCurveTo(123,68+hb,116,70+hb);g.quadraticCurveTo(110,77+hb,104,69+hb);g.quadraticCurveTo(96,68+hb,88,78+hb);g.fill();
  g.fillStyle=K.c;g.beginPath();g.moveTo(87,66+hb);g.quadraticCurveTo(100,34+hb,122,40+hb);g.quadraticCurveTo(142,46+hb,145+w*.5,58+hb);g.quadraticCurveTo(132,50+hb,129,66+hb);g.closePath();g.fill();   // the pointed hat
  blob(g,GOLD,146+w*.5,60.5+hb,4.4,4.4);blob(g,"#fff3b0",144.8+w*.5,59+hb,1.4,1.4);g.fillStyle="#8a6020";g.fillRect(143+w*.5,61+hb,6,1);
  g.fillStyle=K.trim;g.beginPath();g.moveTo(87,63+hb);g.quadraticCurveTo(108,56+hb,129,63+hb);g.lineTo(129,68+hb);g.quadraticCurveTo(108,61+hb,87,68+hb);g.closePath();g.fill();
  g.globalAlpha=.6;blob(g,"#ff7f8c",95,88+hb,4,2.8);blob(g,"#ff7f8c",122,88+hb,4,2.8);g.globalAlpha=1;   // cheeks
  for(const x of[100,116]){blob(g,INK,x,80+hb,3.2,3.8);blob(g,"#fff",x+1,78.6+hb,1.2,1.2);blob(g,"#fff",x-.9,81.4+hb,.6,.6)}
  blob(g,K.shade,108,86+hb,2.4,1.8);
  if(o.happy){g.fillStyle="#7a2436";g.beginPath();g.moveTo(101,90+hb);g.quadraticCurveTo(108,100+hb,115,90+hb);g.closePath();g.fill();blob(g,"#f08a9a",108,94+hb,2.8,1.6)}
  else{g.strokeStyle=INK;g.lineWidth=1.2;g.lineCap="round";g.beginPath();g.moveTo(102.5,90.5+hb);g.quadraticCurveTo(108,95.5+hb,113.5,90.5+hb);g.stroke()}
  for(let k=0;k<5;k++)tri(g,"#f6f2ea",[100+k*6,95.5],[103+k*6,103],[106+k*6,95.5]);                        // a pointed collar
  limb(K.c,6.5,104,100,90,112,98,112);limb(K.c,6.5,133,102,138,114,119,113);
  if(!o.bare)letterAt(g,hb*.5+10);
  for(const x of[96,120])blob(g,K.skin,x,112+hb*.5,4.2,4);                                                  // the hands, on the letter
  wearFront(g,t,wear,hb);
}
