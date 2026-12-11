/* The advent scenes (advent.js ADV_SCENE). Each draws the place and returns where the hidden thing glows (240 space). */
const ADV_SCENE={
 window(g,t){indoor(g);win(g,78,30,84,100);stars(g,t,.9);g.save();g.beginPath();g.rect(80,32,80,96);g.clip();stars(g,t,1,30);g.restore();
   g.fillStyle="#5a4078";g.fillRect(70,128,100,8);return[120,124]},
 hearth(g,t){hall(g);g.fillStyle="#5b4a6b";g.fillRect(70,70,100,70);g.fillStyle="#1b1020";g.fillRect(86,88,68,52);
   for(let i=0;i<5;i++){const f=Math.sin(t*9+i)*3;tri(g,i%2?"#ff9a3c":"#ffd36b",[96+i*12,138],[102+i*12,108+f-(i%2)*8],[108+i*12,138])}
   glow(g,120,120,50,"rgba(255,150,60,.35)");return[120,134]},
 library(g,t){indoor(g);const C=["#8e3b3b","#3b5f8e","#3b8e5a","#8e7a3b","#6a3b8e"];
   for(let r=0;r<3;r++){g.fillStyle="#3a2a1c";g.fillRect(30,58+r*30,180,4);for(let i=0;i<14;i++){g.fillStyle=C[(i+r*3)%5];g.fillRect(34+i*12.5,36+r*30,10,22)}}
   const k=Math.sin(t*14)*1.2;g.fillStyle="#f0c86e";g.fillRect(146+k,66,10,22);return[151,62]},
 snowman(g,t,night){out(g,t,night*.4);snowfall(g,t);blob(g,"#f4f7fb",120,124,22,20);blob(g,"#f4f7fb",120,94,15,14);
   g.fillStyle="#1b1230";g.fillRect(108,74,24,5);g.fillRect(113,58,14,17);g.beginPath();g.arc(115,91,1.6,0,7);g.arc(125,91,1.6,0,7);g.fill();
   g.strokeStyle="#c0392b";g.lineWidth=4;g.beginPath();g.moveTo(106,104);g.lineTo(134,104);g.stroke();return[121,97]},
 boots(g,t){indoor(g);g.fillStyle="#5a4078";g.fillRect(0,128,240,10);
   for(const x of[92,134]){g.fillStyle="#7a3b2a";g.fillRect(x-10,92,20,40);g.beginPath();g.ellipse(x+6,132,18,7,0,0,7);g.fill();g.fillStyle="#f3ead2";g.fillRect(x-11,88,22,7)}
   blob(g,"#f29b3a",92,86,6,6);return[134,86]},
 lake(g,t,night){out(g,t,night*.5);const gr=g.createLinearGradient(0,112,0,146);gr.addColorStop(0,"#bfe3f5");gr.addColorStop(1,"#7fb2d9");
   g.fillStyle=gr;g.beginPath();g.ellipse(120,130,100,20,0,0,7);g.fill();g.strokeStyle="rgba(255,255,255,.7)";g.lineWidth=1;
   for(let i=0;i<4;i++){g.beginPath();g.moveTo(50+i*40,124+i%2*6);g.lineTo(70+i*40,128);g.stroke()}glow(g,140,132,22,"rgba(255,243,176,.6)");return[140,132]},
 cauldron(g,t){indoor(g);glow(g,120,96,60,"rgba(240,200,110,.35)");
   for(let i=0;i<6;i++){const k=(t*.6+i/6)%1;blob(g,"rgba(255,225,130,"+(1-k).toFixed(2)+")",104+R(i)*32,96-k*50,4+R(i+3)*4,4+R(i+3)*4)}
   blob(g,"#2b2238",120,118,36,26);blob(g,"#f0c86e",120,98,30,7);g.fillStyle="#2b2238";g.fillRect(84,96,72,4);return[120,98]},
 rose(g,t){indoor(g);win(g,30,30,50,80);win(g,160,30,50,80);g.fillStyle="#6b4520";g.fillRect(104,116,32,24);
   g.strokeStyle="#3f8a4a";g.lineWidth=3;g.beginPath();g.moveTo(120,116);g.quadraticCurveTo(114,96,120,80);g.stroke();
   blob(g,"#3f8a4a",112,100,7,4);glow(g,120,74,30,"rgba(255,150,170,.45)");for(let i=0;i<5;i++){const a=i/5*6.283+t*.3;blob(g,"#e75a7c",120+Math.cos(a)*6,74+Math.sin(a)*6,6,6)}
   blob(g,"#ffb3c4",120,74,5,5);return[120,74]},
 ginger(g,t){indoor(g);g.fillStyle="#3a2a1c";g.fillRect(20,130,200,10);g.fillStyle="#b9773a";g.fillRect(80,82,80,48);
   tri(g,"#b9773a",[74,84],[120,48],[166,84]);g.strokeStyle="#fff";g.lineWidth=2.5;g.beginPath();g.moveTo(74,84);g.lineTo(120,48);g.lineTo(166,84);g.stroke();
   for(const[x,y]of[[92,96],[136,96]]){g.fillStyle="#ffcf5c";g.fillRect(x,y,14,14)}g.fillStyle="#7a3b2a";g.fillRect(112,108,16,22);
   for(let i=0;i<6;i++)blob(g,["#e74c3c","#2ecc71","#f1c40f"][i%3],86+i*14,80,3,3);return[143,103]},
 bells(g,t,night){stars(g,t,night);g.fillStyle="#3a3768";g.fillRect(70,40,100,106);g.fillStyle="#150e26";g.fillRect(84,54,72,60);
   const sw=Math.sin(t*3)*.25;for(const[x,s]of[[102,1],[138,.8]]){g.save();g.translate(x,60);g.rotate(s===1?sw:-sw*.5);g.fillStyle="#d9a441";
     g.beginPath();g.moveTo(-12*s,30*s);g.quadraticCurveTo(-11*s,4,0,2);g.quadraticCurveTo(11*s,4,12*s,30*s);g.closePath();g.fill();g.restore()}return[102,94]},
 lumpkins(g,t,night){out(g,t,night*.4);snowfall(g,t,18);for(let i=0;i<3;i++){const x=72+i*48,y=128-Math.abs(Math.sin(t*3+i))*8*(i===1?2:1);
   blob(g,["#c9a0dc","#a0d8c0","#f2c38b"][i],x,y,15,12);blob(g,"#1b1230",x-5,y-3,1.8,1.8);blob(g,"#1b1230",x+5,y-3,1.8,1.8)}return[120,136]},
 cave(g,t){g.fillStyle="#0a0712";g.fillRect(0,0,240,240);glow(g,70,110,70,"rgba(240,200,110,.3)");
   g.fillStyle="#2a2238";for(let i=0;i<9;i++)tri(g,"#1c1628",[i*30,0],[i*30+15,30+R(i)*30],[i*30+30,0]);
   g.fillStyle="#6b4a2b";g.fillRect(64,104,12,18);blob(g,"#ffd36b",70,100,6,8);glow(g,180,80,16+4*Math.sin(t*2),"rgba(255,243,176,.5)");return[180,80]},
 choir(g,t){hall(g);for(let i=0;i<5;i++){const x=48+i*36,o=Math.sin(t*4+i)*1.5;g.fillStyle="#7a1f2b";g.beginPath();g.moveTo(x-12,140);g.lineTo(x+12,140);g.lineTo(x+7,104);g.lineTo(x-7,104);g.fill();
   g.fillStyle="#fff";g.fillRect(x-8,104,16,6);blob(g,"#f3d2b3",x,96,7,7);blob(g,"#1b1230",x,98+o*.3,2,1.6+o*.4)}
   g.fillStyle="#fbe9c3";g.font="16px serif";g.textAlign="center";g.fillText("♪",70+Math.sin(t)*10,64);g.fillText("♫",170,56+Math.sin(t*1.3)*6);return[120,52]},
 knight(g,t){indoor(g);g.fillStyle="#c9a241";g.fillRect(56,34,92,100);g.fillStyle="#3b5f8e";g.fillRect(64,42,76,84);
   g.fillStyle="#9aa3ad";g.fillRect(90,70,24,40);blob(g,"#9aa3ad",102,62,10,11);g.fillStyle="#1b1230";g.fillRect(96,60,12,3);
   const a=-.5+Math.sin(t*2)*.05;g.save();g.translate(112,80);g.rotate(a);g.fillStyle="#dfe6ee";g.fillRect(0,-2,50,4);g.restore();return[176,58]},
 forest(g,t,night){SEASON="winter";hill(g,night*.5);snowfall(g,t,20);
   for(let i=0;i<7;i++){const x=20+i*34,h=50+R(i)*30;tri(g,"#1f5a37",[x-16,134],[x,134-h],[x+16,134]);tri(g,"#eef3f8",[x-6,140-h*.7],[x,134-h],[x+6,140-h*.7])}
   const dx=60+((t*12)%60);glow(g,dx,118,20,"rgba(200,240,255,.5)");g.fillStyle="#e6f6ff";g.fillRect(dx-8,112,16,8);g.fillRect(dx+6,104,4,10);
   g.fillRect(dx-6,120,2,8);g.fillRect(dx+5,120,2,8);return[190,130]},
 parcel(g,t){indoor(g);for(let i=0;i<8;i++){g.fillStyle=["#f3ead2","#e8d7b5"][i%2];g.save();g.translate(30+i*24,60+R(i)*40);g.rotate(R(i+2)-.5);g.fillRect(0,0,20,14);g.restore()}
   g.fillStyle="#3b8e5a";g.fillRect(92,96,56,40);g.fillStyle="#c0392b";g.fillRect(116,96,8,40);g.fillRect(92,112,56,8);
   blob(g,"#c0392b",112,94,8,5);blob(g,"#c0392b",128,94,8,5);return[120,116]},
 clock(g,t){indoor(g);blob(g,"#5b4a6b",120,82,52,52);blob(g,"#f3ead2",120,82,44,44);g.strokeStyle="#1b1230";g.lineWidth=3;
   const s=Math.floor(t)*6.283/12;g.beginPath();g.moveTo(120,82);g.lineTo(120+Math.cos(s-Math.PI/2)*34,82+Math.sin(s-Math.PI/2)*34);g.moveTo(120,82);g.lineTo(140,82);g.stroke();
   for(const[x,y,r,d]of[[78,128,12,1],[100,134,8,-1]]){g.save();g.translate(x,y);g.rotate(t*d);g.fillStyle="#b08a4a";g.fillRect(-r,-2,r*2,4);g.fillRect(-2,-r,4,r*2);g.restore()}return[90,130]},
 fountain(g,t,night){out(g,t,night*.4);blob(g,"#9fb4c9",120,132,50,10);g.fillStyle="#9fb4c9";g.fillRect(112,96,16,36);
   for(let i=0;i<5;i++){const a=i/5*6.283;blob(g,"rgba(220,240,255,.9)",120+Math.cos(a)*16,92+Math.sin(a)*6,7,9)}
   const k=(t*60)%360;glow(g,104,90,14,"hsla("+k+",90%,75%,.8)");return[104,90]},
 longnight(g,t){g.fillStyle="#04050f";g.fillRect(0,0,240,240);stars(g,t,1,70);hill(g,1);workshop(g,t,1);
   glow(g,186,44,12+4*Math.sin(t*3),"rgba(255,243,176,.8)");return[186,44]},
 tree(g,t){hall(g);for(let i=0;i<4;i++)tri(g,"#1f6a3f",[120-20-i*12,58+i*22],[120,30+i*18],[120+20+i*12,58+i*22]);g.fillStyle="#6b4520";g.fillRect(112,124,16,14);
   for(let i=0;i<14;i++){const y=50+R(i)*70,w=(y-30)*.6,x=120+(R(i+5)-.5)*w*1.6;blob(g,["#e74c3c","#f1c40f","#3498db","#e67e22"][i%4],x,y,3,3)}
   star4(g,120,28,9,t);return[138,98]},
 eve(g,t,night){const gr=g.createLinearGradient(0,0,0,170);gr.addColorStop(0,"#070a1f");gr.addColorStop(1,"#1d2150");g.fillStyle=gr;g.fillRect(0,0,240,240);stars(g,t,1,60);hill(g,1);workshop(g,t,1);return[120,110]}
};
