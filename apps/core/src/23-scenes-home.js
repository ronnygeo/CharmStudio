/* The scene library: every name a story may use (CONTRACTS.md §1). An entry may have
   chapter(g,t,night) -> [x,y] where the hidden thing glows; place(g,t) a looping place;
   walk(g,t,e) the walk-in to that place (e 0..1); fx(g,t,u,base) a sky surprise over the place it plays in. */
function homeLetter(g,t){envelope(g,t,1);g.fillStyle="#fffaf0";g.fillRect(64,8,112,118);g.strokeStyle="#c9b27a";g.lineWidth=1.2;g.strokeRect(64,8,112,118);
  star4(g,120,24,7,t);g.strokeStyle="#8a6b3a";g.lineWidth=1.6;g.lineCap="round";
  for(let i=0;i<6;i++){g.beginPath();g.moveTo(76,42+i*11);g.lineTo(164-(i%3)*12,42+i*11);g.stroke()}
  g.fillStyle="#7a1f2b";g.font="italic 700 13px Georgia,serif";g.textAlign="right";g.fillText("With love",166,118)}
// The title on a gold ribbon: two lines (split after a possessive, else before the last two words), unfurling from the middle (u 0..1).
function titleRibbon(g,title,y,u){
  const m=/^(.+?'s)\s+(.+)$/.exec(title)||/^(.+?)\s+(\S+(?:\s+\S+)?)$/.exec(title),l1=m?m[1]:"",l2=m?m[2]:title,w=86*u,s=Math.max(0,(u-.6)/.4);
  if(u<=0)return;g.save();
  for(const d of[-1,1]){const x=120+d*(w-4);g.fillStyle="#9a6a24";g.beginPath();g.moveTo(x,y-9);g.lineTo(x+d*20,y-6);g.lineTo(x+d*13,y+5);   // the folded ends,
    g.lineTo(x+d*20,y+16);g.lineTo(x,y+15);g.closePath();g.fill();tri(g,"#6e4a14",[x,y-9],[x-d*6,y-13],[x-d*6,y-9])}            // notched, behind
  const gr=g.createLinearGradient(0,y-16,0,y+14);gr.addColorStop(0,"#fff4bf");gr.addColorStop(.5,"#f0c86e");gr.addColorStop(1,"#b8862f");
  g.fillStyle=gr;g.beginPath();g.moveTo(120-w,y-13);g.quadraticCurveTo(120,y-20,120+w,y-13);g.lineTo(120+w,y+12);g.quadraticCurveTo(120,y+5,120-w,y+12);g.closePath();g.fill();
  g.strokeStyle="#8a6020";g.lineWidth=1;g.stroke();
  if(s>0){g.globalAlpha=s;g.fillStyle="#3a1f4d";g.textAlign="center";g.textBaseline="middle";
    g.font="italic 600 8.5px Georgia,'Times New Roman',serif";g.fillText(l1,120,y-8.5);
    g.font="700 10.5px Georgia,'Times New Roman',serif";g.fillText(l2,120,y+3)}
  g.restore();
}
// The banner: a wreath round the title's first letter grows in over a starry sky. Full screen (§2h).
function bannerScene(g,t,letter,title){
  const gr=g.createRadialGradient(120,74,8,120,74,170);gr.addColorStop(0,"#3a2a66");gr.addColorStop(1,"#0a0718");g.fillStyle=gr;g.fillRect(0,0,240,240);
  stars(g,t,.8,50);const k=clamp(t/1.2),b=1-Math.pow(1-k,3);
  glow(g,120,76,70+6*Math.sin(t*3),"rgba(240,200,110,"+(.35*b).toFixed(2)+")");
  g.save();g.translate(120,78);g.scale(.6+.4*b,.6+.4*b);g.globalAlpha=b;
  for(let i=0;i<44;i++){const a=i/44*6.283,r=45+(R(i+3)-.5)*7;g.save();g.translate(Math.cos(a)*r,Math.sin(a)*r);g.rotate(a+1.57+(R(i)-.5)*1.1);
    blob(g,["#1d6a40","#2a8a52","#17573a"][i%3],0,0,12,6);g.restore()}
  for(let i=0;i<9;i++){const a=i*.698+.35,r=44+(R(i+8)-.5)*8,x=Math.cos(a)*r,y=Math.sin(a)*r;blob(g,"#d6382c",x,y,3.4,3.4);blob(g,"#d6382c",x+4.4,y+2,2.8,2.8);blob(g,"#ffd0c0",x-1,y-1,1,1)}
  blob(g,"#f0c86e",0,0,36,36);blob(g,"#1f5f6f",0,0,32,32);
  for(const k of[-1,1]){tri(g,"#c0362c",[0,46],[k*25,36],[k*24,57]);tri(g,"#a52c24",[0,48],[k*15,72],[k*5,72])}blob(g,"#d6402f",0,47,6,6);
  g.fillStyle="#fbe9c3";g.textAlign="center";g.textBaseline="alphabetic";g.font="700 44px Georgia,serif";g.fillText(letter||"R",0,15);g.restore();
  star4(g,120,16,7*b,t);
  for(let i=0;i<10;i++){const a=i/10*6.283+t*1.2,r=62+6*Math.sin(t*2+i);blob(g,"rgba(255,243,176,"+(.8*b).toFixed(2)+")",120+Math.cos(a)*r,78+Math.sin(a)*r*.75,1.8,1.8)}
  if(title)titleRibbon(g,title,162,clamp((t-.9)/.8));
}
const SKY_FX={
  sleigh:(g,t,u,base)=>{base(1,12);g.save();g.translate(-80+u*390,50+Math.sin(u*6)*9);g.rotate(Math.sin(u*6+1.4)*.08);flyingSleigh(g,t);g.restore()},
  "shooting-star":(g,t,u,base)=>{base(1,12*(1+.4*Math.sin(u*Math.PI)));const x=220-u*230,y=20+u*70;g.strokeStyle="rgba(255,243,176,"+(1-u).toFixed(2)+")";g.lineWidth=2.5;g.lineCap="round";g.beginPath();g.moveTo(x,y);g.lineTo(x+34,y-10);g.stroke();blob(g,"#fff7cf",x,y,3,3)},
  dragon:(g,t,u,base)=>{base(1,12);const x=-40+u*320,y=52+Math.sin(u*9)*10;g.save();g.translate(x,y);g.rotate(Math.sin(u*9+1.5)*.15);dragon(g,0,0,.75,t*2,true);g.restore()},
  twinkle:(g,t,u,base)=>{base(1,12*(1+.3*Math.sin(u*Math.PI)));stars(g,t*5,1,90);constellation(g,t,24,Math.floor(u*9),-8,-22)},
  fireworks:(g,t,u,base)=>{base(1.6,12);glow(g,120,100,80,"rgba(255,205,110,"+(.3*Math.sin(u*Math.PI)).toFixed(2)+")");
    for(let b=0;b<4;b++){const bt=clamp(u*1.7-b*.22),cx=50+b*46,cy=40+R(b)*22;if(bt<=0||bt>=1)continue;
      for(let i=0;i<14;i++){const a=i/14*6.283,r=bt*26;blob(g,"hsla("+(30+b*90)+",95%,72%,"+(1-bt).toFixed(2)+")",cx+Math.cos(a)*r,cy+Math.sin(a)*r+bt*bt*8,2,2)}}},
};
const SCENES={};
// Every library scene draws in its own room (LOOK, 25-look.js) and ends under a soft vignette.
const looked=(n,f)=>{const w=(g,t,nt)=>{LOOK=n;ENV.t=t;const r=f(g,t,nt);vignette(g);return r};w.looked=true;return w};
for(const n of Object.keys(ADV_SCENE))SCENES[n]={chapter:looked(n,ADV_SCENE[n]),place:looked(n,(g,t)=>{ADV_SCENE[n](g,t,1)})};
Object.assign(SCENES,{
  // The companion trots on the home hill. A tap waits for the next of four phases of his 4 s walk (§2k) and plays the
  // transition drawn from that very moment, so the zoom picks him up mid-stride with no seam.
  home:{place:(g,t)=>homeBase(g,t,1,12,true),chapter:(g,t)=>{homeBase(g,t,1,12,true);return[120,110]},base:true},
  workshop:{place:workshopMap,chapter:(g,t)=>{workshopMap(g,t);return[120,90]},
    walk:(g,t,e)=>zoomTo(g,e,121,112,2.4,()=>homeBase(g,t,1+e,12,true))},
  hall:{place:looked("hall",(g,t)=>{ADV_SCENE.hearth(g,t,1)}),chapter:looked("hall",ADV_SCENE.hearth)},
  tower:{place:(g,t)=>{nightSky(g);ADV_SCENE.stable(g,t,1)},chapter:(g,t,n)=>{nightSky(g);return ADV_SCENE.stable(g,t,n)}},
  kitchen:{place:(g,t)=>{ADV_SCENE.ginger(g,t,1)},chapter:ADV_SCENE.ginger},
  letter:{place:homeLetter,chapter:(g,t)=>{homeLetter(g,t);return[120,24]},walk:(g,t,e)=>envelope(g,t,e)},
});
// friend: in a chapter the pup with the letter; as a place a close-up on the home hill.
// The place is the home picture zoomed 1.9x onto him, the camera following as he trots (his x on the hill is
// 53.6 + .62 dx), so the zoom into it ends on the place itself. The glow rides his letter (it flips with him).
const friendCamX=t=>53.6+.62*friendWalk(t,64).dx;
SCENES.friend.place=(g,t)=>{zoomTo(g,1,friendCamX(t),116.5,1.9,()=>homeBase(g,t,1,12,true));const w=friendWalk(t,64);
  glow(g,w.dir>0?136.6:103.6,103+1.18*w.hop,16+3*Math.sin(t*4),"rgba(255,243,176,.35)")};
SCENES.friend.walk=(g,t,e)=>zoomTo(g,e,friendCamX(t),116.5,1.9,()=>homeBase(g,t,1,12,true));
for(const n of Object.keys(SKY_FX))SCENES[n]={fx:SKY_FX[n],place:(g,t)=>SKY_FX[n](g,t,.5,(l,r)=>homeBase(g,t,l,r)),chapter:(g,t)=>{SKY_FX[n](g,t,.5,(l,r)=>homeBase(g,t,l,r));return[120,60]}};
SCENES.castle=SCENES.workshop;   // the format's older name for the same place
const SCENE_NAMES=Object.keys(SCENES);
SCENES.workshop.walkFrom="home";SCENES.friend.walkFrom="home";
