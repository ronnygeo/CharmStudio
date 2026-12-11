/* The look: rooms with walls, floors in perspective and a light source; outdoors with layered hills, shaded
   snow and a low sun; a soft vignette over everything. Each library scene names its room (LOOK), so scenes
   that share drawing code still look like different places. Smooth gradients and sparse lines only: fine
   grain would double the JPEG frames. Everything in the 240-px space; the picture band is y < 146. */
let LOOK="";
const ROOM={
  //        wall top, wall low, material, floor near, floor far, floor kind, light [x,y,colour,radius]
  window:  ["#2c2846","#463b62","plaster","#3a2a22","#57402f","wood",  [120,64,"rgba(170,190,255,.30)",90]],
  library: ["#2d1c14","#4e3324","panels", "#2e1f16","#4d3426","wood",  [190,52,"rgba(255,196,120,.42)",95]],
  hearth:  ["#2f2c3a","#4a4458","stone",  "#2c2a33","#4a4554","flag",  [120,120,"rgba(255,150,70,.50)",115]],
  hall:    ["#2f2c3a","#4a4458","stone",  "#2c2a33","#4a4554","flag",  [120,120,"rgba(255,150,70,.50)",115]],
  choir:   ["#2f2c3a","#4a4458","stone",  "#2c2a33","#4a4554","flag",  [120,40,"rgba(255,230,170,.35)",120]],
  tree:    ["#2f2c3a","#4a4458","stone",  "#2c2a33","#4a4554","flag",  [120,70,"rgba(255,210,140,.40)",110]],
  boots:   ["#3a2618","#5c3d26","panels", "#2c2a33","#4a4554","flag",  [60,50,"rgba(255,190,110,.38)",90]],
  cauldron:["#1d2a24","#2e4238","stone",  "#1b231f","#2e3a33","flag",  [120,100,"rgba(120,255,160,.30)",110]],
  rose:    ["#1f3a36","#2f5650","glass",  "#5a3226","#7a4a36","tile",  [120,40,"rgba(220,255,230,.35)",120]],
  stairs:  ["#262b40","#3a4058","stone",  "#22263a","#3a4058","flag",  [40,60,"rgba(255,170,90,.35)",80]],
  ginger:  ["#5a2e22","#7a4232","brick",  "#3b3640","#e8e2d6","check", [120,60,"rgba(255,200,130,.40)",110]],
  kitchen: ["#5a2e22","#7a4232","brick",  "#3b3640","#e8e2d6","check", [120,60,"rgba(255,200,130,.40)",110]],
  knight:  ["#3c1420","#5e2232","damask", "#2e1f16","#4d3426","wood",  [60,40,"rgba(255,210,150,.35)",100]],
  parcel:  ["#33241a","#4f3826","panels", "#2e1f16","#4d3426","wood",  [180,50,"rgba(255,200,130,.38)",95]],
  clock:   ["#17302d","#25463f","panels", "#2e1f16","#4d3426","wood",  [120,82,"rgba(255,226,150,.30)",100]],
};
const FLOOR_Y=112;
function wallMaterial(g,kind,c){
  g.save();g.globalAlpha=.22;g.strokeStyle=c;g.lineWidth=.8;
  if(kind==="stone"||kind==="brick"){const h=kind==="brick"?7:12,w=kind==="brick"?16:28;
    for(let r=0,y=0;y<FLOOR_Y;r++,y+=h){g.beginPath();g.moveTo(0,y);g.lineTo(240,y);g.stroke();
      for(let x=(r%2)*w/2;x<240;x+=w){g.beginPath();g.moveTo(x,y);g.lineTo(x,y+h);g.stroke()}}}
  else if(kind==="panels"){for(let x=8;x<240;x+=26){g.strokeRect(x,14,20,FLOOR_Y-28)}g.globalAlpha=.3;g.beginPath();g.moveTo(0,FLOOR_Y-10);g.lineTo(240,FLOOR_Y-10);g.stroke()}
  else if(kind==="damask"){for(let y=10;y<FLOOR_Y;y+=18)for(let x=(y/18%2)*12;x<240;x+=24){g.beginPath();g.moveTo(x,y-5);g.lineTo(x+5,y);g.lineTo(x,y+5);g.lineTo(x-5,y);g.closePath();g.stroke()}}
  else if(kind==="tile"){g.globalAlpha=.18;for(let x=0;x<240;x+=16){g.beginPath();g.moveTo(x,0);g.lineTo(x,FLOOR_Y);g.stroke()}for(let y=0;y<FLOOR_Y;y+=16){g.beginPath();g.moveTo(0,y);g.lineTo(240,y);g.stroke()}}
  else if(kind==="glass"){g.globalAlpha=.35;for(let x=0;x<240;x+=30){g.beginPath();g.moveTo(x,0);g.lineTo(x,FLOOR_Y);g.stroke()}for(let y=0;y<FLOOR_Y;y+=36){g.beginPath();g.moveTo(0,y);g.lineTo(240,y);g.stroke()}}
  g.restore();
}
function floorIn(g,kind,near,far){
  const gr=g.createLinearGradient(0,FLOOR_Y,0,150);gr.addColorStop(0,far);gr.addColorStop(1,near);g.fillStyle=gr;g.fillRect(0,FLOOR_Y,240,140);
  g.save();g.globalAlpha=kind==="check"?.5:.2;g.strokeStyle=kind==="check"?"#3a3440":"#000";g.lineWidth=.8;
  for(let k=-6;k<=6;k++){g.beginPath();g.moveTo(120+k*14,FLOOR_Y);g.lineTo(120+k*60,150);g.stroke()}   // lines to a vanishing point
  for(const y of[118,126,137])if(kind!=="wood"){g.beginPath();g.moveTo(0,y);g.lineTo(240,y);g.stroke()}
  g.restore();
  g.fillStyle="rgba(0,0,0,.35)";g.fillRect(0,FLOOR_Y-1,240,2);                                  // the skirting shadow
}
// A room for the current scene (or a plain dusk room for scenes without one).
function indoor(g){
  const r=ROOM[LOOK]||ROOM.window;
  const gr=g.createLinearGradient(0,0,0,FLOOR_Y);gr.addColorStop(0,r[0]);gr.addColorStop(1,r[1]);g.fillStyle=gr;g.fillRect(0,0,240,FLOOR_Y);
  wallMaterial(g,r[2],"#000");floorIn(g,r[5],r[3],r[4]);
  const L=r[6];g.save();g.globalCompositeOperation="lighter";glow(g,L[0],L[1],L[3],L[2]);g.restore();
}
// Sconces: two flickering torches on the wall, for stone rooms.
function sconces(g,t){for(const x of[22,218]){g.fillStyle="#2a1f18";g.fillRect(x-2,58,4,12);const f=1+.15*Math.sin(t*13+x);
  g.save();g.globalCompositeOperation="lighter";glow(g,x,52,26,"rgba(255,170,80,.45)");g.restore();
  g.fillStyle="#ffb347";g.beginPath();g.ellipse(x,53,3*f,6*f,0,0,7);g.fill();g.fillStyle="#fff1b0";g.beginPath();g.ellipse(x,55,1.4,3,0,0,7);g.fill()}}
