/* The hunt moves, following the charm's own rules (hold 1.1 s; a rhythm passes on the third try; no mic: taps). */
(function(){"use strict";
const K=466/240,dist=(a,b,c,d)=>Math.hypot(a-c,b-d);
const NAMES={tap:"Tap",closer:"Look closer",rub:"Rub",hold:"Hold",shake:"Shake",trace:"Trace",tilt:"Tilt",rhythm:"Rhythm",blow:"Blow",choice:"Choose"};
const kindOf=f=>f.closer?"closer":f.how||"tap";

function ring(g,x,y,r,p,w){g.lineCap="round";g.strokeStyle="rgba(255,250,240,.3)";g.lineWidth=w||6;g.beginPath();g.arc(x,y,r,0,6.284);g.stroke();
  if(p>0){g.strokeStyle="#f0c86e";g.beginPath();g.arc(x,y,r,-1.571,-1.571+6.284*Math.min(1,p));g.stroke()}}
function star(g,x,y,r,c){g.fillStyle=c;g.beginPath();for(let k=0;k<10;k++){const a=-1.571+k*.6283,q=k%2?r*.45:r;g.lineTo(x+Math.cos(a)*q,y+Math.sin(a)*q)}g.closePath();g.fill()}

/* fx: {done(choice), blip(freq, secs), say(text), shell(dx, dy), button(label, fn)} */
function make(find,fx){
  const kind=kindOf(find),tx=find.x*K,ty=find.y*K,need=find.taps||1;
  const m={kind,name:NAMES[kind],n:0,over:false,zoom:1,tx,ty,sparks:[]};
  const finish=c=>{if(m.over)return;m.over=true;fx.shell(0,0);fx.done(c)};
  const spark=(x,y)=>m.sparks.push({x,y,at:performance.now()});
  const count=(x,y)=>{m.n++;spark(x,y);fx.blip(520+m.n*110,.14);if(m.n>=need)finish();else fx.say(`${m.n} of ${need}`)};
  const near=(x,y,r)=>dist(x,y,tx,ty)<r;
  const miss=()=>fx.say("Look for the glow.");

  if(kind==="tap"||kind==="closer"){
    m.hint=kind==="closer"?`Tap the glow ${need} times to walk closer.`:`Tap the glow ${need===1?"once":need+" times"}.`;
    m.tap=(x,y)=>{if(!near(x,y,105))return miss();if(kind==="closer")m.want=1+.7*(m.n+1)/need;count(x,y)};
  }else if(kind==="rub"){
    m.hint="Press and rub back and forth over the glow.";let acc=0;
    m.move=(x,y,dx,dy)=>{if(!near(x,y,140))return;acc+=Math.hypot(dx,dy);if(Math.random()<.35)spark(x,y);if(acc>=260){acc=0;count(x,y)}};
    m.tap=()=>fx.say("Keep your finger down and rub.");
    m.draw=g=>ring(g,tx,ty,48,(m.n+acc/260)/need);
  }else if(kind==="hold"){
    m.hint="Press and hold on the picture.";let at=0,hx=0,hy=0;
    m.down=(x,y)=>{at=performance.now();hx=x;hy=y};m.up=()=>{at=0};
    m.tap=()=>fx.say("Hold your finger down a little longer.");
    m.draw=g=>{if(!at)return;const p=(performance.now()-at)/1100;ring(g,hx,hy,46,p,9);if(p>=1){at=0;count(hx,hy)}};
  }else if(kind==="shake"){
    m.hint="Drag the charm quickly side to side. Three taps work too.";let ox=0,dir=0,ext=0,turns=0,taps=0;
    const shake=()=>{turns=0;taps=0;count(tx,ty)};
    m.down=x=>{ox=x;ext=x;dir=0;turns=0};
    m.move=(x,y,dx,dy,sx,sy)=>{fx.shell(Math.max(-34,Math.min(34,(x-sx)*.3)),Math.max(-20,Math.min(20,(y-sy)*.2)));
      const d=Math.sign(dx);if(d&&d!==dir){if(dir&&Math.abs(x-ext)>26){turns++;fx.blip(300+turns*60,.06)}dir=d;ext=x}if(turns>=4)shake()};
    m.up=()=>fx.shell(0,0);
    m.tap=(x,y)=>{taps++;spark(x,y);fx.blip(420+taps*80,.1);if(taps>=3)shake();else fx.say(`${taps} of 3 taps`)};
    fx.button("Shake it for me",shake);
  }else if(kind==="trace"){
    const P=find.path.map(p=>[p[0]*K,p[1]*K]);let i=0;m.tx=P[0][0];m.ty=P[0][1];
    m.hint="Slide your finger from star to star, in order.";
    const reach=(x,y)=>{if(i<P.length&&dist(x,y,P[i][0],P[i][1])<38){spark(P[i][0],P[i][1]);fx.blip(440+i*120,.16);i++;if(i>=P.length)finish()}};
    m.down=reach;m.move=reach;m.tap=reach;
    m.draw=(g,t)=>{g.strokeStyle="#f0c86e";g.lineWidth=4;g.beginPath();for(let k=0;k<i;k++)g.lineTo(P[k][0],P[k][1]);g.stroke();
      P.forEach((p,k)=>star(g,p[0],p[1],k<i?13:k===i?15+3*Math.sin(t*6):10,k<=i?"#ffe9a6":"rgba(255,233,166,.45)"))};
  }else if(kind==="tilt"){
    const gx=find.to[0]*K,gy=find.to[1]*K;let bx=tx,by=ty,held=false;
    m.hint="Drag the ball of light into the ring.";
    const check=()=>{if(dist(bx,by,gx,gy)<28){bx=gx;by=gy;held=false;spark(gx,gy);fx.blip(880,.3);finish()}};
    m.down=(x,y)=>{held=dist(x,y,bx,by)<70};m.up=()=>{held=false};
    m.move=(x,y)=>{if(!held)return;bx=x;by=Math.min(270,y);check()};
    m.tap=()=>{const d=dist(bx,by,gx,gy),s=Math.min(d,dist(tx,ty,gx,gy)/3+1);if(d>0){bx+=(gx-bx)/d*s;by+=(gy-by)/d*s}fx.blip(500,.08);check()};
    m.draw=(g,t)=>{ring(g,gx,gy,26+2*Math.sin(t*4),0,5);const r=g.createRadialGradient(bx,by,2,bx,by,30);r.addColorStop(0,"rgba(255,248,200,1)");r.addColorStop(.45,"rgba(255,214,110,.85)");r.addColorStop(1,"rgba(255,214,110,0)");g.fillStyle=r;g.beginPath();g.arc(bx,by,30,0,7);g.fill()};
  }else if(kind==="rhythm"){
    const beats=find.beats;let state="wait",at=0,taps=[],tries=0,slow=1,flash=0,lit=0,timers=[];
    const demo=wait=>{timers.forEach(clearTimeout);state="demo";lit=0;taps=[];fx.say("Listen to the beat...");
      timers=beats.map((b,k)=>setTimeout(()=>{if(m.over)return;flash=performance.now();lit=k+1;fx.blip([523,587,659,784][k],.15)},wait+b*slow));
      timers.push(setTimeout(()=>{if(m.over)return;state="listen";lit=0;fx.say("Now you tap it back.")},wait+beats[beats.length-1]*slow+450))};
    m.hint="Listen, then tap the same beat back.";
    m.tap=(x,y)=>{if(state!=="listen")return;taps.push(performance.now());lit=taps.length;spark(tx,ty);fx.blip([523,587,659,784][lit-1],.13);
      if(taps.length<beats.length)return;tries++;
      const ok=beats.every((b,k)=>!k||Math.abs(taps[k]-taps[k-1]-(b-beats[k-1])*slow)<=Math.max(350,.4*(b-beats[k-1])*slow));
      if(ok||tries>=3)return finish();slow=Math.min(1.8,slow*1.2);fx.say("Nearly! Here it is again.");demo(900)};
    m.start=()=>demo(1300);m.stop=()=>timers.forEach(clearTimeout);
    fx.button("Hear the beat again",()=>demo(200));
    m.draw=()=>{};
    m.draw=g=>{const e=performance.now()-flash;if(e<420)ring(g,tx,ty,26+e/10,1,5);ring(g,tx,ty,34,0,4);
      beats.forEach((b,k)=>{g.fillStyle=k<lit?"#f0c86e":"rgba(255,250,240,.45)";g.beginPath();g.arc(tx+(k-(beats.length-1)/2)*24,ty+54,k<lit?8:6,0,7);g.fill()})};
  }else if(kind==="blow"){
    m.hint="The charm listens for a puff of breath. Here, tap three times.";let fill=0,shown=0;
    m.tap=(x,y)=>{fill=Math.min(1,fill+.34);spark(x,y);fx.blip(300+fill*400,.2);if(fill>=1)finish()};
    m.draw=g=>{shown+=(fill-shown)*.2;ring(g,tx,ty,46,shown,8)};
  }else if(kind==="choice"){
    const x2=find.x2*K,y2=find.y2*K;m.hint="Two paths. Tap whichever one you like.";
    m.tap=(x,y)=>{const a=dist(x,y,tx,ty),b=dist(x,y,x2,y2);if(Math.min(a,b)>85)return miss();spark(x,y);fx.blip(700,.2);finish(a<=b?0:1)};
    m.draw=(g,t)=>{ring(g,x2,y2,30+3*Math.sin(t*5),0,5);ring(g,tx,ty,30+3*Math.sin(t*5+2),0,5)};
  }
  m.overlay=(g,t)=>{if(m.draw&&!m.over)m.draw(g,t);const now=performance.now();m.sparks=m.sparks.filter(s=>now-s.at<500);
    for(const s of m.sparks){const u=(now-s.at)/500;for(let k=0;k<6;k++){const a=k*1.047+s.at;star(g,s.x+Math.cos(a)*u*44,s.y+Math.sin(a)*u*44,7*(1-u)+1,"#ffe9a6")}}};
  return m;
}
window.charmMoves={make,kindOf,NAMES,ring,star};
})();
