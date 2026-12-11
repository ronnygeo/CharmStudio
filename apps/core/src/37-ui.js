/* The charm's own furniture, painted by the core (CONTRACTS §2i):
   /ui/band.jpg      the words band under every picture: deep plum velvet with a soft sheen and a gold braided rope
                     along its top, cut to the round screen (466 x 182, the screen's y 284-466). The charm writes the
                     words over it in ui.ink.
   /wait/vNN.spv     the countdown for N sleeps, full screen, one still frame: the workshop on a far hill, which comes
                     closer every day; snow in front, the elf by a wooden signpost, "until Door 1 opens!".
   /wait/sNN.jpg     the signboard for N sleeps; the charm draws it over the scene's board at countdown.sign_at. */
const BAND_H=466-BAND,SIGN=[290,206,100,82];                  // the signboard's place on the screen, in px
const UI_INK="#fbe9c3",UI_DOT="#f0c86e",UI_DIM="#8a6a3a";
// Where the words may go on the screen (px): below the rope and above the page dots (§2i). The charm centres its
// lines in this box and shrinks the line gap to fit, so no line ever touches the rope.
const UI_TEXT={top:298,bottom:408};
function bandImage(){
  const cv=canvas(PX,BAND_H),g=cv.getContext("2d");g.fillStyle="#000";g.fillRect(0,0,PX,BAND_H);
  g.save();g.beginPath();g.arc(233,233-BAND,233,0,7);g.clip();
  const v=g.createLinearGradient(0,0,0,BAND_H);v.addColorStop(0,"#4c1339");v.addColorStop(.55,"#330b29");v.addColorStop(1,"#1d0517");g.fillStyle=v;g.fillRect(0,0,PX,BAND_H);
  const sh=g.createRadialGradient(150,30,10,150,30,260);sh.addColorStop(0,"rgba(255,190,230,.13)");sh.addColorStop(1,"rgba(255,190,230,0)");g.fillStyle=sh;g.fillRect(0,0,PX,BAND_H);   // the velvet's sheen
  for(let k=0;k<4;k++){const y=40+k*34,f=g.createLinearGradient(0,y-12,0,y+12);f.addColorStop(0,"rgba(0,0,0,0)");f.addColorStop(.5,"rgba(0,0,0,.10)");f.addColorStop(1,"rgba(0,0,0,0)");g.fillStyle=f;g.fillRect(0,y-12,PX,24)}   // soft folds
  g.fillStyle="#7a5a22";g.fillRect(0,0,PX,8);                                                      // the braided gold rope, slim, at the very top
  for(let x=-6;x<PX+6;x+=7){g.save();g.translate(x,4);g.rotate(-.7);const r=g.createLinearGradient(0,-4,0,4);r.addColorStop(0,"#fff0b0");r.addColorStop(.5,"#f0c86e");r.addColorStop(1,"#a8782a");
    g.fillStyle=r;g.beginPath();g.ellipse(0,0,5.4,2.6,0,0,7);g.fill();g.restore()}
  g.fillStyle="rgba(240,200,110,.35)";g.fillRect(0,10,PX,1);
  g.restore();return cv;
}
// The signboard: wood planks, nails, a gold inset line, the number big, "sleeps" under it.
function drawBoard(g,x,y,w,h,n){
  const wd=g.createLinearGradient(0,y,0,y+h);wd.addColorStop(0,"#9a6a3c");wd.addColorStop(1,"#6b4223");g.fillStyle=wd;g.fillRect(x,y,w,h);
  g.strokeStyle="rgba(60,30,10,.45)";g.lineWidth=1.5;for(const k of[1,2]){g.beginPath();g.moveTo(x,y+h*k/3);g.lineTo(x+w,y+h*k/3);g.stroke()}
  g.strokeStyle="rgba(240,200,110,.8)";g.lineWidth=2;g.strokeRect(x+5,y+5,w-10,h-10);
  for(const[a,b]of[[x+8,y+8],[x+w-8,y+8],[x+8,y+h-8],[x+w-8,y+h-8]]){g.fillStyle="#3a2414";g.beginPath();g.arc(a,b,2,0,7);g.fill()}
  if(n==null)return;
  g.textAlign="center";g.textBaseline="alphabetic";g.font="700 "+Math.round(h*.56)+"px Georgia,'Times New Roman',serif";   // lettering scaled to the board
  g.lineWidth=4;g.strokeStyle="#3a2414";g.strokeText(String(n),x+w/2,y+h*.64);g.fillStyle="#fff1b0";g.fillText(String(n),x+w/2,y+h*.64);
  g.font="italic 600 "+Math.round(h*.17)+"px Georgia,'Times New Roman',serif";g.fillStyle="#fbe9c3";g.fillText(n===1?"sleep":"sleeps",x+w/2,y+h*.88);
}
function signImage(n){const cv=canvas(SIGN[2],SIGN[3]),g=cv.getContext("2d");drawBoard(g,0,0,SIGN[2],SIGN[3],n);return cv}
// n sleeps of max: the workshop grows from far (n = max) to near (n = 1), and its windows light up as the day gets close.
function countdownScene(g,t,phrase,n,max){
  const z=max>1?clamp(1-(n-1)/(max-1)):1,sc=.5+z*.85,cx=100+z*20,base=134+z*16;
  const day=homeDay();if(day)sky(g,ENV.hour);else{nightSky(g);stars(g,t,1,60)}
  g.fillStyle=day?"#cfdef2":"#26304f";g.beginPath();g.ellipse(cx,150-z*6,150+z*60,30+z*18,0,0,7);g.fill();             // the far hill, rising as it nears
  g.save();g.translate(cx-125*sc,base-140*sc);g.scale(sc,sc);workshop(g,t,day?0:1,1+z*.6);g.restore();
  const gr=g.createLinearGradient(0,150,0,240);gr.addColorStop(0,day?"#f2f6fd":"#8a97c0");gr.addColorStop(.4,day?"#b4c6e6":"#4a5886");gr.addColorStop(1,day?"#6f86b8":"#232d55");
  g.fillStyle=gr;g.beginPath();g.moveTo(0,162);g.quadraticCurveTo(120,140,240,160);g.lineTo(240,240);g.lineTo(0,240);g.closePath();g.fill();   // the snow
  for(let i=0;i<34;i++){const x=R(i)*240,y=156+Math.abs(x-120)*.04+R(i+9)*30,a=.35+.35*Math.sin(t*2+i);blob(g,"rgba(255,255,255,"+a.toFixed(2)+")",x,y,1,1)}   // glints
  if(day)magicTree(g,196,162,1.25,t);   // a day home has no board: the small glowing tree, and the number in the words below
  else{g.fillStyle="#5a3a20";for(const px of[SIGN[0]/KS+12,SIGN[0]/KS+SIGN[2]/KS-16])g.fillRect(px,(SIGN[1]+SIGN[3])/KS-2,4,170-(SIGN[1]+SIGN[3])/KS);   // the posts
    g.save();g.setTransform(1,0,0,1,0,0);drawBoard(g,SIGN[0],SIGN[1],SIGN[2],SIGN[3],null);g.restore()}                              // the board (the charm draws the number)
  g.save();g.translate(80-122*.55,170-141*.55);g.scale(.55,.55);drawFriend(g,t);g.restore();                                          // the elf on the snow
  for(let i=0;i<6;i++){const k=(t*.3+R(i))%1;g.save();g.globalCompositeOperation="lighter";glow(g,20+R(i+4)*200,150+R(i+2)*40-k*10,4,"rgba(220,255,150,"+(.7*Math.sin(k*Math.PI)).toFixed(2)+")");g.restore()}   // motes of light
  g.textAlign="center";g.font="700 15px Georgia,'Times New Roman',serif";g.lineWidth=3;g.strokeStyle="#1c2a55";
  const s="until "+phrase;
  if(day){const top=n+(n===1?" sleep":" sleeps");g.font="700 21px Georgia,'Times New Roman',serif";g.strokeText(top,120,190);g.fillStyle="#ffe9a6";g.fillText(top,120,190);
    g.font="700 14px Georgia,'Times New Roman',serif";g.strokeText(s,120,209);g.fillStyle="#fbe9c3";g.fillText(s,120,209)}
  else{g.strokeText(s,120,204);g.fillStyle="#fbe9c3";g.fillText(s,120,204)}
}
