/* The cleanup pass: the scenes that still had the flat first look, redrawn to match the rest (rooms, stone, night
   light, shading). Loaded after 22-scenes-advent and before 23 builds SCENES, so these replace the old ones.
   Every hidden thing stays where the story's find points expect it. Night scenes draw their own sky. */
function moon(g,x,y,r){g.save();g.globalCompositeOperation="lighter";glow(g,x,y,r*4,"rgba(200,215,255,.25)");g.restore();
  blob(g,"#f4f1dc",x,y,r,r);blob(g,"rgba(10,15,51,.92)",x-r*.45,y-r*.25,r*.85,r*.85)}
function night(g,t,mx){nightSky(g);stars(g,t,1,55);if(mx!=null)moon(g,mx,30,9)}
// Stone with courses and a rounded tower's shading: lighter in the middle, darker at both edges.
function stoneBlock(g,x,y,w,h,light,dark){
  const gr=g.createLinearGradient(x,0,x+w,0);gr.addColorStop(0,dark);gr.addColorStop(.45,light);gr.addColorStop(1,dark);g.fillStyle=gr;g.fillRect(x,y,w,h);
  g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.strokeStyle="rgba(0,0,0,.14)";g.lineWidth=.8;   // soft courses: fine grain costs JPEG bytes
  for(let r=0,yy=y;yy<y+h;r++,yy+=14){g.beginPath();g.moveTo(x,yy);g.lineTo(x+w,yy);g.stroke();for(let xx=x+(r%2)*15;xx<x+w;xx+=30){g.beginPath();g.moveTo(xx,yy);g.lineTo(xx,yy+11);g.stroke()}}
  g.restore();
}
function arch(g,cx,top,w,h){g.beginPath();g.moveTo(cx-w/2,top+h);g.lineTo(cx-w/2,top+w/2);g.arc(cx,top+w/2,w/2,Math.PI,0);g.lineTo(cx+w/2,top+h);g.closePath()}
function niche(g,cx,top,w,h,t){arch(g,cx,top,w,h);g.fillStyle="#1a1428";g.fill();
  g.save();arch(g,cx,top,w,h);g.clip();g.globalCompositeOperation="lighter";glow(g,cx,top+h*.6,w*.8,"rgba(255,190,110,"+(.28+.06*Math.sin(t*3+cx)).toFixed(2)+")");g.restore();
  g.strokeStyle="#7d7896";g.lineWidth=2.5;arch(g,cx,top,w,h);g.stroke();g.fillStyle="#f4f7fb";g.fillRect(cx-w/2-3,top+h-1,w+6,3)}
