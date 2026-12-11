/* More friends for the acts (v1.23): twelve small scenes, each over its day's own picture held still (so a clip
   stores only the friend's tiles, CONTRACTS SPV2), each with a found state (o: seconds since the move was done).
   THE RULES of story.mjs hold: round, bright, smiling; nobody chased, cold, lost or hungry; no fire, no teeth.
   Loops run on mW(t), so every idle motion closes in the 2 s clip. Registered after 27 (its helpers), before 29. */
const mW=t=>t*Math.PI;
const mEye=(g,x,y,r,shut)=>{if(shut){g.strokeStyle="#1a1430";g.lineWidth=r*.5;g.beginPath();g.arc(x,y-r*.2,r*.8,.3,2.84);g.stroke();return}
  blob(g,"#fff",x,y,r,r);blob(g,"#1a1430",x+r*.15,y+r*.1,r*.6,r*.65);blob(g,"#fff",x+r*.4,y-r*.3,r*.25,r*.25)};
const mTwinkle=(g,t,P,a)=>P.forEach(([x,y,r],i)=>cSpark(g,x,y,r||2.4,a*(.55+.45*Math.sin(t*7+i*2))));
const MORE={
 // Dec 4: an owlet who naps in a teacup on the tower wall. Hold: she hops out and bows.
 owlet(g,t,o){const op=o!=null,p=op?cE((o-.2)/.6):0,bow=op?Math.sin(Math.PI*clamp((o-.95)/.45)):0,peek=!op&&(t%2)>1.35,
   ox=107+19*p,oy=115-13*Math.sin(Math.PI*p)+6*p+(op?0:.8*Math.sin(mW(t)));
   g.fillStyle="#2c3048";g.fillRect(90,130,46,4);g.fillStyle="#f4f7fb";g.fillRect(90,128.5,46,2);                 // a snowy ledge
   cGlow(g,112,116,26,"rgba(255,226,170,.38)");
   const bird=()=>{g.save();g.translate(ox,oy+9);g.rotate(.4*bow);g.translate(0,-9);
     blob(g,"#cdb48e",0,0,9.5,9.5);blob(g,"#f3e6cc",0,3,6,5.5);for(const d of[-1,1]){tri(g,"#cdb48e",[d*3,-7],[d*7.5,-12.5],[d*8,-5]);blob(g,"#b89a70",d*9,2,2.6,4.6)}
     blob(g,"#f6ecd8",-3.6,-2,3.9,3.9);blob(g,"#f6ecd8",3.6,-2,3.9,3.9);
     mEye(g,-3.6,-2,2.5,!op);mEye(g,3.6,-2,2.5,!op&&!peek);
     tri(g,"#f29b3a",[-1.5,.6],[1.5,.6],[0,3.2]);cBlush(g,0,1,.9);g.restore()};
   const cup=()=>{g.fillStyle="#f6f3ea";g.beginPath();g.moveTo(96,116);g.lineTo(118,116);g.quadraticCurveTo(117,129,112,129);g.lineTo(102,129);g.quadraticCurveTo(97,129,96,116);g.fill();
     g.strokeStyle="#f6f3ea";g.lineWidth=2;g.beginPath();g.arc(95,121,4,1.2,5);g.stroke();g.fillStyle="#7fa8e0";g.fillRect(97.2,119.5,19.6,2.2);blob(g,"#e3ddcf",107,116,11,1.6)};
   if(p<.45){bird();cup()}else{cup();bird()}
   if(!op)for(let i=0;i<2;i++){const q=(t*.5+i/2)%1;g.fillStyle="rgba(255,246,220,"+(1-q).toFixed(2)+")";g.font="bold "+(6+q*4).toFixed(1)+"px sans-serif";g.fillText("z",118+q*8,104-q*16)}
   else{cBurst(g,ox,oy,clamp((o-.5)/.6),"255,236,170",12,32);if(o>1)mTwinkle(g,t,[[ox-13,oy-14],[ox+13,oy-10],[ox+2,oy-22]],clamp((o-1)/.3))}
   return[112,116]},
 // Dec 6: a pixie shining the boots for Saint Nicholas. Rub: the boots gleam and she twirls.
 pixie(g,t,o){const op=o!=null,k=op?cE(o/.7):0,tw=op?clamp(o/.9):1,x=165,y=122-(op?7*Math.sin(Math.PI*tw):0),sc=op&&tw<1?Math.cos(tw*6.283*1.5):1,
   rub=op?0:Math.sin(mW(t)*4),hx=op?x+9:155.6+1.7*rub,hy=op?y-16-2*Math.sin(t*12):123.4+Math.cos(mW(t)*4);
   cGlow(g,x,y-6,20,"rgba(190,255,220,.35)");
   if(k>0){g.save();g.globalAlpha=k;g.strokeStyle="rgba(255,255,255,.75)";g.lineWidth=2.2;g.lineCap="round";
     for(const bx of[92,134]){g.beginPath();g.moveTo(bx-5,98);g.lineTo(bx-5,120);g.stroke();g.beginPath();g.moveTo(bx+10,128);g.lineTo(bx+18,129);g.stroke()}g.restore();
     mTwinkle(g,t,[[127,100,3.4],[100,112,2.8],[148,127,3],[86,96,2.4]],k)}
   g.save();g.translate(165,128);g.scale(1.5,1.5);g.translate(-165,-128);                                                // big enough to see
   g.save();g.translate(x,y);g.scale(sc,1);
   const fl=.5+.5*Math.abs(Math.sin(t*18));g.fillStyle="rgba(225,245,255,.8)";for(const d of[-1,1]){g.beginPath();g.ellipse(d*6,-6,5.5,2.2*fl+.6,d*.5,0,7);g.fill()}
   g.fillStyle="#58c79a";g.beginPath();g.moveTo(-6,5);g.quadraticCurveTo(0,-9,6,5);g.closePath();g.fill();blob(g,"#3a8f6c",-2.5,6,2,1.4);blob(g,"#3a8f6c",2.5,6,2,1.4);
   blob(g,"#ffe2c6",0,-9,5.6,5.4);tri(g,"#e2574c",[-5.6,-11.5],[5.6,-11.5],[1.5,-23]);blob(g,"#fff6d0",1.6,-23,1.6,1.6);
   cEyes(g,0,-9,.62,true);cBlush(g,0,-8.6,.6);cSmile(g,0,-7.4,.55);g.restore();
   g.strokeStyle="#ffe2c6";g.lineWidth=1.8;g.lineCap="round";g.beginPath();g.moveTo(x-4*sc,y-2);g.lineTo(hx,hy);g.stroke();blob(g,"#fff",hx,hy,3.2,2.4);   // her arm and the cloth
   if(!op)for(let i=0;i<3;i++){const q=(t*.5+i/3)%1;blob(g,"rgba(255,255,255,"+(.7*(1-q)).toFixed(2)+")",153+i*2,121-q*8,1.1,1.1)}
   g.restore();return[134,112]},
 // Dec 8: a gold frog on a stool by the cauldron. Three taps: three hops, then a ride in a bubble.
 honeyfrog(g,t,o){const op=o!=null,x=197,hops=op&&o<.6?Math.abs(Math.sin(o/.6*Math.PI*3))*7:0,b=op?cE((o-.6)/.3):0,up=op?cE((o-.75)/.7):0,
   idle=op?0:Math.max(0,Math.sin(mW(t)))*3,y=107-hops-idle-22*up+(up>=1?1.5*Math.sin(t*3):0);
   g.fillStyle="#4a2f1c";g.fillRect(183,118,4,26);g.fillRect(208,118,4,26);g.fillStyle="#7a5232";g.fillRect(178,113,39,6);g.fillStyle="#9a6c44";g.fillRect(178,113,39,1.6);   // a stool
   cGlow(g,x,104,22,"rgba(255,220,120,.4)");
   if(!op)for(let i=0;i<3;i++){const q=(t*.5+i/3)%1,bx=176+i*16+3*Math.sin(q*6+i),by=96-q*40;g.strokeStyle="rgba(255,236,170,"+(.8*(1-q)).toFixed(2)+")";g.lineWidth=1;
     g.beginPath();g.arc(bx,by,3+i,0,7);g.stroke()}
   g.save();g.translate(x,y);const sq=1+.05*Math.sin(mW(t)*2);g.scale(1/sq,sq);
   for(const d of[-1,1]){blob(g,"#d99a2b",d*9,3,4.6,3);blob(g,"#f2c14e",d*5.5,-6.5,3.8,3.8);mEye(g,d*5.5,-7,2.3,false)}
   blob(g,"#f2c14e",0,0,10.5,7.5);blob(g,"#fff3c4",0,2.6,6.5,4);blob(g,"#d99a2b",-5,-2.5,1.5,1.1);blob(g,"#d99a2b",6,-1,1.2,.9);
   cBlush(g,0,-1.6,1.1);cSmile(g,0,-1.6,1.1);g.restore();
   if(b>0){g.save();g.globalAlpha=b;blob(g,"rgba(255,225,130,.2)",x,y-1,17*b,17*b);g.strokeStyle="rgba(255,244,200,.95)";g.lineWidth=1.3;g.beginPath();g.arc(x,y-1,17*b,0,7);g.stroke();
     blob(g,"rgba(255,255,255,.75)",x-8,y-10,3.6,2.2);g.restore();mTwinkle(g,t,[[x-22,y+6],[x+21,y-4],[x+4,y+24]],up)}
   return[197,104]},
 // Dec 9: a snail on the glasshouse sill, a little garden on its shell. Tiptoe closer: it peeks out and the bud blooms.
 gardensnail(g,t,o){const op=o!=null,k=op?cE((o-.15)/.6):0,bl=op?cE((o-.6)/.6):0,x=54+(op?0:2.5*Math.sin(mW(t))),y=121,wob=op?0:.04*Math.sin(mW(t)*2);
   cGlow(g,56,110,26,"rgba(210,255,200,.36)");
   blob(g,"#ead2a8",x+3+5*k,y-1,13+4*k,3.4);                                                                     // its foot
   if(k>0){const hx=x+15+8*k,hy=y-5-3*k;blob(g,"#ead2a8",hx,hy,5,5);g.strokeStyle="#ead2a8";g.lineWidth=1.5;
     for(const d of[-1,1]){const ex=hx+d*3+1,ey=hy-9*k-1;g.beginPath();g.moveTo(hx+d*2,hy-3);g.lineTo(ex,ey);g.stroke();blob(g,"#fff",ex,ey,2,2);blob(g,"#1a1430",ex+.3,ey,1.1,1.1)}
     cBlush(g,hx+1,hy+.5,.6);cSmile(g,hx+1,hy+.6,.7)}
   g.save();g.translate(x,y-12);g.rotate(wob);
   blob(g,"#b9794a",0,0,12,11.5);blob(g,"#d39a66",-1,-1,8.5,8);blob(g,"#b9794a",-1,-1,5,4.8);blob(g,"#d39a66",-1.5,-1,2.2,2.2);                  // the shell, in rings
   for(const[mx,my,r]of[[-6,-9,4.5],[1,-11.5,5],[7,-8,4]])blob(g,"#5aa55e",mx,my,r,r*.7);blob(g,"#7cc47a",0,-12.5,3,1.6);                       // moss
   g.strokeStyle="#3f8a4a";g.lineWidth=1.3;g.beginPath();g.moveTo(1,-13);g.lineTo(1,-19);g.stroke();
   if(bl<=0)blob(g,"#f08aa6",1,-21,2.2,3);else{for(let i=0;i<5;i++){const a=i*1.2566-1.5708;blob(g,"#f59ab4",1+Math.cos(a)*4.4*bl,-21+Math.sin(a)*4.4*bl,3.2*bl+.8,3.2*bl+.8)}blob(g,"#ffe58a",1,-21,2.2,2.2)}
   g.restore();
   if(op){cBurst(g,x+1,y-33,clamp((o-.7)/.6),"255,214,230",10,26);if(o>1.1)mTwinkle(g,t,[[x-11,y-40],[x+14,y-36],[x+2,y-46]],clamp((o-1.1)/.3))}
   return[56,110]},
 // Dec 11: two wooden spoons in a mixing bowl. Shake: they dance a jig round it.
 spoons(g,t,o){const op=o!=null,k=op?clamp(o/1.5):0;
   cGlow(g,56,104,30,"rgba(255,214,150,.36)");
   for(let i=0;i<2;i++){const d=i?1:-1,ph=k*6.283,bx=56+d*9*Math.cos(ph),hop=op?Math.abs(Math.sin(o*8.4+i*1.57))*7*Math.sin(Math.PI*Math.min(1,k*1.05)):0,
     a=op?d*.22+.45*Math.sin(o*8.4+i*3.14)*Math.sin(Math.PI*k):d*.22+.07*Math.sin(mW(t)*2+i*3.14);
     g.save();g.translate(bx,122-hop);g.rotate(a);g.fillStyle="#b98a55";g.fillRect(-1.8,-30,3.6,30);blob(g,"#cfa06a",0,-37,7,9);blob(g,"#ddb580",-1.5,-39,4,5);
     cEyes(g,0,-38,.62,true);cBlush(g,0,-37.4,.62);cSmile(g,0,-36,.6);g.restore()}
   g.fillStyle="#e9dcc3";g.beginPath();g.moveTo(34,119);g.quadraticCurveTo(38,145,56,145);g.quadraticCurveTo(74,145,78,119);g.closePath();g.fill();                 // the bowl, in front
   g.fillStyle="#7fa8e0";g.fillRect(36.5,126,39,2.4);blob(g,"#f6efdc",56,119,22,3.2);
   if(op)for(let i=0;i<4;i++){const q=clamp(o*.9-i*.18);if(q>0&&q<1)cNote(g,36+i*13,96-q*26,1-q)}
   if(op&&o>1.1)mTwinkle(g,t,[[30,100],[82,98],[56,72]],clamp((o-1.1)/.3));
   return[56,106]},
 // Dec 15: three round bugs on the windowsill, humming with the choir, biggest to smallest. Hold: one chord, and they glow.
 humbugs(g,t,o){const op=o!=null,B=[[96,117,10.5,"#e8695c"],[124,119.5,8.6,"#f0b548"],[148,121.5,7,"#63c2ab"]];
   B.forEach(([x,y0,r,c],i)=>{const k=op?cE((o-.22*i)/.35):0,y=y0-(op?2.4*Math.abs(Math.sin(o*6.3)):1.2*Math.max(0,Math.sin(mW(t)+i*2.1))),fl=.35+.65*Math.abs(Math.sin(t*22+i));
     cGlow(g,x,y,r*1.5+r*1.3*k,"rgba(255,226,140,"+(.3+.45*k).toFixed(2)+")");
     g.fillStyle="rgba(230,244,255,.85)";for(const d of[-1,1]){g.beginPath();g.ellipse(x+d*r*.75,y-r*.95,r*.75,r*.36*fl+.5,d*.6,0,7);g.fill()}
     blob(g,c,x,y,r,r*.9);blob(g,"rgba(255,255,255,.3)",x-r*.3,y-r*.45,r*.45,r*.3);blob(g,k>0?"#fff0a8":"#ffd76a",x,y+r*.84,r*.42,r*.28);
     const s=r/8.5;cEyes(g,x,y-r*.12,.72*s,true);cBlush(g,x,y+r*.1,.72*s);
     if(k>.5)blob(g,"#1a1430",x,y+r*.42,1.3*s,1.5*s);else cSmile(g,x,y+r*.2,.7*s);
     if(op){const q=clamp((o-.22*i-.2)/.9);if(q>0&&q<1)cNote(g,x+r+1,y-r-q*20,1-q)}});
   if(!op){const q=(t*.5)%1;cNote(g,110,102-q*14,.8*(1-q))}
   else if(o>1.1)mTwinkle(g,t,[[84,98],[136,100],[160,106]],clamp((o-1.1)/.3));
   return[96,116]},
 // Dec 16: a small painting of a pony. Rub its nose: it trots round its meadow and painted flowers come up.
 pony(g,t,o){const op=o!=null,tr=op?clamp(o/1.05):0,go=op&&tr<1,px=go?188+11*Math.sin(tr*6.283):188,dir=go&&Math.cos(tr*6.283)<0?-1:1,
   bow=op?Math.sin(Math.PI*clamp((o-1.05)/.4))*.0+cE((o-1.1)/.3)*.5:0,nod=op?0:.12*Math.sin(mW(t)),sw=Math.sin(op?t*14:mW(t)*2);
   g.fillStyle="rgba(0,0,0,.3)";g.fillRect(166,81,52,44);g.fillStyle="#c9a241";g.fillRect(164,79,52,44);g.fillStyle="#e2c060";g.fillRect(164,79,52,2);
   g.save();g.beginPath();g.rect(168,83,44,36);g.clip();
   const sk=g.createLinearGradient(0,83,0,108);sk.addColorStop(0,"#9fd0f0");sk.addColorStop(1,"#e4f4fb");g.fillStyle=sk;g.fillRect(168,83,44,36);
   blob(g,"#fff",178,90,6,2.6);blob(g,"#fff",203,93,5,2);blob(g,"#8fd08a",180,120,30,13);blob(g,"#74bf74",204,121,24,12);
   if(op)[[172,114],[180,116],[188,113.5],[196,116],[204,114],[209,116.5]].forEach(([fx,fy],i)=>{const q=cE((o-.12*i-.15)/.35);if(q<=0)return;
     for(let j=0;j<4;j++)blob(g,["#f59ab4","#ffe58a","#fff","#c9a0f0"][i%4],fx+Math.cos(j*1.57)*1.7*q,fy+Math.sin(j*1.57)*1.7*q,1.4*q,1.4*q);blob(g,"#f2b632",fx,fy,.9*q,.9*q)});
   g.save();g.translate(px,104-(go?Math.abs(Math.sin(tr*25))*1.6:0));g.scale(dir,1);
   g.strokeStyle="#f08ab0";g.lineWidth=2.6;g.lineCap="round";g.beginPath();g.moveTo(-8,-1);g.quadraticCurveTo(-13,2+sw,-13,7+sw);g.stroke();      // tail
   g.strokeStyle="#efe2cc";g.lineWidth=2;for(let i=0;i<4;i++){const lx=[-6,-3,4,7][i],a=go?Math.sin(tr*25+i*1.57)*.5:0;g.beginPath();g.moveTo(lx,3);g.lineTo(lx+Math.sin(a)*6,3+Math.cos(a)*7);g.stroke()}
   blob(g,"#fff8ea",0,0,9.5,5.6);g.save();g.translate(7,-2);g.rotate(nod+bow);
   g.strokeStyle="#fff8ea";g.lineWidth=5;g.beginPath();g.moveTo(0,0);g.lineTo(3,-7);g.stroke();blob(g,"#fff8ea",5.5,-9,4.6,3.2);tri(g,"#fff8ea",[2,-11],[3,-15],[5,-11]);
   blob(g,"#f08ab0",.5,-6,2,4.5);blob(g,"#f08ab0",2.5,-11.5,2,1.6);blob(g,"#1a1430",6.5,-9.8,.9,1);blob(g,"rgba(255,140,170,.6)",8,-7.8,1.3,.9);g.restore();
   g.restore();g.restore();
   cGlow(g,190,100,30,"rgba(255,236,170,"+(op?.3:.2)+")");
   if(op&&o>1.1)mTwinkle(g,t,[[166,80,3],[214,82,2.6],[212,122,2.6]],clamp((o-1.1)/.3));else if(!op)cSpark(g,214,81,2.6,.5+.5*Math.sin(mW(t)));
   return[205,96]},
 // Dec 18: an ink blob with a star stamp, on the sorting desk. Hold: it presses the stamp and a gold star stays.
 inkling(g,t,o){const op=o!=null,dn=op?Math.sin(Math.PI*clamp((o-.1)/.5)):0,done=op&&o>.38,joy=op&&o>.7?Math.abs(Math.sin((o-.7)*7.8))*6*clamp((1.5-o)/.3+.2):0,
   x=76,y=101+10*dn-joy+(op?0:2*Math.sin(mW(t))),sq=1-.22*(dn>.85?1:0);
   g.fillStyle="#5a3a22";g.fillRect(36,126,66,22);g.fillStyle="#7a5232";g.fillRect(33,122,72,5);g.fillStyle="#94683f";g.fillRect(33,122,72,1.5);            // the desk
   g.fillStyle="#27305a";g.fillRect(40,111,13,11);g.fillStyle="#3a4680";g.fillRect(39,109.5,15,2.5);blob(g,"#4b57c9",46.5,110,5,1.3);                         // the inkwell
   g.fillStyle="#f6efdc";g.beginPath();g.moveTo(60,121.5);g.lineTo(96,121.5);g.lineTo(92,113);g.lineTo(64,113);g.closePath();g.fill();                       // a letter
   g.strokeStyle="#d8c8a8";g.lineWidth=.8;g.beginPath();g.moveTo(64,113);g.lineTo(78,117.5);g.lineTo(92,113);g.stroke();
   if(done){const q=cE((o-.38)/.25);g.save();g.translate(78,117.5);g.scale(1,.5);star5(g,0,0,5.5*q,"#f2b632");g.restore();cBurst(g,78,116,clamp((o-.38)/.5),"255,226,140",12,30)}
   cGlow(g,x,y-2,20,"rgba(170,190,255,.4)");
   g.fillStyle="#8a5a33";g.fillRect(x-2.2,y+7,4.4,5);g.fillStyle="#6b4428";g.fillRect(x-4.5,y+11,9,2.2);                                                     // its stamp
   g.save();g.translate(x,y);g.scale(2-sq,sq);tri(g,"#5c69dc",[-4,-6],[0,-14],[4,-6]);blob(g,"#5c69dc",0,0,9,8.5);blob(g,"#8f9af2",-3,-3.5,3.4,2.4);
   for(const d of[-1,1])mEye(g,d*3.4,-.5,2.6,false);cBlush(g,0,1.6,.95);cSmile(g,0,2.4,.8);blob(g,"#5c69dc",-8.5,5,2.2,2.2);blob(g,"#5c69dc",8.5,5,2.2,2.2);g.restore();
   if(!op)for(let i=0;i<2;i++){const q=(t*.5+i/2)%1;blob(g,"rgba(120,135,235,"+(.8*(1-q)).toFixed(2)+")",46.5+i*2,108-q*10,1.2,1.5)}
   else if(o>1.1)mTwinkle(g,t,[[60,106],[94,104],[78,84]],clamp((o-1.1)/.3));
   return[76,108]},
 // Dec 19: a little wooden house beside the great clock. Three taps (the clock says three): its brass bird comes out and sings.
 cuckoo(g,t,o){const op=o!=null,k=op?cE(o/.45):0,sw=.16*Math.sin(mW(t)),sing=op?Math.abs(Math.sin(o*8.38)):0;
   cGlow(g,200,92,30,"rgba(255,220,150,.36)");
   for(const[dx,l]of[[-7,20],[7,26]]){g.save();g.translate(200+dx,110);g.rotate(sw*(dx<0?1:-1));g.strokeStyle="#2a1b12";g.lineWidth=.8;g.beginPath();g.moveTo(0,0);g.lineTo(0,l);g.stroke();
     blob(g,"#8a5a33",0,l+3,2.6,4);g.restore()}                                                                                                          // two pine-cone weights
   const wd=g.createLinearGradient(186,0,214,0);wd.addColorStop(0,"#6a3f22");wd.addColorStop(.5,"#8f5a34");wd.addColorStop(1,"#6a3f22");g.fillStyle=wd;g.fillRect(186,80,28,31);
   tri(g,"#4a2c18",[180,82],[200,62],[220,82]);g.fillStyle="#f4f7fb";g.beginPath();g.moveTo(200,62);g.lineTo(190,72);g.quadraticCurveTo(200,68,210,72);g.closePath();g.fill();
   blob(g,"#f6efdc",200,75.5,3.4,3.4);blob(g,"#3a2414",200,75.5,.8,.8);
   arch(g,200,84,15,19);g.fillStyle="#1e120a";g.fill();g.fillStyle="#a8703e";g.fillRect(190,105,20,2.2);                                                    // its door, its perch
   {const by=97-2*k-1.5*sing*(o>.45?1:0),sc=.55+.55*k,bl=!op&&(t%2)>1.75;g.save();g.translate(200+(op?0:2.2),by);g.scale(sc,sc);                    // the brass bird: looking out, then out on her perch
     for(const d of[-1,1]){g.save();g.scale(d,1);g.rotate(-.3-.5*sing);blob(g,"#d9a83e",8,0,5.5,2.6);g.restore()}
     blob(g,"#f2cf6a",0,0,7.5,7);blob(g,"#fff0b0",-2,-2.4,3,2.2);tri(g,"#e8862e",[-1.6,1.6],[1.6,1.6],[0,4.4+2.4*sing]);mEye(g,-2.8,-1.2,1.9,bl);mEye(g,2.8,-1.2,1.9,bl);cBlush(g,0,.6,.85);g.restore()}
   if(op){for(let i=0;i<3;i++){const q=clamp((o-.4-i*.3)/.6);if(q>0&&q<1)cNote(g,214+i*3+q*8,86-q*22-i*2,1-q)}
     if(o>1.1)mTwinkle(g,t,[[180,70],[222,96],[200,54,2]],clamp((o-1.1)/.3))}
   g.fillStyle="#7a4a2a";if(!op)g.fillRect(192.5,86,4.5+.6*Math.sin(mW(t)),17);else g.fillRect(192.5-9*k,86,4.5*(1-k)+1.5,17);                             // the door, ajar, swings aside
   return[200,94]},
 // Dec 21: a hedgehog out stargazing, berries on its back. Rub: each berry lights up gold.
 hedgehog(g,t,o){const op=o!=null,x=60,y=122-(op?3*Math.abs(Math.sin(clamp((o-.9)/.5)*6.283)):0)+(op?0:.6*Math.sin(mW(t))),snf=op?0:.7*Math.sin(mW(t)*3);
   const sn=g.createLinearGradient(0,128,0,150);sn.addColorStop(0,"#8a96bf");sn.addColorStop(1,"#4a5680");g.fillStyle=sn;g.beginPath();g.ellipse(64,153,70,24,0,0,7);g.fill();   // a snowy bank, moonlit
   cGlow(g,x,y-6,30,"rgba(255,214,150,"+(op?.5:.32)+")");
   g.fillStyle="#6e5140";g.beginPath();for(let i=0;i<=12;i++){const a=Math.PI+i/12*Math.PI,rr=i%2?19:15.5;g.lineTo(x-2+Math.cos(a)*rr,y+3+Math.sin(a)*rr*.86)}g.closePath();g.fill();
   blob(g,"#8a6a54",x-2,y-1,14,10);blob(g,"#f0d9b5",x+11,y+1,8.5,6.2);blob(g,"#f0d9b5",x+18.5,y+2.4,4,2.8);blob(g,"#1a1430",x+22+snf*.4,y+2+snf*.3,1.7,1.5);
   mEye(g,x+12.5,y-1.2,2.3,false);blob(g,"rgba(255,140,170,.55)",x+9.5,y+3.4,2,1.3);g.strokeStyle="#1a1430";g.lineWidth=.8;g.beginPath();g.arc(x+16,y+3.6,2.2,.4,2.4);g.stroke();
   blob(g,"#f0d9b5",x-8,y+7.5,3.4,1.8);blob(g,"#f0d9b5",x+6,y+7.5,3.4,1.8);
   [[-13,-5],[-7,-11],[1,-12.5],[8,-9],[-2,-5],[-10,1]].forEach(([dx,dy],i)=>{const q=op?cE((o-.1-.14*i)/.3):0,bx=x+dx,by=y+dy;
     if(q>0)cGlow(g,bx,by,7*q+1.2*Math.sin(t*6+i),"rgba(255,220,120,.8)");blob(g,q>.4?"#ffd75a":"#d2546c",bx,by,2.7,2.7);blob(g,"rgba(255,255,255,.7)",bx-.8,by-.9,.9,.7)});
   if(!op)cSpark(g,x+1,y-19,2.2,.4+.4*Math.sin(mW(t)));else if(o>1)mTwinkle(g,t,[[x-22,y-16],[x+14,y-22],[x-4,y-27]],clamp((o-1)/.3));
   return[62,116]},
 // Dec 22: three pinecone folk in the Christmas tree. Tiptoe closer: they pop up, wave, and hang a gold star.
 conekins(g,t,o){const op=o!=null,P=[[98,104],[143,84],[114,128]];
   cGlow(g,98,98,24,"rgba(255,226,150,.36)");
   P.forEach(([x,y],i)=>{const k=op?cE((o-.15*i)/.4):.42+.2*Math.sin(mW(t)+i*2.1),by=y-11*k,wv=op?Math.sin(o*11+i)*.6:0;
     g.save();g.translate(x,y+3);g.scale(1.4,1.4);g.translate(-x,-y-3);g.save();g.beginPath();g.rect(x-16,y-34,32,35);g.clip();
     for(const d of[-1,1]){g.save();g.translate(x+d*5.5,by+1);g.rotate(d*(-.9-wv*(op?1:0))*(op?k:.2));g.strokeStyle="#6b4428";g.lineWidth=1.6;g.lineCap="round";g.beginPath();g.moveTo(0,0);g.lineTo(d*6,0);g.stroke();g.restore()}
     blob(g,"#8a5a33",x,by,6.8,8.6);for(let r=0;r<3;r++)for(let c=-1;c<=1;c++){g.strokeStyle="#5f3c20";g.lineWidth=.9;g.beginPath();g.arc(x+c*4+(r%2)*2-1,by+2+r*2.6,2.1,.2,2.9);g.stroke()}
     blob(g,"#a8703e",x,by-3.4,5.4,4.4);for(const d of[-1,1])mEye(g,x+d*2.5,by-3.6,1.9,false);cBlush(g,x,by-2.2,.62);cSmile(g,x,by-2,.5);
     blob(g,"#4f9a54",x+1,by-9.5,2.6,1.3);g.restore();
     blob(g,"#1f6a3f",x,y+3,13,4.2);blob(g,"#2a8050",x-3,y+2,7,2.4);g.restore()});                                                                              // the bough it peeks over
   if(op){const q=cE((o-.55)/.5),sx=112,sy=86-12*q;cGlow(g,sx,sy,9+2*Math.sin(t*6),"rgba(255,236,150,.8)");star5(g,sx,sy,2+3.6*q,"#ffd75a");
     if(o>1.05)mTwinkle(g,t,[[86,82],[124,74],[150,66],[128,112]],clamp((o-1.05)/.3))}
   return[98,100]},
 // The elf on the snowy hill. Hold their hand: the lantern's light draws a heart in the air.
 tailtrick(g,t,o){const op=o!=null,k=op?clamp((o-.15)/1):0;
   night(g,0,190);g.save();g.translate(14,52);g.scale(.42,.42);workshop(g,0,1);g.restore();
   const sn=g.createLinearGradient(0,128,0,160);sn.addColorStop(0,"#eef3fb");sn.addColorStop(1,"#b9c6de");g.fillStyle=sn;g.beginPath();g.ellipse(120,196,170,62,0,0,7);g.fill();
   const pt=Math.floor(t*7.5)/7.5;g.save();g.translate(63.6,36.8);g.scale(.8,.8);drawFriend(g,pt,{bare:true,happy:op&&o>.2});g.restore();   // WHY 7.5 fps: the whole body is many tiles
   const H=a=>{const s=Math.sin(a),c=Math.cos(a);return[196+15.5*s*s*s,58-(12.6*c-4.8*Math.cos(2*a)-1.9*Math.cos(3*a)-Math.cos(4*a))]};
   if(!op){const a=mW(t);cSpark(g,187+8*Math.cos(a),96+7*Math.sin(a),2.2,.8);cSpark(g,187-8*Math.cos(a),96-7*Math.sin(a),1.6,.6)}
   else if(k>0){g.save();g.lineCap="round";g.lineJoin="round";
     for(const[w,c]of[[8,"rgba(255,200,80,.3)"],[3.4,"#ffc94a"],[1.2,"#fff3c0"]]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();for(let i=0;i<=40*k;i++){const p=H(Math.PI+i/40*6.283);i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])}g.stroke()}
     g.restore();const p=H(Math.PI+k*6.283);if(k<1)cSpark(g,p[0],p[1],4,1);else{blob(g,"rgba(255,226,140,"+(.16+.06*Math.sin(t*5)).toFixed(2)+")",196,57,12,11);mTwinkle(g,t,[[174,44],[219,50],[196,30,2],[212,76,2]],clamp((o-1.15)/.25))}}
   return[150,134]},
};
const MORE_ON={owlet:"owlery",pixie:"boots",honeyfrog:"cauldron",gardensnail:"rose",spoons:"ginger",humbugs:"window",pony:"knight",inkling:"parcel",cuckoo:"clock",
  hedgehog:"longnight",conekins:"tree",tailtrick:null};
// Big enough to see on a 44 mm screen: a scene drawn 1.25-1.35x about a point on its floor ([x, y, scale, shift left]).
const MORE_ZOOM={owlet:[112,131,1.3],honeyfrog:[197,144,1.35],gardensnail:[56,124,1.25],pony:[190,101,1.25],inkling:[47,146,1.3,22],cuckoo:[200,86,1.35],hedgehog:[62,130,1.3]};
for(const[n,base]of Object.entries(MORE_ON)){const z=MORE_ZOOM[n],draw=(g,t,nt,o)=>{if(base)SCENES[base].chapter(g,0,nt);   // the day's picture at t = 0: it holds still
    if(!z)return MORE[n](g,t,o);g.save();g.translate(z[0],z[1]);g.scale(z[2],z[2]);g.translate(-z[0]-(z[3]||0),-z[1]);const p=MORE[n](g,t,o);g.restore();
    return[Math.round(z[0]+(p[0]-(z[3]||0)-z[0])*z[2]),Math.round(z[1]+(p[1]-z[1])*z[2])]};
  SCENES[n]={chapter:(g,t,nt)=>draw(g,t,nt),place:(g,t)=>{draw(g,t,0)},found:(g,t,nt)=>draw(g,t,nt,t)}}
