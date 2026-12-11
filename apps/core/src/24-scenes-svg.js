/* Inline SVG scenes: viewBox 0 0 240 146 over the picture band. Each frame applies the data-anim moves at time t,
   then the SVG is rasterised through an Image (no network: data: URL). Periods divide 2 s, so loops are seamless. */
const ANIM={
  bob:(t,i)=>({tr:"translate(0 "+(Math.sin(Math.PI*t+i)*3).toFixed(2)+")"}),
  drift:(t,i)=>({tr:"translate("+(Math.sin(Math.PI*t+i)*6).toFixed(2)+" 0)"}),
  twinkle:(t,i)=>({op:(.55+.45*Math.sin(2*Math.PI*t+i*1.7)).toFixed(3)}),
  pulse:(t,i)=>({css:"scale("+(1+.08*Math.sin(2*Math.PI*t+i)).toFixed(3)+")"}),
  spin:(t,i)=>({css:"rotate("+((t*180+i*30)%360).toFixed(1)+"deg)"}),
};
function svgFrameText(svg,t,px){
  // Without xmlns every element parses into no namespace and draws nothing: add it before parsing.
  if(!/<svg[^>]*\sxmlns\s*=/.test(svg))svg=svg.replace(/<svg\b/,'<svg xmlns="http://www.w3.org/2000/svg"');
  if(/xlink:/.test(svg)&&!/xmlns:xlink/.test(svg))svg=svg.replace(/<svg\b/,'<svg xmlns:xlink="http://www.w3.org/1999/xlink"');
  const doc=new DOMParser().parseFromString(svg,"image/svg+xml"),root=doc.documentElement;
  if(doc.getElementsByTagName("parsererror").length)throw new Error("the svg scene is not valid XML");
  if(!root||root.nodeName.toLowerCase()!=="svg")throw new Error("the svg scene does not parse");
  if(!root.getAttribute("viewBox"))root.setAttribute("viewBox","0 0 240 146");
  root.setAttribute("width",String(px));root.setAttribute("height",String(Math.round(px*146/240)));
  root.setAttribute("preserveAspectRatio","xMidYMid slice");
  const els=Array.prototype.slice.call(root.querySelectorAll("[data-anim]"));
  els.forEach((el,i)=>{
    const kinds=String(el.getAttribute("data-anim")).split(/[\s,|]+/).filter(k=>ANIM[k]);if(!kinds.length)return;
    const wrap=doc.createElementNS("http://www.w3.org/2000/svg","g");el.parentNode.insertBefore(wrap,el);wrap.appendChild(el);
    let tr="",css="";
    for(const k of kinds){const a=ANIM[k](t,i);if(a.tr)tr+=a.tr+" ";if(a.css)css+=a.css+" ";if(a.op)wrap.setAttribute("opacity",a.op)}
    if(tr)wrap.setAttribute("transform",tr.trim());
    if(css){const inner=doc.createElementNS("http://www.w3.org/2000/svg","g");wrap.insertBefore(inner,el);inner.appendChild(el);
      inner.setAttribute("style","transform-box:fill-box;transform-origin:center;transform:"+css.trim())}
  });
  return new XMLSerializer().serializeToString(root);
}
// REF: CONTRACTS §2m — <g data-char="companion" data-at="x y s [flip]"/> stands the story's own companion in the picture ("friend" is the old name).
function svgChars(svg){const out=[],re=/<g\b[^>]*data-char="companion"[^>]*>/g;let m;
  while((m=re.exec(svg))){const a=/data-at="([^"]*)"/.exec(m[0]),v=a?a[1].trim().split(/[\s,]+/):[];
    const w=/data-wear="([^"]*)"/.exec(m[0]),wear={};(w?w[1]:"").split(/[\s,]+/).forEach(k=>{if(k)wear[k]=1});
    out.push({x:+v[0]||120,y:+v[1]||130,s:+v[2]||.4,flip:v[3]==="flip",o:{bare:/data-bare/.test(m[0]),happy:/data-happy/.test(m[0]),wear,who:(/data-who="(\w+)"/.exec(m[0])||[])[1]}})}
  return out}
function svgImage(svg,t,px){
  const chars=svgChars(svg);
  return new Promise((res,rej)=>{const img=new Image();img.onerror=()=>rej(new Error("the svg scene could not be drawn"));
    img.onload=()=>{if(!chars.length)return res(img);
      const k=px/240,c=document.createElement("canvas");c.width=px;c.height=Math.round(px*146/240);const g=c.getContext("2d");
      g.drawImage(img,0,0,c.width,c.height);g.scale(k,k);
      for(const ch of chars){g.save();g.translate(ch.x,ch.y);g.scale(ch.flip?-ch.s:ch.s,ch.s);g.translate(-122,-141);drawFriend(g,t,ch.o);g.restore()}
      res(c)};
    img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svgFrameText(svg,t,px))});
}
