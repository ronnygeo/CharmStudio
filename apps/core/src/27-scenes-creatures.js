/* Friendly magical creatures for the acts (v1.22). Each draws over its chapter's own picture and has a found state
   (an act's a<k>-found.spv, CONTRACTS §2e). Always visible and glowing, so a child knows where to look. Never
   scary: no fire, no teeth, no chasing. Registered after 23-24 so SCENES and the base scenes exist. */
const cE=v=>1-Math.pow(1-clamp(v),3);
function cSpark(g,x,y,r,a){if(a<=0)return;g.save();g.globalAlpha=Math.min(1,a);g.fillStyle="#fff6d0";g.beginPath();
  for(let k=0;k<8;k++){const q=k%2?r*.3:r,an=k*Math.PI/4;g.lineTo(x+Math.cos(an)*q,y+Math.sin(an)*q)}g.fill();g.restore()}
function cGlow(g,x,y,r,c){g.save();g.globalCompositeOperation="lighter";glow(g,x,y,r,c);g.restore()}
function cBurst(g,x,y,k,rgb,n,rad){if(k<=0||k>=1)return;g.save();g.globalCompositeOperation="lighter";
  for(let i=0;i<n;i++){const a=i/n*6.283+R(i)*.4,r=6+k*rad*(.6+.4*R(i+2));blob(g,"rgba("+rgb+","+(1-k).toFixed(2)+")",x+Math.cos(a)*r,y+Math.sin(a)*r*.75,1.8,1.8)}g.restore()}
function cEyes(g,x,y,s,open){
  if(open){for(const d of[-1,1]){blob(g,"#1a1430",x+d*3*s,y,1.3*s,1.5*s);blob(g,"#fff",x+d*3*s+.4*s,y-.6*s,.5*s,.5*s)}return}
  g.strokeStyle="#1a1430";g.lineWidth=.9*s;for(const d of[-1,1]){g.beginPath();g.arc(x+d*3*s,y-.5*s,1.4*s,.2,2.9);g.stroke()}}
