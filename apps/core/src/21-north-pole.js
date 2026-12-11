/* The North Pole: the toy workshop on its snowy hill, the striped pole, pines, northern lights and reindeer.
   Everything in the 240 x 240 space; the workshop stands on x 62..177 with its floor at y 140. */
function aurora(g,t,a=1){
  g.save();g.globalCompositeOperation="lighter";
  [["90,255,170",26,.22],["110,200,255",42,.16],["190,140,255",16,.12]].forEach(([c,y0,al],i)=>{
    for(let x=0;x<240;x+=3){const y=y0+10*Math.sin(x*.03+t*.5+i*2)+4*Math.sin(x*.08-t*.7),h=26+10*Math.sin(x*.05+t*.4+i);
      const gr=g.createLinearGradient(0,y,0,y+h);gr.addColorStop(0,"rgba("+c+",0)");gr.addColorStop(.7,"rgba("+c+","+(al*a).toFixed(3)+")");gr.addColorStop(1,"rgba("+c+",0)");
      g.fillStyle=gr;g.fillRect(x,y,3,h)}});
  g.restore();
}
const BULBS=["#ff5a50","#6edc78","#ffd246","#6eaaff"];
function bulbs(g,t,x0,y0,x1,y1,n,a=1){
  g.strokeStyle="rgba(30,40,30,.7)";g.lineWidth=.7;g.beginPath();g.moveTo(x0,y0);g.quadraticCurveTo((x0+x1)/2,(y0+y1)/2+5,x1,y1);g.stroke();
  for(let i=0;i<=n;i++){const k=i/n,x=x0+(x1-x0)*k,y=y0+(y1-y0)*k+10*k*(1-k)+1.4,f=.6+.4*Math.sin(t*3+i*1.9);
    g.globalAlpha=a*f;g.shadowColor=BULBS[i%4];g.shadowBlur=6;blob(g,BULBS[i%4],x,y,1.5,1.9);g.shadowBlur=0;g.globalAlpha=1}
}
// A fir with snow on its boughs, coloured lights and a star. x,y: the foot of the trunk.
function magicTree(g,x,y,s,t){g.save();g.translate(x,y);g.scale(s,s);
  g.save();g.globalCompositeOperation="lighter";glow(g,0,-30,30+3*Math.sin(t*2),"rgba(255,225,130,.24)");g.restore();
  g.fillStyle="#5a3820";g.fillRect(-3,-8,6,9);
  for(let i=0;i<4;i++){const w=19-i*3.6,b=-6-i*10;tri(g,i%2?"#24784a":"#1d6a40",[-w,b],[0,b-19],[w,b]);
    g.strokeStyle="rgba(244,249,255,.85)";g.lineWidth=1.4;g.beginPath();g.moveTo(-w+2,b-1);g.quadraticCurveTo(-w*.4,b-5,0,b-2);g.quadraticCurveTo(w*.5,b-6,w-3,b-2);g.stroke()}
  for(let i=0;i<9;i++){const py=-9-i*4,pw=15-i*1.5;g.globalAlpha=.6+.4*Math.sin(t*3+i*1.7);blob(g,BULBS[i%4],(R(i+3)-.5)*pw*1.7,py,1.7,1.7);g.globalAlpha=1}
  star4(g,0,-56,5.5,t);g.restore()}
