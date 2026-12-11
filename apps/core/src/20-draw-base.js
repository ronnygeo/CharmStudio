/* Drawing helpers, extracted verbatim from index.html (the simulator). Everything in a 240 x 240 space. */
let SEASON="winter";
function moonP(d){const p=((d-Date.UTC(2000,0,6,18,14))/864e5)%29.530588;return(p<0?p+29.530588:p)/29.530588} // 0 new, .5 full

const KEYS=[[0,"#070a1f","#161a40"],[5,"#0b1030","#2a2358"],[6.5,"#3c3a7a","#f2a27a"],[8,"#5fb4ea","#cfeaff"],[16,"#4aa6e6","#c6e6ff"],[18,"#4b3f8f","#ff9a62"],[19.5,"#161a44","#5a2f6b"],[21,"#070a1f","#161a40"],[24,"#070a1f","#161a40"]];
const nightOf=h=>Math.max(clamp((6.5-h)/1.5),clamp((h-18)/2));
function sky(g,h){
  let i=0;while(i<KEYS.length-2&&h>=KEYS[i+1][0])i++;
  const a=KEYS[i],b=KEYS[i+1],k=clamp((h-a[0])/(b[0]-a[0]));
  const gr=g.createLinearGradient(0,0,0,170);gr.addColorStop(0,mix(a[1],b[1],k));gr.addColorStop(1,mix(a[2],b[2],k));
  g.fillStyle=gr;g.fillRect(0,0,240,240);
}
function stars(g,t,alpha,n=46){
  if(alpha<=.02)return;
  for(let i=0;i<n;i++){const x=R(i)*240,y=R(i+90)*135,tw=.55+.45*Math.sin(t*(1+R(i+7)*2)+i);
    g.fillStyle="rgba(255,250,225,"+(alpha*tw).toFixed(3)+")";g.beginPath();g.arc(x,y,.6+R(i+33)*1.1,0,7);g.fill()}
}
function moon(g,x,y,r,d){
  const p=moonP(d),k=Math.cos(p*2*Math.PI);           // k: 1 new, -1 full
  g.save();g.translate(x,y);if(p>=.5)g.scale(-1,1);    // waning = mirror of waxing
  g.shadowColor="#f4eecb";g.shadowBlur=14;g.fillStyle="#f4eecb";g.beginPath();g.arc(0,0,r,0,7);g.fill();g.shadowBlur=0;
  g.fillStyle="rgba(9,11,34,.93)";g.beginPath();
  g.arc(0,0,r+.6,-Math.PI/2,Math.PI/2,true);           // the dark (left) limb, top to bottom
  g.ellipse(0,0,(r+.6)*Math.abs(k),r+.6,0,Math.PI/2,-Math.PI/2,k>0); // the terminator, back to the top
  g.fill();g.restore();
}
function hill(g,night){g.fillStyle=mix({winter:"#e8eef5",spring:"#58a862",summer:"#3f7d54",autumn:"#8f7d3c"}[SEASON],SEASON==="winter"?"#4a5674":"#0f1a2b",night);g.beginPath();g.ellipse(120,203,175,68,0,0,7);g.fill()}
function egg(g,x,y,cracks,t,warm){
  g.save();g.translate(x,y);g.rotate(Math.sin(t*3)*.02*(cracks+1));
  g.shadowColor="rgba(255,190,90,"+(.35+warm*.6)+")";g.shadowBlur=14+warm*18;
  const gr=g.createLinearGradient(-20,-30,20,30);gr.addColorStop(0,"#7fe8cf");gr.addColorStop(1,"#17727c");
  g.fillStyle=gr;g.beginPath();g.ellipse(0,0,24,31,0,0,7);g.fill();g.shadowBlur=0;
  g.fillStyle="rgba(255,255,255,.35)";for(let i=0;i<7;i++){g.beginPath();g.arc(-14+R(i+5)*28,-20+R(i+50)*40,1.2+R(i)*1.6,0,7);g.fill()}
  g.strokeStyle="#0b2f36";g.lineWidth=1.4;g.lineJoin="round";
  for(let c=0;c<cracks;c++){let px=-15+R(c+70)*30,py=-22+R(c+80)*30;g.beginPath();g.moveTo(px,py);
    for(let s=0;s<4;s++){px+=(R(c*5+s)-.5)*11;py+=4+R(c*7+s)*4;g.lineTo(px,py)}g.stroke()}
  g.restore();
}
// o: {crown: true, star: true|false, mood: "happy"|"sad"|"shock"} for the story's dragon.
function dragon(g,x,y,s,t,wings,o){o=o||{};
  g.save();g.translate(x,y+Math.sin(t*2)*2);g.scale(s,s);
  const G="#3fbf8a",D="#2a8f6a",B="#f7e3a1";
  g.strokeStyle=D;g.lineWidth=7;g.lineCap="round";g.beginPath();g.moveTo(14,18);g.quadraticCurveTo(40,24,36,4+Math.sin(t*3)*3);g.stroke();
  if(wings){g.fillStyle="#8be3bd";for(const k of[-1,1]){g.save();g.scale(k,1);g.rotate(Math.sin(t*4)*.22);
    g.beginPath();g.moveTo(8,0);g.lineTo(36,-20);g.lineTo(31,-3);g.lineTo(38,8);g.lineTo(10,9);g.fill();g.restore()}}
  g.fillStyle=G;g.beginPath();g.ellipse(0,12,19,17,0,0,7);g.fill();
  g.fillStyle=B;g.beginPath();g.ellipse(0,16,11,11,0,0,7);g.fill();
  g.fillStyle=D;for(const k of[-1,1]){g.beginPath();g.ellipse(k*9,28,6,3.5,0,0,7);g.fill()}
  g.fillStyle=B;for(const k of[-1,1]){g.beginPath();g.moveTo(k*6,-27);g.lineTo(k*11,-39);g.lineTo(k*13,-24);g.fill()}
  g.fillStyle=G;g.beginPath();g.arc(0,-14,16,0,7);g.fill();
  if(o.crown){g.fillStyle="#f0c86e";g.beginPath();g.arc(0,-33,10,0,Math.PI,false);g.arc(0,-36.5,8.2,Math.PI,0,true);g.closePath();g.fill();   // a crescent bowl between the horns
    g.strokeStyle="#b8862f";g.lineWidth=.8;g.stroke();
    if(o.star){g.save();g.globalCompositeOperation="lighter";glow(g,0,-36,16,"rgba(255,236,150,.7)");g.restore();star4(g,0,-36,7,t)}}
  const blink=(t%4)<.14&&o.mood!=="shock",mood=o.mood||"happy";
  for(const k of[-1,1]){
    if(mood==="sad"){g.strokeStyle="#1b1230";g.lineWidth=1.6;g.beginPath();g.arc(k*6,-18,4,.15*Math.PI,.85*Math.PI);g.stroke();   // shut, downcast eyes
      g.beginPath();g.moveTo(k*2,-23);g.lineTo(k*10,-21);g.stroke()}
    else if(blink){g.strokeStyle="#1b1230";g.lineWidth=1.4;g.beginPath();g.moveTo(k*6-4,-16);g.lineTo(k*6+4,-16);g.stroke()}
    else{const r=mood==="shock"?5.4:4.6;g.fillStyle="#fff";g.beginPath();g.arc(k*6,-16,r,0,7);g.fill();g.fillStyle="#1b1230";g.beginPath();g.arc(k*6+.8,-15.6,mood==="shock"?1.6:2.3,0,7);g.fill()}}
  g.fillStyle=D;for(const k of[-1,1]){g.beginPath();g.arc(k*2.6,-8,.9,0,7);g.fill()}
  g.strokeStyle="#1b1230";g.lineWidth=1.3;g.beginPath();
  if(mood==="sad")g.arc(0,-1,5,1.2*Math.PI,1.8*Math.PI);else if(mood==="shock")g.ellipse(0,-5,2.6,3.4,0,0,7);else g.arc(0,-8,6,.35,Math.PI-.35);g.stroke();
  if(mood==="sad")for(const k of[-1,1])for(let i=0;i<2;i++){const u=(t*.9+i*.5+(k>0?.25:0))%1;   // tears roll and drip
    blob(g,"rgba(150,210,255,"+(.95-u*.5).toFixed(2)+")",k*(8+u*2),-13+u*32,2.3,3.4)}
  g.restore();
}
// indoor(g): see 25-look.js (rooms per scene)
function constellation(g,t,seed,shown,ox=0,oy=0){
  const P=[];for(let i=0;i<7;i++)P.push([ox+48+i*24+(R(seed*11+i)-.5)*18,oy+38+R(seed*17+i+40)*62]);
  g.strokeStyle="rgba(190,220,255,.8)";g.lineWidth=1.2;g.beginPath();
  for(let i=0;i<Math.min(shown,P.length-1);i++){g.moveTo(P[i][0],P[i][1]);g.lineTo(P[i+1][0],P[i+1][1])}g.stroke();
  P.forEach((p,i)=>{g.shadowColor="#cfe6ff";g.shadowBlur=8;g.fillStyle="#fff";g.beginPath();g.arc(p[0],p[1],2+.6*Math.sin(t*3+i),0,7);g.fill()});g.shadowBlur=0;
}
function candle(g,x,y,lit,t,i,col="#f3ead2",h=16){
  const w=h>16?8:5;g.fillStyle=col;g.fillRect(x-w/2,y,w,h);
  if(lit){const f=1+.18*Math.sin(t*11+i*2);g.shadowColor="#ffb347";g.shadowBlur=14;g.fillStyle="#ffb347";g.beginPath();g.ellipse(x,y-5,3*f,6*f,0,0,7);g.fill();
    g.shadowBlur=0;g.fillStyle="#fff3b0";g.beginPath();g.ellipse(x,y-3.5,1.4,3,0,0,7);g.fill()}
  else{g.strokeStyle="#333";g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x,y-3);g.stroke()}
}

function star4(g,x,y,r,t){
  g.save();g.translate(x,y);g.shadowColor="#fff3b0";g.shadowBlur=18;g.fillStyle="#fff7cf";const p=1+.08*Math.sin(t*3);
  g.beginPath();for(let i=0;i<8;i++){const a=i/8*6.283-Math.PI/2,rr=(i%2?r*.2:r*(i%4===0?1:.6))*p;g.lineTo(Math.cos(a)*rr,Math.sin(a)*rr)}
  g.closePath();g.fill();g.restore();
}