function cBlush(g,x,y,s){for(const d of[-1,1])blob(g,"rgba(255,140,170,.55)",x+d*5*s,y+1.5*s,1.6*s,s)}
function cSmile(g,x,y,s){g.strokeStyle="#1a1430";g.lineWidth=.8*s;g.beginPath();g.arc(x,y,1.8*s,.3,2.8);g.stroke()}
function cNote(g,x,y,a){g.fillStyle="rgba(255,236,160,"+a.toFixed(2)+")";blob(g,g.fillStyle,x,y,2.2,1.6);g.fillRect(x+1.6,y-8,1,8);g.fillRect(x+1.6,y-8,4,1.4)}
const CRITTER={
 moonmoth(g,t,o){const op=o!=null,k=op?cE(o/.8):0,x=120,y=78-(op?30*cE((o-.3)/.9):0)+2*Math.sin(t*2),
   fl=op?Math.max(k,.5+.5*Math.sin(t*14)):.35+.3*Math.sin(t*1.6);
   cGlow(g,x,y,26+6*Math.sin(t*3)+k*24,"rgba(190,210,255,.55)");
   for(const d of[-1,1]){g.save();g.translate(x,y);g.scale(d*(.4+.6*fl),1);                                  // the wings
     g.fillStyle="#cfd9ff";g.beginPath();g.moveTo(0,-2);g.bezierCurveTo(8,-20,26,-18,24,-4);g.bezierCurveTo(22,4,10,4,0,2);g.fill();
     g.fillStyle="#aeb9f0";g.beginPath();g.moveTo(0,2);g.bezierCurveTo(10,4,18,10,14,18);g.bezierCurveTo(8,20,2,10,0,4);g.fill();
     blob(g,"rgba(255,246,210,.9)",15,-8,3.2,3.2);blob(g,"#8f9ad8",15,-8,1.4,1.4);                            // moon spots
     if(k>0){g.globalAlpha=k;g.strokeStyle="#ffe9a8";g.lineWidth=.8;g.beginPath();g.moveTo(5,-6);g.lineTo(12,-12);g.lineTo(19,-5);g.lineTo(14,8);g.stroke();
       for(const[px,py]of[[5,-6],[12,-12],[19,-5],[14,8]])blob(g,"#fff6d0",px,py,1.2,1.2);g.globalAlpha=1}      // a map of home, in stars
     g.restore()}
   blob(g,"#e9ecff",x,y+1,3,8);blob(g,"#f8f6ff",x,y-7,3.4,3.2);cEyes(g,x,y-7,.6,true);
   g.strokeStyle="#e9ecff";g.lineWidth=.8;for(const d of[-1,1]){g.beginPath();g.moveTo(x+d*1.5,y-10);g.quadraticCurveTo(x+d*5,y-17,x+d*8,y-16);g.stroke()}
   for(let i=0;i<6;i++){const q=(t*.5+i/6)%1;cSpark(g,x+Math.sin(i*2+t)*20,y+10+q*30,1.6,.8*(1-q))}            // moon dust
   if(op)cBurst(g,x,y,clamp(o/1.2),"220,230,255",18,70);
   return[120,78]},
 hatch(g,t,o){const op=o!=null,x=186,y=128,crack=op?clamp(o/.35):0,pop=op?cE((o-.3)/.4):0,up=op?cE((o-.45)/.6):0,
   w=op?0:Math.sin(t*5)*.12*(Math.sin(t*1.3)>.2?1:.2);                                                       // it wiggles now and then
   cGlow(g,x,y-6,24+5*Math.sin(t*4)+(op?26*Math.sin(Math.PI*clamp(o)):0),"rgba(255,180,90,.6)");
   const egg=()=>{g.fillStyle="#f6e7c1";g.beginPath();g.ellipse(0,-6,12,15,0,0,7);g.fill();
     for(let i=0;i<7;i++)blob(g,i%2?"#7fcbb8":"#e6b24a",-7+R(i)*14,-16+R(i+3)*20,1.6,1.2)};
   const zig=(top)=>{g.beginPath();g.moveTo(-14,top?-30:14);g.lineTo(-14,-6);for(let i=1;i<=7;i++)g.lineTo(-14+i*4,i%2?-9:-4);g.lineTo(14,top?-30:14);g.closePath();g.clip()};
   if(pop>0){const dy=y-6-14*up;g.save();g.translate(x,dy);                                                    // the baby star dragon
     blob(g,"#6fc7b2",0,4,8,7);
     for(const d of[-1,1]){g.save();g.scale(d,1);g.rotate(-.3+.25*Math.sin(t*9));tri(g,"#9be0cf",[4,0],[16,-8],[12,4]);g.restore()}
     blob(g,"#7fd3bd",0,-6,7,6);tri(g,"#ffd27a",[-4,-11],[-2,-16],[-1,-11]);tri(g,"#ffd27a",[1,-11],[2,-16],[4,-11]);
     blob(g,"#bff0e2",0,-3,4,2.4);cEyes(g,0,-7,.7,o>.9);cBlush(g,0,-6,.7);g.restore();
     cBurst(g,x,dy-4,clamp((o-1)/.45),"255,226,140",14,40);
     if(o>1.2)for(let i=0;i<6;i++){const a=i*1.047+.4;cSpark(g,x+Math.cos(a)*(18+5*(i%2)),dy-8+Math.sin(a)*(14+4*(i%2)),2.2+(i%2),clamp((o-1.2)/.2)*(.6+.4*Math.sin(t*7+i*2)))}}   // the sneeze's sparkles stay on the held last frame                                                   // ah-choo: sparkles, never fire
   g.save();g.translate(x,y);g.rotate(w);
   if(pop<=0){egg();if(crack>0){g.strokeStyle="#7a5a2a";g.lineWidth=1;g.beginPath();g.moveTo(-12,-6);for(let i=1;i<=7;i++)g.lineTo(-12+i*24/7*crack,i%2?-9:-4);g.stroke()}}
   else{g.save();zig(false);egg();g.restore();g.save();g.globalAlpha=1-pop;g.translate(10*pop,-26*pop);g.rotate(pop*.9);zig(true);egg();g.restore()}
   g.restore();return[186,122]},
 papersprite(g,t,o){const op=o!=null,x=120,y=100;
   cGlow(g,x,y-10,30+4*Math.sin(t*3),"rgba(255,230,160,.5)");g.save();g.translate(x,y);g.scale(1.6,1.6);g.translate(-x,-y);   // big enough to see
   g.fillStyle="#7a3b2a";g.fillRect(x-28,y+2,56,5);
   for(const d of[-1,1]){g.fillStyle="#fbf3dc";g.beginPath();g.moveTo(x,y+2);g.quadraticCurveTo(x+d*14,y-4,x+d*26,y);g.lineTo(x+d*26,y+3);g.lineTo(x,y+4);g.fill()}
   if(!op){const p=.5+.5*Math.sin(t*2.2),sy=y-4-10*p;                                                        // it peeks up and ducks
     g.save();g.beginPath();g.rect(x-30,0,60,y);g.clip();
     g.fillStyle="#fffaf0";g.beginPath();g.moveTo(x,sy-12);g.lineTo(x+8,sy);g.lineTo(x+5,sy+14);g.lineTo(x-5,sy+14);g.lineTo(x-8,sy);g.closePath();g.fill();
     g.strokeStyle="#d8c8a8";g.lineWidth=.6;g.beginPath();g.moveTo(x,sy-12);g.lineTo(x,sy+14);g.stroke();
     cEyes(g,x,sy-1,.6,true);cBlush(g,x,sy,.55);g.restore();g.restore();return[120,96]}
   g.restore();const k=clamp(o/1.4),path=q=>{const a=q*6.283*1.2,e=cE(o/.4);return[x+Math.sin(a)*60*e,y-14-Math.sin(a*.5)*26-16*e]};
   for(let i=1;i<10;i++){const q=k-i*.035;if(q<=0)continue;const[px,py]=path(q);cSpark(g,px,py,1.5,.7-i*.07)}   // a trail of gold
   const[bx,by]=path(k),fl=Math.sin(t*16);g.save();g.translate(bx,by);g.scale(1.8,1.8);g.rotate(Math.cos(k*7.5)*.4);           // a paper bird, looping
   tri(g,"#fffaf0",[-10,0],[10,0],[0,4]);tri(g,"#efe4cc",[-2,0],[-12,-8*fl],[4,0]);tri(g,"#fffaf0",[2,0],[12,-8*fl],[-4,0]);
   tri(g,"#fffaf0",[10,0],[15,-3],[12,2]);blob(g,"#1a1430",11,-1,.7,.7);g.restore();
   return[120,96]},
 snowbunnies(g,t,o){const op=o!=null,P=[[40,134],[76,138],[200,134]];
   cGlow(g,60,128,34,"rgba(220,240,255,.45)");cGlow(g,200,128,24,"rgba(220,240,255,.4)");
   for(let i=0;i<16;i++){const q=(t*(op?.5:.2)+R(i))%1;blob(g,"rgba(255,255,255,"+(op?.85:.5)+")",R(i+4)*240,q*140,1.2,1.2)}   // snow; more after the shake
   P.forEach(([x,y],i)=>{const peek=op?cE((o-.15*i)/.5):Math.max(0,Math.sin(t*1.8+i*2.1))*.55,hop=op&&o>.8?Math.abs(Math.sin((o-.8)*7+i))*6:0,by=y-14*peek-hop;
     g.save();g.beginPath();g.rect(x-20,0,40,y-1);g.clip();                                                    // up out of the drift
     blob(g,"#ffffff",x,by,9,8);
     for(const d of[-1,1]){g.save();g.translate(x+d*3.5,by-7);g.rotate(d*.25+.1*Math.sin(t*3+i));blob(g,"#ffffff",0,-6,2.6,7);blob(g,"#ffc6d6",0,-6,1.2,4.6);g.restore()}
     cEyes(g,x,by-1,.55,true);blob(g,"#ff9fb8",x,by+1.6,1,.8);cBlush(g,x,by+.5,.5);g.restore();
     blob(g,"#eef6ff",x,y,16,5)});
   return[60,126]},
 glowfish(g,t,o){const op=o!=null,cx=120,cy=124,k=op?cE(o/1):0;
   const wt=g.createRadialGradient(cx,cy,4,cx,cy,52);wt.addColorStop(0,"#123a66");wt.addColorStop(1,"#0a2140");g.fillStyle=wt;g.beginPath();g.ellipse(cx,cy,52,15,0,0,7);g.fill();   // dark water under clear ice
   g.save();g.globalCompositeOperation="lighter";glow(g,cx,cy,34+k*20,"rgba(120,220,255,.35)");
   for(let i=0;i<5;i++){const a=t*.9+i*1.2566,sa=-1.5708+i*1.2566,hx=cx+Math.cos(a)*30,hy=cy+Math.sin(a)*7,   // circling, then their places in a star
     sx=cx+Math.cos(sa)*20,sy=cy-6+Math.sin(sa)*12,x=hx+(sx-hx)*k,y=hy+(sy-hy)*k,ang=k>.5?sa:Math.atan2(Math.cos(a)*7,-Math.sin(a)*30);
     g.save();g.translate(x,y);g.rotate(ang);glow(g,0,0,9,"rgba(150,240,255,.6)");blob(g,"rgba(170,240,255,.95)",0,0,5,2.4);
     tri(g,"rgba(140,220,255,.95)",[-4,0],[-9,-3],[-9,3]);g.restore()}
   if(k>0){g.strokeStyle="rgba(255,236,160,"+(k*.8).toFixed(2)+")";g.lineWidth=1;g.beginPath();
     for(let j=0;j<=5;j++){const sa=-1.5708+(j*2%5)*1.2566;g.lineTo(cx+Math.cos(sa)*20,cy-6+Math.sin(sa)*12)}g.stroke()}
   g.restore();
   g.strokeStyle="rgba(230,245,255,.5)";g.lineWidth=.7;g.beginPath();g.moveTo(cx-34,cy-3);g.lineTo(cx-14,cy+3);g.lineTo(cx-4,cy-2);g.moveTo(cx+18,cy+6);g.lineTo(cx+30,cy);g.stroke();
   return[120,120]},
 puffling(g,t,o){const op=o!=null,awake=op&&o>.35,up=op?cE((o-.25)/.8):0,x=120,y=88-26*up+(op?2*Math.sin(t*3):1.5*Math.sin(t*1.2)),
   s=op?1+.08*Math.sin(t*6)*up:1+.04*Math.sin(t*1.2);                                                          // it breathes while it sleeps
   cGlow(g,x,y,26+4*Math.sin(t*2),"rgba(230,220,255,.5)");
   g.save();g.translate(x,y);g.scale(s,s);
   for(const[dx,dy,r]of[[-10,2,8],[10,2,8],[-4,-5,9],[5,-6,8],[0,3,10]])blob(g,"#f4f0ff",dx,dy,r,r*.85);
   blob(g,"rgba(200,190,240,.6)",0,8,14,3);cEyes(g,0,0,.8,awake);cBlush(g,0,1,.8);if(awake)cSmile(g,0,3,.8);g.restore();
   if(!op)for(let i=0;i<3;i++){const q=(t*.4+i/3)%1;g.fillStyle="rgba(230,225,255,"+(1-q).toFixed(2)+")";g.font="bold "+(6+q*4).toFixed(1)+"px sans-serif";g.fillText("z",x+10+q*10,y-10-q*18)}   // fast asleep
   else for(let i=0;i<16;i++){const q=(t*.8+R(i))%1;cSpark(g,x-12+R(i+5)*24,y+8+q*36,1.4,.9*(1-q)*up)}        // glitter rain
   return[120,88]},
 bellfairies(g,t,o){const op=o!=null,cx=120,cy=74,k=op?cE(o/.6):0;
   cGlow(g,cx,cy,30+10*k,"rgba(255,230,170,.45)");
   for(let i=0;i<6;i++){const ph=i*1.047,w=op?t*4:t*1.4,r=op?14+12*k:10+5*Math.sin(t*1.1+i),
     x=cx+Math.cos(w+ph)*r*1.4,y=cy+Math.sin(w+ph)*r*.7+(op?0:3*Math.sin(t*3+i)),fl=Math.abs(Math.sin(t*20+i));
     cGlow(g,x,y,7,"rgba(255,240,200,.8)");
     g.fillStyle="rgba(220,240,255,.8)";for(const d of[-1,1]){g.beginPath();g.ellipse(x+d*2.2,y-1.5,2.4,1.1*fl+.3,d*.5,0,7);g.fill()}   // wings
     blob(g,["#ffd6e8","#d6f0ff","#fff2b8"][i%3],x,y,1.6,2.2)}
   if(op)for(let i=0;i<6;i++){const q=clamp(o*.8-i*.12);if(q<=0||q>=1)continue;const a=i*1.047+o;cNote(g,cx+Math.cos(a)*(20+q*40),cy+Math.sin(a)*(10+q*25),1-q)}   // their tune
   return[120,74]},
 starwhale(g,t,o){const op=o!=null,k=op?cE(o/.7):0,x0=120+8*Math.sin(t*.6),y0=64+3*Math.sin(t*.9);
   const pts=[[-34,0],[-24,-10],[-6,-14],[14,-12],[30,-4],[36,4],[24,10],[0,12],[-20,10],[-34,0],[-44,-8],[-46,4],[-34,0]];   // her outline, then her tail
   g.save();g.globalCompositeOperation="lighter";glow(g,x0,y0,46+20*k,"rgba(150,180,255,"+(.25+.3*k).toFixed(2)+")");
   if(k>0){g.strokeStyle="rgba(255,236,170,"+(.9*k).toFixed(2)+")";g.lineWidth=1.1;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x0+x,y0+y):g.moveTo(x0+x,y0+y));g.stroke();
     blob(g,"rgba(200,220,255,"+(.25*k).toFixed(2)+")",x0,y0,32,10)}
   if(!op)blob(g,"rgba(190,210,255,.16)",x0,y0,34,11);pts.forEach(([x,y],i)=>{if(i!==9&&i!==12)cSpark(g,x0+x,y0+y,3+k*1.2,Math.min(1,.5+.5*Math.sin(t*3+i)+k))});
   blob(g,"#fff6d0",x0+24,y0-2,1.4,1.4);                                                                      // her eye
   const s=op?clamp((o-.5)/1):0;if(s>0)for(let i=0;i<14;i++){const q=(s*1.4+R(i)*.4)%1,a=-1.5708+(R(i+3)-.5)*1.4;
     cSpark(g,x0+6+Math.cos(a)*q*40,y0-14+Math.sin(a)*q*40+q*q*30,1.6,1-q)}                                    // a fountain of stars
   g.restore();return[120,64]},
};
const CRITTER_ON={moonmoth:"window",hatch:"hearth",papersprite:"library",snowbunnies:"snowman",glowfish:"lake",puffling:"stairs",bellfairies:"bells",starwhale:"twinkle"};
for(const[n,base]of Object.entries(CRITTER_ON)){const draw=(g,t,nt,o)=>{SCENES[base].chapter(g,t,nt);return CRITTER[n](g,t,o)};
  SCENES[n]={chapter:(g,t,nt)=>draw(g,t,nt),place:(g,t)=>{draw(g,t,0)},found:(g,t,nt)=>draw(g,t,nt,t)}}
