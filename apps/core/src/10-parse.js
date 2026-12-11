/* The Charm Story format (CONTRACTS.md §1): YAML-ish front matter, then "## Kind: title" sections of key: value
   lines. A deliberately small reader: scalars, flow maps {x: 1}, flow lists [1,2], "- item" lists, and a fenced
   ```svg block (after "scene: |" or "scene:"). Every value keeps its line number for errors. */
const TEXT_KEYS={title:1,letter:1,found:1,after_found:1,words:1,banner:1,child:1,pages:1};
function unquote(s){s=s.trim();if(s.length>1&&(s[0]==='"'&&s.endsWith('"')||s[0]==="'"&&s.endsWith("'")))return s.slice(1,-1).replace(/\\"/g,'"');return s}
function stripComment(s){const m=s.match(/^((?:[^"'#]|"[^"]*"|'[^']*')*?)\s+#.*$/);return m?m[1]:s.replace(/^#.*$/,"")}

function parseStory(text){
  const errors=[],warnings=[];
  let lines=String(text).replace(/\r\n?/g,"\n").split("\n");
  // Models often wrap the whole file in ```markdown fences: drop an outer fence.
  let first=lines.findIndex(l=>l.trim()!=="");
  if(first>=0&&/^```(markdown|md)?\s*$/.test(lines[first].trim())){
    let last=lines.length-1;while(last>first&&lines[last].trim()==="")last--;
    if(lines[last].trim()==="```"){lines[first]="";lines[last]=""}
  }
  const out={meta:{},sections:[],errors,warnings};
  let i=0;while(i<lines.length&&lines[i].trim()==="")i++;
  if(i>=lines.length||lines[i].trim()!=="---"){errors.push({line:i+1,msg:"the story must start with front matter (a line with ---)"});return out}
  const metaStart=i+1;i++;
  const meta=[];
  while(i<lines.length&&lines[i].trim()!=="---"){meta.push([i+1,lines[i]]);i++}
  if(i>=lines.length){errors.push({line:metaStart,msg:"the front matter is not closed with ---"});return out}
  i++;
  out.meta=readBlock(meta,errors);
  // "### Act: title" inside a chapter starts one of its acts (CONTRACTS §2e); its lines go to the act.
  let cur=null,body=[],act=null;
  const flush=()=>{if(cur){cur.keys=readBlock(body,errors);(cur.acts||[]).forEach(a=>{a.keys=readBlock(a.rows,errors);delete a.rows});out.sections.push(cur)}act=null};
  for(;i<lines.length;i++){
    const l=lines[i],m=l.match(/^##\s+([A-Za-z]+)\s*(?::\s*(.*))?$/),am=l.match(/^###\s+Act\s*:\s*(.*)$/i);
    if(m&&!l.startsWith("###")){flush();cur={kind:m[1].toLowerCase(),title:unquote(m[2]||""),line:i+1};body=[];continue}
    if(am&&cur){act={title:unquote(am[1]||""),line:i+1,rows:[]};(cur.acts=cur.acts||[]).push(act);continue}
    if(act){act.rows.push([i+1,l]);continue}
    if(cur)body.push([i+1,l]);
    else if(l.trim()&&!/^#\s/.test(l.trim())&&!/^<!--/.test(l.trim()))warnings.push({line:i+1,msg:"text before the first ## section is ignored"});
  }
  flush();
  return out;
}

// A block of "key: value" lines -> {key: {v, line}}. Lists become arrays, fenced svg a string.
function readBlock(rows,errors){
  const keys={};
  for(let r=0;r<rows.length;r++){
    const[ln,raw]=rows[r];if(raw.trim()===""||/^#(\s|$)/.test(raw.trim()))continue;
    if(/^\s*<!--/.test(raw))continue;
    const m=raw.match(/^\s*([A-Za-z_][\w-]*)\s*:\s?(.*)$/);
    if(!m){if(raw.trim().startsWith("-"))errors.push({line:ln,msg:"a list item without a key above it (pages:?)"});
      else errors.push({line:ln,msg:"expected \"key: value\", got: "+raw.trim().slice(0,40)});continue}
    const key=m[1].toLowerCase().replace(/-/g,"_");let v=m[2];
    v=TEXT_KEYS[key]?v.replace(/\s{2,}#\s.*$/,""):stripComment(v);   // words keep a "#" unless it follows 2+ spaces
    v=v.trim();
    if(keys[key])errors.push({line:ln,msg:"\""+key+"\" is given twice (first on line "+keys[key].line+")"});
    // a fenced block: "key: |" or "key:" then ```lang ... ```
    let nx=r+1;while(nx<rows.length&&rows[nx][1].trim()==="")nx++;
    if((v==="|"||v==="")&&nx<rows.length&&/^\s*```/.test(rows[nx][1])){
      const fence=[];let k=nx+1,closed=false;
      for(;k<rows.length;k++){if(/^\s*```\s*$/.test(rows[k][1])){closed=true;break}fence.push(rows[k][1])}
      if(!closed)errors.push({line:rows[nx][0],msg:"the ``` block is never closed"});
      keys[key]={v:dedent(fence).join("\n"),line:ln,fenced:rows[nx][1].trim().slice(3).trim()||"text"};r=k;continue;
    }
    if(v==="|"){const blk=[];let k=r+1;for(;k<rows.length&&(/^\s+\S/.test(rows[k][1])||rows[k][1].trim()==="");k++)blk.push(rows[k][1]);
      keys[key]={v:dedent(blk).join("\n").trim(),line:ln};r=k-1;continue}
    if(v===""){                       // a "- item" list follows (or nothing)
      const items=[];let k=r+1;
      for(;k<rows.length;k++){const t=rows[k][1];if(t.trim()==="")continue;const im=t.match(/^\s*-\s+(.*)$/);if(!im)break;items.push({v:unquote(im[1]),line:rows[k][0]})}
      keys[key]=items.length?{v:items.map(x=>x.v),line:ln,items}:{v:"",line:ln};r=k-1;continue;
    }
    if(v.startsWith("[")&&v.endsWith("]")&&key!=="pages")keys[key]={v:v.slice(1,-1).split(",").map(x=>unquote(x)).filter(x=>x!==""),line:ln,flow:true};
    else if(v.startsWith("[")&&key==="pages")keys[key]={v:splitFlow(v.slice(1,-1)).map(unquote),line:ln};
    else if(v.startsWith("{")&&v.endsWith("}")){const o={};for(const part of splitFlow(v.slice(1,-1))){const kv=part.match(/^\s*(\w+)\s*:\s*(.*)$/);if(kv)o[kv[1].toLowerCase()]=unquote(kv[2]);else errors.push({line:ln,msg:"cannot read \""+part.trim()+"\" in {…}"})}keys[key]={v:o,line:ln,map:true}}
    else keys[key]={v:unquote(v),line:ln};
  }
  return keys;
}
function splitFlow(s){const out=[];let cur="",q="";for(const ch of s){if(q){cur+=ch;if(ch===q)q="";continue}if(ch==='"'||ch==="'"){q=ch;cur+=ch;continue}if(ch===","){out.push(cur);cur="";continue}cur+=ch}if(cur.trim())out.push(cur);return out.map(x=>x.trim())}
function dedent(rows){const ind=Math.min(...rows.filter(l=>l.trim()).map(l=>l.match(/^\s*/)[0].length).concat([1e9]));return rows.map(l=>l.slice(ind===1e9?0:ind))}
