/* A simpler web version of two recipes of the charm's cooking class: the same steps in the same order. */
(function(){"use strict";
const {ring,star}=charmMoves,W=466;
const STEPS={cookies:["add","sift","roll","cut","bake","top"],cocoa:["add","heat","pour","top","blow"]};
const TITLE={cookies:"Star cookies",cocoa:"Cocoa"},WANT={cookies:6,cocoa:5};
const ITEMS={cookies:[["butter","#ffd65a"],["sugar","#eef0fc"],["egg","#f0d8b0"]],cocoa:[["milk","#fcfcf6"],["cocoa","#8a5236"],["sugar","#eef0fc"]]};
const SLOT=[[112,178],[233,152],[354,178]],PIECE=[[153,300],[233,316],[313,300]];
const CUE={add:"Tap each thing.",sift:"Slide side to side.",roll:"Slide the pin side to side.",cut:"Tap the dough three times.",bake:"Tap the oven.",
  heat:"Press and hold.",pour:"Press and hold.",top:"Tap to drop them on.",blow:"No microphone here: tap to blow."};

function make(recipe,fx){
  const id=recipe.id,steps=STEPS[id];let si=0,work=0,added=[],cut=[],drops=[],bakeAt=0,held=false,px=233,doneAt=0,last=performance.now();
  const c={id,title:TITLE[id],over:false};
  const line=()=>si<steps.length?recipe.steps[si]||recipe.ready:recipe.done;
  const cue=()=>fx.say(si<steps.length?`Step ${si+1} of ${steps.length}. ${CUE[steps[si]]}`:"Done! Pick another recipe below.");
  function next(){si++;work=0;doneAt=0;held=false;fx.blip(784,.12);setTimeout(()=>fx.blip(1175,.2),120);if(si>=steps.length)c.over=true;fx.line(line());cue()}
  const finish=()=>{if(!doneAt){doneAt=performance.now();work=1}};
  const add=v=>{work=Math.min(1,work+v);if(work>=1)finish()};
  c.line=line;c.cue=cue;
  c.down=(x,y)=>{held=true;px=x};c.up=()=>{held=false};
  c.move=(x,y,dx,dy)=>{if(c.over||doneAt)return;const s=steps[si];px=x;if(s==="sift")add(Math.abs(dx)/1100);if(s==="roll")add(Math.abs(dx)/1500)};
  c.tap=(x,y)=>{if(c.over||doneAt)return;const s=steps[si];
    if(s==="add"){const k=SLOT.findIndex((p,i)=>!added.some(a=>a.k===i)&&Math.hypot(x-p[0],y-p[1])<70);if(k>=0){added.push({k,at:performance.now()});fx.blip(440+added.length*120,.12);if(added.length>=3)setTimeout(finish,600)}}
    else if(s==="sift"||s==="roll")add(.14);
    else if(s==="cut"){const k=PIECE.findIndex((p,i)=>cut.indexOf(i)<0&&Math.hypot(x-p[0],y-p[1])<55);if(k>=0){cut.push(k);fx.blip(262,.1);if(cut.length>=3)finish()}}
    else if(s==="bake"){if(!bakeAt){bakeAt=performance.now();fx.blip(1047,.05)}}
    else if(s==="top"){drops.push({x:Math.max(130,Math.min(336,x)),y:id==="cocoa"?248+Math.random()*16:288+Math.random()*34,at:performance.now()});fx.blip(600+drops.length*80,.1);work=drops.length/WANT[id];if(drops.length>=WANT[id])finish()}
    else if(s==="blow"){add(.34);fx.blip(300,.2)}
    else fx.say("Keep your finger held down.")};

  const ell=(g,x,y,rx,ry,col)=>{g.fillStyle=col;g.beginPath();g.ellipse(x,y,rx,ry,0,0,7);g.fill()};
  const box=(g,x,y,w,h,r,col)=>{g.fillStyle=col;g.beginPath();g.roundRect?g.roundRect(x,y,w,h,r):g.rect(x,y,w,h);g.fill()};
  function item(g,kind,col,x,y){
    if(kind==="egg")ell(g,x,y,25,33,col);else if(kind==="butter"){box(g,x-38,y-22,76,44,8,col);box(g,x-38,y-22,76,12,6,"#ffe482")}
    else if(kind==="milk"){box(g,x-24,y-30,48,64,10,"#5082dc");box(g,x-24,y-8,48,20,0,col)}
    else{box(g,x-28,y-28,56,60,14,"rgba(210,225,255,.45)");box(g,x-22,y-8,44,36,9,col);box(g,x-20,y-38,40,12,4,"#c0392b")}
    g.fillStyle="#fbe9c3";g.font="700 15px Verdana,sans-serif";g.textAlign="center";g.fillText(kind,x,y+54)}
  function bowl(g,mix){g.fillStyle=id==="cocoa"?"#8a8fa8":"#7fa8e0";g.beginPath();g.ellipse(233,282,104,74,0,0,3.1416);g.fill();ell(g,233,282,104,27,"#e9eefb");ell(g,233,284,92,21,mix||"#3a3450")}
  function mug(g,fill){box(g,168,238,130,128,18,"#e9dcc3");g.strokeStyle="#e9dcc3";g.lineWidth=14;g.beginPath();g.arc(300,296,28,-1.4,1.4);g.stroke();
    ell(g,233,242,65,17,"#c9bca3");if(fill>0){g.globalAlpha=Math.min(1,fill*3);ell(g,233,252-fill*8,56,13,"#7c482e");g.globalAlpha=1}}
  function cookie(g,k,baked){const p=PIECE[k];star(g,p[0],p[1],40,baked?"#d69650":"#f0d6a0")}
  function oven(g,glow){box(g,112,206,242,164,18,"#8a8fa8");box(g,136,244,194,104,12,"#241a2c");
    if(glow>0){g.globalAlpha=.25+.45*glow;box(g,136,244,194,104,12,"#ff9a3c");g.globalAlpha=1}for(let k=0;k<4;k++)ell(g,150+k*55,224,8,8,"#e9eefb");
    for(let k=0;k<3;k++)star(g,170+k*63,300,23,glow>.7?"#d69650":"#f0d6a0")}

  c.draw=(g,t)=>{
    const now=performance.now(),dt=Math.min(.05,(now-last)/1000);last=now;const s=steps[si]||"serve";
    if(!doneAt&&held&&(s==="heat"||s==="pour"))add(dt/(s==="heat"?1.6:1.5));
    if(s==="bake"&&bakeAt&&!doneAt){work=Math.min(1,(now-bakeAt)/4000);if(work>=1){bakeAt=0;finish()}}
    if(doneAt&&now-doneAt>900)next();
    const sky=g.createLinearGradient(0,0,0,466);sky.addColorStop(0,"#4a2630");sky.addColorStop(1,"#7a4232");g.fillStyle=sky;g.fillRect(0,0,W,W);
    box(g,0,356,W,110,0,"#9a6c44");box(g,0,356,W,8,0,"#c9a070");
    for(let k=0;k<12;k++)ell(g,22+k*39,30+Math.sin(k*1.4)*9,5,5,`hsla(${k*67%360},85%,68%,${.6+.4*Math.sin(t*3+k)})`);
    const now_=steps[si];
    if(now_==="add"){if(id==="cocoa"){box(g,150,350,166,16,6,"#3a3440")}bowl(g,added.length?ITEMS[id][added[added.length-1].k][1]:null);
      ITEMS[id].forEach((it,k)=>{const a=added.find(q=>q.k===k);if(!a)return item(g,it[0],it[1],SLOT[k][0],SLOT[k][1]+4*Math.sin(t*3+k*2));
        const u=(now-a.at)/520;if(u<1)item(g,it[0],it[1],SLOT[k][0]+(233-SLOT[k][0])*u,SLOT[k][1]+(270-SLOT[k][1])*u-130*u*(1-u))})}
    else if(s==="sift"){bowl(g,"#f0e6cc");ell(g,233,286,86*work,20*work,"#faf7ee");const sx=Math.max(150,Math.min(316,px));box(g,sx-62,180,124,30,12,"#c4ccd8");
      for(let k=0;k<26;k++){const u=(t*1.4+k*.37)%1;if(held||work>0)ell(g,sx-50+(k*37)%100,212+u*60,2.4,2.4,`rgba(255,250,240,${1-u})`)}}
    else if(s==="roll"){ell(g,233,312,92+68*work,52-16*work,"#f0d6a0");const x=Math.max(120,Math.min(346,held?px:233+60*Math.sin(t*3)));box(g,x-20,236,40,150,19,"#b98a55");box(g,x-7,214,14,196,7,"#8a5a33")}
    else if(s==="cut"){ell(g,233,312,160,56,"#f0d6a0");for(let k=0;k<3;k++){if(cut.indexOf(k)>=0){star(g,PIECE[k][0],PIECE[k][1],44,"#b9824a");cookie(g,k)}else ring(g,PIECE[k][0],PIECE[k][1],36,0,3)}}
    else if(s==="bake")oven(g,work);
    else if(s==="heat"){box(g,140,350,186,18,6,"#3a3440");if(held)for(let k=0;k<7;k++){const f=Math.sin(t*14+k)*7;g.fillStyle=k%2?"#ff9a3c":"#ffd36b";g.beginPath();g.moveTo(162+k*22,352);g.lineTo(173+k*22,322+f);g.lineTo(184+k*22,352);g.fill()}bowl(g,"#7c482e")}
    else if(s==="pour"){mug(g,work);if(held&&!doneAt)box(g,226,130,14,118,7,"#7c482e");g.save();g.translate(278,118);g.rotate(-.7);g.fillStyle="#8a8fa8";g.beginPath();g.ellipse(0,0,56,38,0,0,3.1416);g.fill();g.restore()}
    else if(id==="cookies"){ell(g,233,322,166,56,"#c4ccd8");for(let k=0;k<3;k++)cookie(g,k,true);drops.forEach((d,k)=>{const u=Math.min(1,(now-d.at)/400);ell(g,d.x,d.y-110*(1-u*u),8,6,["#e74c3c","#2ecc71","#f1c40f","#4aa3e8"][k%4])})}
    else{mug(g,1);drops.forEach(d=>{const u=Math.min(1,(now-d.at)/400);box(g,Math.max(188,Math.min(262,d.x))-12,d.y-16-120*(1-u*u),24,20,7,"#fff8f0")});
      if(s!=="top"){const hot=s==="blow"?1-work:0;for(let k=0;k<3;k++){const u=(t*.7+k*.33)%1;ell(g,200+k*34+(1-hot)*u*40,226-u*100,10,13,`rgba(255,255,255,${.5*hot*(1-u)})`)}}}
    if(s==="serve")for(let k=0;k<8;k++){const a=k*.785+t*.8;star(g,233+Math.cos(a)*176,276+Math.sin(a)*100,8,k%2?"#fff":"#ffd400")}
    else{if(s!=="add"&&s!=="cut")ring(g,233,420,17,work,5);for(let k=0;k<steps.length;k++)ell(g,233+(k-(steps.length-1)/2)*20,448,5,5,k<si?"#f0c86e":"rgba(251,233,195,.3)")}
  };
  return c;
}
window.charmCook={make,STEPS,TITLE};
})();
