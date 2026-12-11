/* The story's drawing helpers: the star and its shards, backdrops, the home world and the letter.
   The companion is in 21-elf.js; the workshop, pole and trees are in 21-north-pole.js. */
/* ---------- the star and its shards ---------- */
function shard(g,x,y,r,t,a=1){
  g.save();g.translate(x,y);g.rotate(Math.sin(t*1.7)*.25);g.globalAlpha=a;
  g.shadowColor="#fff3b0";g.shadowBlur=10+8*Math.sin(t*4);
  const gr=g.createLinearGradient(-r,-r,r,r);gr.addColorStop(0,"#fffbe6");gr.addColorStop(1,"#f0c86e");
  g.fillStyle=gr;g.beginPath();g.moveTo(0,-r*1.3);g.lineTo(r*.7,-r*.1);g.lineTo(r*.15,r*1.1);g.lineTo(-r*.6,r*.2);g.closePath();g.fill();
  g.shadowBlur=0;g.fillStyle="rgba(255,255,255,.8)";g.beginPath();g.moveTo(0,-r*1.1);g.lineTo(r*.3,-r*.2);g.lineTo(-r*.15,0);g.fill();
  g.restore();
}
/* A 12-point star cut into 24 wedges; the first n are back, the rest a faint outline. */
function skyStar(g,x,y,R,n,t,glow=1){
  const P=[];for(let i=0;i<24;i++){const a=i/24*6.283-Math.PI/2,r=i%2?R*.46:R;P.push([x+Math.cos(a)*r,y+Math.sin(a)*r])}
  for(let i=0;i<24;i++){const p=P[i],q=P[(i+1)%24];g.beginPath();g.moveTo(x,y);g.lineTo(p[0],p[1]);g.lineTo(q[0],q[1]);g.closePath();
    if(i<n){g.shadowColor="#fff3b0";g.shadowBlur=(6+6*Math.sin(t*3+i))*glow;g.fillStyle=i%2?"#f6dc8e":"#fff7cf";g.fill()}
    else{g.shadowBlur=0;g.strokeStyle="rgba(255,247,207,.22)";g.lineWidth=.7;g.stroke()}}
  g.shadowBlur=0;
}

/* ---------- backdrops ---------- */
// Filled well past the frame: a zoom that is off-centre (into a workshop room) must never show the frame's dusk behind it.
const nightSky=g=>{const gr=g.createLinearGradient(0,0,0,170);gr.addColorStop(0,"#070a1f");gr.addColorStop(1,"#1d2150");g.fillStyle=gr;g.fillRect(-240,-240,720,720)};
const snowfall=(g,t,n=30)=>{g.fillStyle="rgba(255,255,255,.85)";for(let i=0;i<n;i++){const x=(R(i)*260+Math.sin(t+i)*6)%240,y=(R(i+40)*150+t*14*(.6+R(i+9)))%150;g.beginPath();g.arc(x,y,1+R(i+3),0,7);g.fill()}};
const out=(g,t,night)=>{outdoorLook(g,t,night);workshop(g,t,night)};
// A window: the night outside (sky, a moon, stars, a snowy roof line), a wooden frame and a snowy sill.
const win=(g,x,y,w,h)=>{const arch=()=>{g.beginPath();g.moveTo(x,y+h);g.lineTo(x,y+w/2);g.arc(x+w/2,y+w/2,w/2,Math.PI,0);g.lineTo(x+w,y+h);g.closePath()};
  g.save();arch();g.clip();const sk=g.createLinearGradient(0,y,0,y+h);sk.addColorStop(0,"#0a0f33");sk.addColorStop(1,"#2a3a78");g.fillStyle=sk;g.fillRect(x,y,w,h);
  for(let i=0;i<6;i++)blob(g,"rgba(255,255,240,.8)",x+R(i+x)*w,y+R(i+y)*h*.6,.7,.7);
  if(R(x)>.4){blob(g,"#fff6d8",x+w*.68,y+w*.42,w*.12,w*.12);blob(g,"#0a0f33",x+w*.62,y+w*.38,w*.11,w*.11)}               // a crescent moon
  g.fillStyle="#dfe7f5";g.beginPath();g.moveTo(x,y+h);for(let k=0;k<=6;k++)g.lineTo(x+k*w/6,y+h*.84-Math.abs(Math.sin(k*1.7+x))*h*.08);g.lineTo(x+w,y+h);g.fill();
  g.restore();arch();g.strokeStyle="#5a3b26";g.lineWidth=3;g.stroke();g.strokeStyle="#7a5236";g.lineWidth=1.2;g.stroke();
  g.strokeStyle="#5a3b26";g.lineWidth=2;g.beginPath();g.moveTo(x+w/2,y);g.lineTo(x+w/2,y+h);g.moveTo(x,y+h*.55);g.lineTo(x+w,y+h*.55);g.stroke();
  g.fillStyle="#f4f7fb";g.beginPath();g.ellipse(x+w/2,y+h+1,w/2+4,3,0,Math.PI,0);g.fill();g.fillStyle="#6b4a30";g.fillRect(x-4,y+h+1,w+8,3)};