Object.assign(ADV_SCENE,{
 stable(g,t){night(g,t,196);                                                                  // the reindeer stable, with the post by each stall
   g.fillStyle="#8a5230";g.fillRect(26,50,188,102);g.fillStyle="#6a3c24";for(let x=34;x<214;x+=12)g.fillRect(x,50,1.6,102);
   snowGable(g,18,222,52,22,"#9a3a34","#eef3fb");bulbs(g,t,30,53,120,53,8,.9);bulbs(g,t,120,53,210,53,8,.9);
   niche(g,112,58,18,22,t);blob(g,"#d9a840",112,77,7,3);
   for(const[x,top,w,h,y,s]of[[70,70,40,40,98,.82],[150,64,56,60,96,1.05]]){niche(g,x,top,w,h,t);reindeer(g,x,y,s,t*.7);
     g.fillStyle="#5a321e";g.fillRect(x-w/2-3,top+h,w+6,6);g.fillStyle="#d9a840";for(let k=0;k<9;k++)blob(g,"#d9a840",x-w/2+k*w/8,top+h,4,2.2)}
   for(const[x,y]of[[70,126],[150,138]]){g.fillStyle="#fff6dc";g.fillRect(x-10,y-7,20,13);g.strokeStyle="#c9b27a";g.lineWidth=1;g.strokeRect(x-10,y-7,20,13);g.beginPath();g.moveTo(x-10,y-7);g.lineTo(x,y);g.lineTo(x+10,y-7);g.stroke();blob(g,"#c0392b",x,y+.5,2.6,2.6)}
   return[150,122]},
 bells(g,t){night(g,t,52);
   tri(g,"#2a2e4a",[54,36],[120,2],[186,36]);g.fillStyle="#eef3fb";g.beginPath();g.moveTo(120,2);g.lineTo(96,22);g.quadraticCurveTo(120,16,144,22);g.closePath();g.fill();   // the roof, snow on top
   stoneBlock(g,62,34,116,116,"#5a6080","#2c3048");
   arch(g,120,44,76,92);g.fillStyle="#0e1330";g.fill();g.save();arch(g,120,44,76,92);g.clip();stars(g,t,.8,14);g.restore();g.strokeStyle="#7d7896";g.lineWidth=3;arch(g,120,44,76,92);g.stroke();
   g.fillStyle="#4a3423";g.fillRect(80,56,80,6);                                                               // the beam
   const sw=Math.sin(t*3)*.25;
   for(const[x,s]of[[102,1],[138,.8]]){g.save();g.translate(x,60);g.rotate(s===1?sw:-sw*.5);
     const bg=g.createLinearGradient(-12*s,0,12*s,0);bg.addColorStop(0,"#9a6a1e");bg.addColorStop(.4,"#f2cf6a");bg.addColorStop(1,"#8a5a16");g.fillStyle=bg;
     g.beginPath();g.moveTo(-13*s,30*s);g.quadraticCurveTo(-11*s,4,0,2);g.quadraticCurveTo(11*s,4,13*s,30*s);g.closePath();g.fill();
     g.fillStyle="#7a4e14";g.fillRect(-13*s,28*s,26*s,3*s);blob(g,"#5a3a10",0,33*s,3*s,3*s);g.restore()}
   g.fillStyle="#f4f7fb";g.fillRect(80,135,80,3);return[102,94]},
 stairs(g,t){indoor(g);sconces(g,t);
   for(let i=0;i<6;i++){const x=52+i*22,y=126-i*15,gold=i===2;
     g.fillStyle="rgba(0,0,0,.25)";g.fillRect(x+3,y+8,44,5);                                                       // its shadow
     g.fillStyle=gold?"#c9a24a":"#8a8aa8";g.fillRect(x,y,44,4);g.fillStyle=gold?"#8a6a2a":"#55557a";g.fillRect(x,y+4,44,6)}   // top face, front face
   g.save();g.globalCompositeOperation="lighter";glow(g,118,96,14+3*Math.sin(t*5),"rgba(255,230,140,.5)");g.restore();
   return[118,90]},
 clock(g,t){indoor(g);
   const wd=g.createLinearGradient(66,0,174,0);wd.addColorStop(0,"#4a2c18");wd.addColorStop(.5,"#7a4a2a");wd.addColorStop(1,"#4a2c18");g.fillStyle=wd;g.fillRect(70,24,100,124);   // the case
   const br=g.createRadialGradient(110,70,10,120,82,56);br.addColorStop(0,"#f6d98a");br.addColorStop(1,"#a8782a");blob(g,"#000",121,84,52,52);g.fillStyle=br;g.beginPath();g.arc(120,82,52,0,7);g.fill();
   blob(g,"#f6efdc",120,82,44,44);g.fillStyle="#3a2414";for(let k=0;k<12;k++){const a=k*Math.PI/6;g.beginPath();g.arc(120+Math.cos(a)*38,82+Math.sin(a)*38,k%3?1.4:2.6,0,7);g.fill()}
   g.strokeStyle="#1b1230";g.lineCap="round";const s=Math.floor(t)*6.283/12;g.lineWidth=3;g.beginPath();g.moveTo(120,82);g.lineTo(120+Math.cos(s-Math.PI/2)*32,82+Math.sin(s-Math.PI/2)*32);g.stroke();
   g.lineWidth=4;g.beginPath();g.moveTo(120,82);g.lineTo(140,82);g.stroke();blob(g,"#b08a4a",120,82,3.5,3.5);
   const gear=(x,y,r,d)=>{g.save();g.translate(x,y);g.rotate(t*d);const gg=g.createRadialGradient(-r*.3,-r*.3,1,0,0,r);gg.addColorStop(0,"#f2d27a");gg.addColorStop(1,"#9a6e2a");g.fillStyle=gg;
     g.beginPath();for(let k=0;k<20;k++){const a=k*Math.PI/10,rr=k%2?r:r*.8;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}g.closePath();g.fill();blob(g,"#5a3a14",0,0,r*.3,r*.3);g.restore()};
   gear(78,128,13,1);gear(100,134,9,-1.4);return[90,130]},
 friend(g,t){night(g,t,190);                                                                 // the child's own dog on a snowy hill, with the letter
   g.save();g.translate(14,52);g.scale(.42,.42);workshop(g,t,1);g.restore();
   const sn=g.createLinearGradient(0,128,0,160);sn.addColorStop(0,"#eef3fb");sn.addColorStop(1,"#b9c6de");g.fillStyle=sn;g.beginPath();g.ellipse(120,196,170,62,0,0,7);g.fill();
   g.save();g.translate(63.6,36.8);g.scale(.8,.8);drawFriend(g,t);g.restore();
   return[150,124]},
 lane(g,t){night(g,t,null);
   // REF: the five shop signs: a candy cane, a map, a lantern, a biscuit and a mitten, so "the shops" read as shops.
   const shopIcon=(g,i,x,y)=>{if(i===0){const p=()=>{g.beginPath();g.moveTo(x-2,y+5);g.lineTo(x-2,y-2);g.arc(x+1,y-2,3,Math.PI,0);g.stroke()};g.lineWidth=2.4;g.strokeStyle="#cf3b2e";p();g.strokeStyle="#fff";g.setLineDash([1.8,2]);p();g.setLineDash([])}
     else if(i===1){g.fillStyle="#e8d3a0";g.fillRect(x-5,y-4,10,8);g.strokeStyle="#c0392b";g.lineWidth=1;g.setLineDash([1.5,1.2]);g.beginPath();g.moveTo(x-4,y+2);g.lineTo(x,y-1);g.lineTo(x+4,y+2);g.stroke();g.setLineDash([])}
     else if(i===2){g.fillStyle="#2a2433";g.fillRect(x-3,y-5,6,1.5);g.fillStyle="#f0c040";g.fillRect(x-3,y-3.5,6,7);g.fillStyle="#2a2433";g.fillRect(x-3,y+3.5,6,1.5)}
     else if(i===3){blob(g,"#c98a4a",x,y,5,5);for(const[a,b]of[[-2,-1],[2,-2],[0,2]])blob(g,"#6a4020",x+a,y+b,.9,.9)}
     else{blob(g,"#c0362c",x,y-1,3.8,4.6);blob(g,"#c0362c",x+4,y,1.8,2.2);g.fillStyle="#f6f2ea";g.fillRect(x-4,y+2.4,8,2.6)}};
   const st=g.createLinearGradient(0,128,0,150);st.addColorStop(0,"#3a3448");st.addColorStop(1,"#241f30");g.fillStyle=st;g.fillRect(0,126,240,30);   // the cobbled street
   const C=[["#8a4656","#5a2a38"],["#456c8a","#2a4058"],["#7a6a3a","#4a3e20"],["#5a4a8a","#382a5a"],["#3f7a5e","#24503a"]];
   for(let i=0;i<5;i++){const x=8+i*46,h=50+R(i+2)*22,lean=(R(i)-.5)*6,top=130-h;
     const fg=g.createLinearGradient(x,0,x+40,0);fg.addColorStop(0,C[i][0]);fg.addColorStop(1,C[i][1]);g.fillStyle=fg;
     g.beginPath();g.moveTo(x,130);g.lineTo(x+lean,top);g.lineTo(x+40+lean,top);g.lineTo(x+40,130);g.fill();
     tri(g,"#1c1830",[x-3+lean,top],[x+20+lean,top-18],[x+43+lean,top]);
     g.fillStyle="#eef3fb";g.beginPath();g.moveTo(x-3+lean,top);g.lineTo(x+20+lean,top-18);g.lineTo(x+43+lean,top);g.lineTo(x+38+lean,top+2);g.lineTo(x+20+lean,top-13);g.lineTo(x+2+lean,top+2);g.closePath();g.fill();   // snow on the roof
     const f=.8+.2*Math.sin(t*3+i*2),win=(wx,wy,w,h)=>{g.fillStyle="rgba(255,206,120,"+f.toFixed(2)+")";g.fillRect(wx,wy,w,h);g.strokeStyle="#2a1f18";g.lineWidth=1;g.strokeRect(wx,wy,w,h);
       g.beginPath();g.moveTo(wx+w/2,wy);g.lineTo(wx+w/2,wy+h);g.moveTo(wx,wy+h/2);g.lineTo(wx+w,wy+h/2);g.stroke()};
     win(x+6,100,12,13);win(x+23,100,12,13);
     g.fillStyle=["#c0392b","#f0c86e","#2a8f6a"][i%3];g.fillRect(x+2,117,36,4);
     for(let k=0;k<6;k++){g.fillStyle=k%2?"#f4efe4":["#c0392b","#2a6a9a","#2a8f6a","#8a3a8a","#d08a2a"][i];g.beginPath();g.moveTo(x+1+k*6.3,93);g.lineTo(x+7.3+k*6.3,93);g.lineTo(x+7.3+k*6.3,98);g.quadraticCurveTo(x+4.2+k*6.3,100.5,x+1+k*6.3,98);g.fill()}   // a striped awning
     const sx=x+20+lean*.6,sy=Math.min(top+17,84);                                       // the shop's sign, where the top window was
     g.fillStyle="#f3ead2";g.beginPath();g.arc(sx,sy,10,0,7);g.fill();g.strokeStyle="#5a3a20";g.lineWidth=1.6;g.stroke();
     g.save();g.translate(sx,sy);g.scale(1.45,1.45);shopIcon(g,i,0,0);g.restore();g.save();g.globalCompositeOperation="lighter";glow(g,x+20,106,16,"rgba(255,200,110,.35)");g.restore()}
   for(const x of[54,146]){g.fillStyle="#1e1a28";g.fillRect(x-1,96,2,34);g.fillStyle="#2a2433";g.fillRect(x-4,92,8,6);   // lamp posts
     g.save();g.globalCompositeOperation="lighter";glow(g,x,94,18+2*Math.sin(t*4+x),"rgba(255,214,140,.55)");g.restore();blob(g,"#fff1c0",x,94,2.4,2.4)}
   for(let i=0;i<3;i++){const x=40+i*70+Math.sin(t*1.2+i*2)*10,y=140+Math.abs(Math.sin(t*4+i))*-2;
     tri(g,["#4a2f7a","#7a2f4a","#2f5a7a"][i],[x-8,y],[x,y-22],[x+8,y]);blob(g,"#f3d2b3",x,y-24,4.5,4.5);tri(g,"#c0362c",[x-5.5,y-26],[x+1,y-37],[x+5.5,y-26]);blob(g,"#f6f2ea",x+1,y-37,2.4,2.4);g.fillStyle="#f6f2ea";g.fillRect(x-5.5,y-28,11,2.6);
     g.fillStyle="#b9773a";g.fillRect(x+7,y-10,6,7);blob(g,"rgba(0,0,0,.25)",x,y+1,9,2)}
   snowfall(g,t,18);return[120,104]},
 platform(g,t){night(g,t,null);aurora(g,t,.7);                                                // the sleigh stop
   g.save();g.beginPath();g.rect(0,62,74,80);g.clip();stoneBlock(g,0,62,74,80,"#9cc2e2","#5a7fae");g.restore();   // a wall of ice blocks
   g.fillStyle="#f4f7fb";g.beginPath();g.ellipse(37,62,40,6,0,0,7);g.fill();
   g.save();g.globalCompositeOperation="lighter";glow(g,36,104,26+3*Math.sin(t*3),"rgba(255,243,176,.45)");g.restore();
   g.fillStyle="#f3ead2";g.fillRect(18,70,38,16);g.strokeStyle="#3a2414";g.lineWidth=1.5;g.strokeRect(18,70,38,16);star5(g,37,78.5,6.5,"#c9862a");
   g.fillStyle="#e6eefa";g.fillRect(0,136,240,104);g.fillStyle="#b9c8e4";g.fillRect(0,145,240,95);
   g.save();g.translate(112,111+Math.sin(t*2)*.8);g.scale(1.4,1.4);flyingSleigh(g,t*.25);g.restore();
   snowfall(g,t,22);
   return[37,108]},
});
ADV_SCENE.owlery=ADV_SCENE.stable;   // the format's older name for the same place