function candyPole(g,t,x,y,h,night){
  blob(g,mix("#ffffff","#8d97c2",night),x,y,13,4);
  g.save();g.beginPath();g.rect(x-3,y-h,6,h);g.clip();g.fillStyle="#f6f2ea";g.fillRect(x-3,y-h,6,h);
  g.strokeStyle="#cf3b2e";g.lineWidth=3.4;for(let k=-2;k<h/8+2;k++){g.beginPath();g.moveTo(x-6,y-h+k*8+6);g.lineTo(x+6,y-h+k*8-2);g.stroke()}
  g.fillStyle="rgba(40,20,60,"+(.15+.2*night).toFixed(2)+")";g.fillRect(x+1,y-h,2,h);g.restore();
  g.save();g.globalCompositeOperation="lighter";glow(g,x,y-h-5,16+2*Math.sin(t*3),"rgba(255,226,130,.55)");g.restore();
  g.fillStyle="#f0c040";g.beginPath();g.arc(x,y-h-5,6,0,7);g.fill();blob(g,"#fff3b0",x-2,y-h-7,2,1.8);
}
// A snowy gable: the two slopes from (x0,y) and (x1,y) up to (cx,top).
function snowGable(g,x0,x1,y,top,fill,snow){
  const cx=(x0+x1)/2;tri(g,fill,[x0,y],[cx,top],[x1,y]);
  g.fillStyle=snow;g.beginPath();g.moveTo(x0-4,y+1);g.lineTo(cx,top-4);g.lineTo(x1+4,y+1);g.lineTo(x1-3,y+1);
  const n=5;for(let i=n-1;i>=0;i--){const k=(i+.5)/n,px=cx+(x1-3-cx)*k,py=top+3+(y-top-2)*k;g.quadraticCurveTo(px+3,py+2.5,cx+(x1-3-cx)*i/n,top+3+(y-top-2)*i/n)}
  for(let i=1;i<=n;i++){const k=(i-.5)/n,px=cx-(cx-x0-3)*k,py=top+3+(y-top-2)*k;g.quadraticCurveTo(px-3,py+2.5,cx-(cx-x0-3)*i/n,top+3+(y-top-2)*i/n)}
  g.closePath();g.fill();
}
// The toy workshop. night 0..1 darkens it; lit scales its window light.
function workshop(g,t,night,lit=1){
  const wood=mix("#a8653a","#4a2c34",night),log=mix("#8a4e2c","#35202c",night),roof=mix("#9a3a34","#3c1c34",night);
  const roof2=mix("#2f6f5a","#16303c",night),snow=mix("#ffffff","#9aa4cc",night),a=clamp(night*1.2+.45)*lit;
  const wall=(x,y,w,h)=>{g.fillStyle=wood;g.fillRect(x,y,w,h);g.fillStyle=log;for(let r=y+5;r<y+h;r+=6)g.fillRect(x,r,w,1.4);g.fillRect(x+w-4,y,4,h)};
  const pane=(x,y,w,h,i)=>{const f=.8+.2*Math.sin(t*(2+R(i))+i*3);g.fillStyle=log;g.fillRect(x-1.5,y-1.5,w+3,h+3);g.fillStyle=mix("#5a6a8a","#1a1830",night);g.fillRect(x,y,w,h);
    g.fillStyle="rgba(255,205,110,"+clamp(a*f).toFixed(3)+")";g.fillRect(x,y,w,h);g.fillStyle=log;g.fillRect(x+w/2-.6,y,1.2,h);g.fillRect(x,y+h/2-.6,w,1.2);g.fillStyle=snow;g.fillRect(x-2,y+h+1,w+4,2)};
  wall(64,118,24,24);snowGable(g,61,91,119,100,roof2,snow);pane(71,124,9,9,1);                           // the side cottage
  wall(154,96,22,46);snowGable(g,152,178,97,68,roof2,snow);pane(160,104,9,10,2);pane(160,124,9,9,3);      // the toy tower
  g.fillStyle=log;g.fillRect(138,68,9,22);g.fillStyle=snow;g.fillRect(136,66,13,4);                       // the chimney and its smoke
  for(let i=0;i<4;i++){const k=(t*.25+i*.25)%1;blob(g,"rgba(225,232,248,"+(.45*(1-k)).toFixed(2)+")",142.5+k*14+Math.sin(k*7+i)*3,62-k*34,3+k*6,3+k*5)}
  wall(86,104,70,38);snowGable(g,80,162,106,64,roof,snow);
  tri(g,wood,[104,104],[121,82],[138,104]);g.fillStyle=log;g.beginPath();g.arc(121,94,8,0,7);g.fill();    // the round window
  g.fillStyle="rgba(255,214,130,"+clamp(a+.1).toFixed(3)+")";g.beginPath();g.arc(121,94,6.2,0,7);g.fill();g.fillStyle=log;g.fillRect(120.4,88,1.2,12);g.fillRect(115,93.4,12,1.2);
  pane(92,114,13,13,4);pane(137,114,13,13,5);
  g.fillStyle=mix("#b8392e","#521c2c",night);g.beginPath();g.moveTo(112,142);g.lineTo(112,122);g.arc(121,122,9,Math.PI,0);g.lineTo(130,142);g.fill();
  g.strokeStyle=mix("#2f8f4e","#1c4a3a",night);g.lineWidth=2.6;g.beginPath();g.arc(121,125,4.6,0,7);g.stroke();blob(g,"#e0483a",121,130,2,1.6);blob(g,"#f0c040",126,133,1.2,1.2);
  bulbs(g,t,84,106,121,106,6,lit?1:.3);bulbs(g,t,121,106,158,106,6,lit?1:.3);
  candyPole(g,t,188,142,44,night);
  magicTree(g,181,143,.3,t);
}
// A reindeer's head, facing us. WHY a brown nose: the red one belongs to a famous reindeer.
function reindeer(g,x,y,s,t){
  g.save();g.translate(x,y+Math.sin(t*1.6+x)*1.2);g.scale(s,s);
  g.strokeStyle="#d8b88a";g.lineWidth=2.6;g.lineCap="round";
  for(const k of[-1,1]){g.beginPath();g.moveTo(k*6,-12);g.quadraticCurveTo(k*18,-18,k*17,-31);g.moveTo(k*13,-18);g.lineTo(k*23,-21);g.moveTo(k*17,-24);g.lineTo(k*11,-30);g.stroke()}
  for(const k of[-1,1]){g.save();g.translate(k*12,-7);g.rotate(k*(.9+.12*Math.sin(t*2+k)));blob(g,"#8a5a38",0,-4,4,8);blob(g,"#e0b090",0,-4,1.8,5);g.restore()}
  blob(g,"#a06c42",0,0,12.5,14);blob(g,"#e6c6a0",0,8,9,8);blob(g,"#3a2418",0,6,4.2,3.2);blob(g,"#fff",-1.4,4.8,1.2,.8);
  const blink=((t*.4+x*.03)%3)<.09;
  for(const k of[-1,1]){if(blink){g.strokeStyle="#241418";g.lineWidth=1.2;g.beginPath();g.moveTo(k*5-2.4,-4);g.lineTo(k*5+2.4,-4);g.stroke()}
    else{blob(g,"#241418",k*5,-4,2.4,2.8);blob(g,"#fff",k*5+.8,-5,.8,.8)}}
  g.fillStyle="#c0392b";g.fillRect(-9,13,18,4);blob(g,"#f0c040",0,19,3,3);g.restore();
}
function toyShelves(g,cx,y){
  for(const r of[0,1]){g.fillStyle="#6b4526";g.fillRect(cx-36,y+19+r*22,72,3)}
  g.fillStyle="#e74c3c";g.fillRect(cx-32,y+9,10,10);g.fillStyle="#3b82d0";g.fillRect(cx-21,y+9,10,10);g.fillStyle="#f1c40f";g.fillRect(cx-27,y,10,9);
  blob(g,"#c98a4a",cx+3,y+12,6,7);blob(g,"#c98a4a",cx+3,y+3,5,4.6);for(const k of[-1,1])blob(g,"#c98a4a",cx+3+k*4,y-1,2,2);for(const k of[-1,1])blob(g,"#241418",cx+3+k*1.8,y+2.4,.8,.8);
  blob(g,"#2ecc71",cx+24,y+12,7,7);g.strokeStyle="#fff";g.lineWidth=1.2;g.beginPath();g.arc(cx+24,y+12,4,-.6,2.2);g.stroke();
  g.fillStyle="#c0392b";g.fillRect(cx-30,y+30,18,11);g.fillStyle="#f6f2ea";g.fillRect(cx-31,y+29,20,3);g.fillRect(cx-31,y+39,20,3);                       // a drum
  g.fillStyle="#3f8f6a";g.fillRect(cx-4,y+32,20,7);g.fillRect(cx+9,y+25,7,8);for(const k of[0,12])blob(g,"#241418",cx+k,y+40,3,3);                         // a train of wood
  g.fillStyle="#8a4ab8";g.fillRect(cx+22,y+29,12,12);g.fillStyle="#f0c040";g.fillRect(cx+27,y+29,2,12);g.fillRect(cx+22,y+34,12,2);
}
// The workshop from inside: four lit arched windows, one per room (the zones are the four quarters).
function workshopMap(g,t){nightSky(g);stars(g,t,1,40);aurora(g,t,.8);
  g.fillStyle="#8a5230";g.fillRect(24,28,192,126);g.fillStyle="#6a3c24";for(let r=36;r<154;r+=9)g.fillRect(24,r,192,2);
  for(const x of[24,208]){g.fillStyle="#5a321e";g.fillRect(x,28,8,126);for(let r=32;r<154;r+=9)blob(g,"#b9804e",x+4,r+1,3.4,3.4)}
  snowGable(g,16,224,30,3,"#9a3a34","#eef3fb");bulbs(g,t,24,30,120,30,12);bulbs(g,t,120,30,216,30,12);
  const room=(x,y,i,draw)=>{const w=78,h=50,cx=x+w/2;arch(g,cx,y-6,w,h+6);g.save();g.clip();
    g.fillStyle="#4a2a34";g.fillRect(x,y-6,w,h+6);g.globalCompositeOperation="lighter";glow(g,cx,y+h*.6,w*.8,"rgba(255,200,120,"+(.3+.06*Math.sin(t*3+i*1.7)).toFixed(2)+")");g.globalCompositeOperation="source-over";draw(cx,y);g.restore();
    g.strokeStyle="#4a2a16";g.lineWidth=3;arch(g,cx,y-6,w,h+6);g.stroke();g.fillStyle="#f4f7fb";g.fillRect(x-3,y+h-1,w+6,3)};
  room(38,36,0,(cx,y)=>{g.fillStyle="#6a4a48";g.fillRect(cx-22,y+18,44,30);g.fillStyle="#1b1020";g.fillRect(cx-14,y+26,28,22);for(let i=0;i<4;i++){const f=Math.sin(t*9+i)*3;tri(g,i%2?"#ff9a3c":"#ffd36b",[cx-12+i*7,y+48],[cx-9+i*7,y+30+f],[cx-6+i*7,y+48])}
    for(const k of[-1,1]){g.fillStyle=k<0?"#c0392b":"#2f8f4e";g.fillRect(cx+k*16-3,y+19,6,9);g.fillRect(cx+k*16-3,y+25,k*8,5)}});                          // stockings
  room(124,36,1,(cx,y)=>{reindeer(g,cx,y+31,.78,t*.6);g.fillStyle="#d9a840";g.fillRect(cx-39,y+43,78,7)});
  room(38,92,2,(cx,y)=>toyShelves(g,cx,y));
  room(124,92,3,(cx,y)=>{g.fillStyle="#b9773a";g.fillRect(cx-16,y+22,32,22);tri(g,"#b9773a",[cx-20,y+23],[cx,y+6],[cx+20,y+23]);g.strokeStyle="#fff";g.lineWidth=1.6;g.beginPath();g.moveTo(cx-20,y+23);g.lineTo(cx,y+6);g.lineTo(cx+20,y+23);g.stroke();
    g.fillStyle="#7a3b2a";g.fillRect(cx-4,y+32,8,12);for(let i=0;i<4;i++)blob(g,["#e74c3c","#2ecc71","#f1c40f"][i%3],cx-12+i*8,y+20,1.6,1.6)});
}
// The sleigh crossing the sky: two reindeer in line, the red sleigh and a trail of gold dust.
function flyingSleigh(g,t){
  const deer=(x,y,k)=>{const s=Math.sin(t*9+k);g.strokeStyle="#7a4e30";g.lineWidth=2;g.lineCap="round";g.beginPath();
    for(const[dx,d]of[[-6,1],[-3,-1],[5,1],[8,-1]]){g.moveTo(x+dx,y+2);g.lineTo(x+dx+d*5*s,y+11)}g.moveTo(x+8,y-1);g.lineTo(x+13,y-8);g.stroke();
    blob(g,"#a06c42",x,y,10,4.8);blob(g,"#a06c42",x+15,y-10,5,3.8);blob(g,"#3a2418",x+19.5,y-9.5,1.5,1.3);blob(g,"#241418",x+15.5,y-11,.9,.9);
    g.strokeStyle="#d8b88a";g.lineWidth=1.2;g.beginPath();g.moveTo(x+13,y-13);g.lineTo(x+10,y-21);g.lineTo(x+14,y-19);g.moveTo(x+11,y-17);g.lineTo(x+6,y-19);g.stroke()};
  for(let i=1;i<16;i++){const k=(t*.9+i*.37)%1;blob(g,"rgba(255,226,130,"+(.85*(1-i/16)).toFixed(2)+")",-18-i*6-k*5,4+Math.sin(i*2.3)*5+k*6,1.7-i*.08,1.7-i*.08)}
  g.strokeStyle="#f0c040";g.lineWidth=.9;g.beginPath();g.moveTo(8,0);g.quadraticCurveTo(40,6,66,-4);g.stroke();
  g.fillStyle="#c0362c";g.beginPath();g.moveTo(-18,-8);g.quadraticCurveTo(-16,8,0,8);g.quadraticCurveTo(14,8,15,-4);g.lineTo(6,-1);g.lineTo(-12,-1);g.closePath();g.fill();
  blob(g,"#7a4a8a",-9,-6,6,6);g.fillStyle="#2f8f5b";g.fillRect(-4,-9,7,8);g.fillStyle="#f0c040";g.fillRect(-1.2,-9,1.6,8);
  g.strokeStyle="#f0c040";g.lineWidth=1.8;g.beginPath();g.moveTo(-18,13);g.lineTo(8,13);g.quadraticCurveTo(18,12,16,5);g.moveTo(-10,8);g.lineTo(-10,13);g.moveTo(4,8);g.lineTo(4,13);g.stroke();
  deer(34,1,0);deer(64,-5,2.2);
}