// Outdoors: far mountains in haze, a mid ridge, shaded snow, the low sun or moon glow.
function outdoorLook(g,t,night){
  SEASON="winter";
  const day=1-night,haze=mix("#c9d6ea","#2a3050",night);
  g.save();g.globalCompositeOperation="lighter";glow(g,200,96,90,"rgba(255,190,120,"+(.35*day).toFixed(2)+")");g.restore();   // a low winter sun
  g.fillStyle=haze;g.globalAlpha=.75;g.beginPath();g.moveTo(0,104);
  for(let x=0;x<=240;x+=20)g.lineTo(x,92+10*Math.sin(x*.045+1)+6*Math.sin(x*.11));g.lineTo(240,150);g.lineTo(0,150);g.fill();g.globalAlpha=1;
  g.fillStyle=mix("#a9bbd6","#1e2440",night);g.beginPath();g.moveTo(0,118);
  for(let x=0;x<=240;x+=16)g.lineTo(x,108+7*Math.sin(x*.06+3));g.lineTo(240,150);g.lineTo(0,150);g.fill();
  hill(g,night);
  const sn=g.createLinearGradient(0,128,0,150);sn.addColorStop(0,mix("#ffffff","#5a6688",night));sn.addColorStop(1,mix("#cfdcef","#2c3350",night));
  g.fillStyle=sn;g.beginPath();g.ellipse(120,206,180,74,0,0,7);g.fill();
  g.fillStyle="rgba(120,140,190,.25)";for(let i=0;i<6;i++){g.beginPath();g.ellipse(40+i*30,140+(i%2)*3,3,1.4,0,0,7);g.fill()}   // footprints
}
function vignette(g){const v=g.createRadialGradient(120,80,60,120,80,175);v.addColorStop(0,"rgba(0,0,0,0)");v.addColorStop(1,"rgba(0,0,10,.55)");g.fillStyle=v;g.fillRect(0,0,240,150)}