const beams=(g,t,xs,y0)=>{g.save();g.globalCompositeOperation="lighter";for(const x of xs){const gr=g.createLinearGradient(x,y0,x+30,FLOOR_Y+30);
    gr.addColorStop(0,"rgba(170,190,255,.16)");gr.addColorStop(1,"rgba(170,190,255,0)");g.fillStyle=gr;g.beginPath();g.moveTo(x,y0);g.lineTo(x+40,y0);g.lineTo(x+78,FLOOR_Y+30);g.lineTo(x+30,FLOOR_Y+30);g.fill();
    for(let i=0;i<5;i++){const k=(t*.08+R(i+x))%1;blob(g,"rgba(255,255,255,.5)",x+12+k*40+Math.sin(t+i)*3,y0+20+k*70,.8,.8)}}g.restore()};
const hall=g=>{indoor(g);for(let i=0;i<3;i++)win(g,26+i*72,24,44,70);beams(g,ENV.t||0,[26,98,170],94);sconces(g,ENV.t||0)};
const glow=(g,x,y,r,c)=>{const gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,c);gr.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=gr;g.fillRect(x-r,y-r,r*2,r*2)};
const tri=(g,c,a,b,d)=>{g.fillStyle=c;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.lineTo(...d);g.fill()};
const blob=(g,c,x,y,rx,ry)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,rx,ry,0,0,7);g.fill()};

// ENV: the clip being drawn (companion, season, hour); set by the renderer before each frame.
let ENV={companion:"pup",season:"winter",hour:15.33,night:0};
// The companion trots back and forth over WALK_P seconds (the clip length of his scenes, so the loop is seamless),
// starting and ending at his sitting spot, facing the way he goes, with a little hop each stride.
const WALK_P=4;
function friendWalk(t,reach){const ph=((t%WALK_P)+WALK_P)%WALK_P/WALK_P*6.283;
  return{dx:reach*(1-Math.cos(ph))/2,dir:(Math.sin(ph)>=0?1:-1)*(reach<0?-1:1),hop:-Math.abs(Math.sin(ph*5))*3*Math.min(1,Math.abs(Math.sin(ph))*3)}}
function drawFriendAt(g,t,walk,reach){if(!walk)return drawFriend(g,t);const w=friendWalk(t,reach);
  g.save();g.translate(w.dx,w.hop);if(w.dir>0){g.translate(244,0);g.scale(-1,1)}drawFriend(g,t);g.restore()}   // he faces left; mirror about x=122
// REF: home_time (CONTRACTS §1) — a day home at the North Pole: the hour's sky, a low sun and snow.
const homeDay=()=>ENV.hour<16.5;
function homeBase(g,t,lit=1,starR=12,walk=false){
  SEASON="winter";
  if(homeDay()){sky(g,ENV.hour);g.save();g.globalCompositeOperation="lighter";glow(g,40,30,24,"rgba(255,236,170,.55)");g.restore();
    hill(g,0);workshop(g,t,0,lit);snowfall(g,t,16)}
  else{nightSky(g);stars(g,t,1,50);aurora(g,t);hill(g,1);workshop(g,t,1,lit);skyStar(g,120,28,starR,24,t)}

  if(ENV.companion!=="none"){g.save();g.translate(-22,62);g.scale(.62,.62);drawFriendAt(g,t,walk,64);g.restore()}}
function zoomTo(g,e,px,py,s1,draw){const s=1+(s1-1)*e,tx=px+(120-px)*e,ty=py+(78-py)*e;g.save();g.translate(tx-s*px,ty-s*py);g.scale(s,s);draw();g.restore()}
function envelope(g,t,open){                    // open 0..1: the seal breaks, the flap lifts, the page rises
  const gr=g.createRadialGradient(120,78,10,120,78,170);gr.addColorStop(0,"#3a2a66");gr.addColorStop(1,"#0a0718");g.fillStyle=gr;g.fillRect(0,0,240,240);stars(g,t,.5,30);
  const rise=clamp((open-.45)/.55);
  if(rise>0){g.fillStyle="#fffaf0";g.fillRect(74,92-rise*74,92,84);g.strokeStyle="#b79a6a";g.lineWidth=1.2;
    for(let i=0;i<5;i++){const y=104-rise*74+i*11;if(y<96){g.beginPath();g.moveTo(84,y);g.lineTo(156-(i%2)*14,y);g.stroke()}}
    if(rise>.6)star4(g,120,34,7,t)}
  g.fillStyle="#fff6dc";g.fillRect(62,60,116,74);g.strokeStyle="#c9b27a";g.lineWidth=1.5;g.strokeRect(62,60,116,74);
  g.beginPath();g.moveTo(62,134);g.lineTo(120,96);g.lineTo(178,134);g.stroke();
  const tip=100-clamp(open/.5)*76;g.fillStyle=tip<60?"#efe2bf":"#fff6dc";g.beginPath();g.moveTo(62,60);g.lineTo(120,tip);g.lineTo(178,60);g.closePath();g.fill();g.stroke();
  const a=1-clamp(open/.3);if(a>0){g.globalAlpha=a;blob(g,"#8e1f18",120,101,12,12);blob(g,"#c0392b",120,100,11,11);blob(g,"#e2685c",116,96,3.2,2.6);star4(g,120,100,5,t);g.globalAlpha=1}
  else{blob(g,"#c0392b",70,138,6,4);blob(g,"#c0392b",172,138,5,4)}
}
