// ===== Rich text: long text fields store Markdown and show it formatted =====
// Supported: **bold**, _italic_, ~~strike~~, `code`, [links](https://…), # headings (1–3), - bullets, 1. numbers,
// - [ ] checklists, > quotes and ``` code blocks. Each line of text is its own <div> in the editor, so the Markdown
// round-trips line for line. A field opts out with options.richText === false; a primary field is always plain.
function isRich(f){return f?.type==='longText'&&f.options?.richText!==false&&S.tables.get(FTABLE.get(f.id))?.primaryFieldId!==f.id;}
function mdUrl(u){u=String(u||'').trim();if(/^mailto:[^\s@]+@[^\s@]+$/i.test(u))return u;return safeUrl(u);}
// groups: 1 escaped char · 2–3 code · 4–5 link · 6/7 bold · 8 strike · 9–10 *italic* · 11–12 _italic_ · 13 bare web address.
// No lookbehind: a Safari that can't parse it would stop the whole script, so italics capture the character before them.
const MD_RE=/\\([\\`*_{}\[\]()#+\-.!>~|])|(`+)(.+?)\2(?!`)|\[((?:\\.|[^\]\\])*)\]\(([^)\s]+)\)|\*\*(?=\S)(.*?[^\s\\])\*\*(?!\*)|__(?=\S)(.*?[^\s\\])__(?!_)|~~(?=\S)(.*?[^\s\\])~~|(^|[^\w*\\])\*(?=[^\s*])(.*?[^\s\\])\*(?!\*)|(^|[^\w\\])_(?=[^\s_])(.*?[^\s\\])_(?!\w)|(https?:\/\/[^\s<>()\[\]]*[^\s<>()\[\].,;:!?'"*_~])/g;
// one line of Markdown → HTML; nolink draws links as plain coloured text (grid cells and cards, where a click selects)
function mdInline(s,nolink){
  s=String(s??'');let out='',i=0;
  const link=(u,inner)=>nolink?`<span class="rt-a">${inner}</span>`:`<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${inner}</a>`;
  for(const m of s.matchAll(MD_RE)){
    out+=esc(s.slice(i,m.index));i=m.index+m[0].length;
    if(m[1]!=null)out+=esc(m[1]);
    else if(m[3]!=null)out+=`<code>${esc(m[3].replace(/^ (.+) $/,'$1'))}</code>`;
    else if(m[5]!=null){const u=mdUrl(m[5]);out+=u?link(u,mdInline(m[4],nolink)):esc(m[0]);}
    else if(m[6]!=null||m[7]!=null)out+=`<strong>${mdInline(m[6]??m[7],nolink)}</strong>`;
    else if(m[8]!=null)out+=`<s>${mdInline(m[8],nolink)}</s>`;
    else if(m[10]!=null)out+=esc(m[9])+`<em>${mdInline(m[10],nolink)}</em>`;
    else if(m[12]!=null)out+=esc(m[11])+`<em>${mdInline(m[12],nolink)}</em>`;
    else{const u=mdUrl(m[13]);out+=u?link(u,esc(m[13])):esc(m[13]);}
  }
  return out+esc(s.slice(i));
}
function mdBlocks(md){
  const L=String(md??'').replace(/\r\n?/g,'\n').split('\n');const B=[];let m;
  for(let i=0;i<L.length;i++){
    const l=L[i];
    if(/^\s*```/.test(l)){const c=[];while(++i<L.length&&!/^\s*```\s*$/.test(L[i]))c.push(L[i]);B.push({k:'pre',text:c.join('\n')});continue;}
    if((m=l.match(/^(#{1,6})\s+(.*)$/)))B.push({k:'h'+Math.min(3,m[1].length),text:m[2]});
    else if((m=l.match(/^>\s?(.*)$/)))B.push({k:'quote',text:m[1]});
    else if((m=l.match(/^\s*[-*+]\s+\[([ xX])\](?:\s+(.*))?$/)))B.push({k:'task',done:m[1]!==' ',text:m[2]||''});
    else if((m=l.match(/^\s*[-*+]\s+(.*)$/)))B.push({k:'ul',text:m[1]});
    else if((m=l.match(/^\s*(\d{1,9})[.)]\s+(.*)$/)))B.push({k:'ol',n:+m[1],text:m[2]});
    else B.push({k:'p',text:l});
  }
  return B;
}
// full HTML: the record's read-only view and the editor
function mdToHtml(md){
  const B=mdBlocks(md);let h='';
  const line=t=>mdInline(t)||'<br>';
  for(let i=0;i<B.length;){
    const b=B[i];
    if(b.k==='ul'||b.k==='ol'||b.k==='task'){
      // bullets and checklist items share one <ul>; a checklist item is li.rt-task
      const same=k=>b.k==='ol'?k==='ol':k==='ul'||k==='task';
      let items='';while(i<B.length&&same(B[i].k)){const x=B[i++];items+=`<li${x.k==='task'?` class="rt-task"${x.done?' data-done':''}`:''}>${line(x.text)}</li>`;}
      h+=b.k==='ol'?`<ol${b.n>1?` start="${b.n}"`:''}>${items}</ol>`:`<ul>${items}</ul>`;continue;
    }
    if(b.k==='quote'){let q='';while(i<B.length&&B[i].k==='quote')q+=`<div>${line(B[i++].text)}</div>`;h+=`<blockquote>${q}</blockquote>`;continue;}
    i++;
    if(b.k==='pre')h+=`<pre><code>${esc(b.text)}</code></pre>`;
    else if(b.k[0]==='h')h+=`<${b.k}>${line(b.text)}</${b.k}>`;
    else h+=`<div>${line(b.text)}</div>`;
  }
  return h;
}
// compact HTML for grid cells and cards: one text line per block, read inside a pre-wrap, line-clamped .tx
function mdCompact(md){
  const out=[];let n=0;
  for(const b of mdBlocks(md)){
    if(b.k!=='ol')n=0;
    const t=mdInline(b.text,true);
    switch(b.k){
      case 'p':if(t.trim())out.push(t);break;
      case 'ul':out.push('• '+t);break;
      case 'ol':n=n?n+1:b.n;out.push(`${n}. ${t}`);break;
      case 'task':out.push(`<span class="rt-ck${b.done?' on':''}">${ic(b.done?'square-check':'square')}</span>${b.done?`<s class="rt-done">${t}</s>`:t}`);break;
      case 'quote':out.push(`<span class="rt-q">${t}</span>`);break;
      case 'pre':for(const l of b.text.split('\n'))out.push(`<code>${esc(l)}</code>`);break;
      default:out.push(`<b>${t}</b>`);
    }
  }
  return out.join('\n');
}
// plain text (search, filters, CSV, lookups): formatting marks removed, list markers kept
const MD_PLAIN=new Map();
function mdPlain(md){
  md=String(md??'');const hit=MD_PLAIN.get(md);if(hit!=null)return hit;
  const un=h=>h.replace(/<[^>]*>/g,'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&amp;/g,'&');
  let n=0;
  const s=mdBlocks(md).map(b=>{if(b.k!=='ol')n=0;const t=un(mdInline(b.text,true));
    switch(b.k){case 'ul':return '- '+t;case 'ol':n=n?n+1:b.n;return `${n}. ${t}`;case 'task':return `[${b.done?'x':' '}] ${t}`;case 'pre':return b.text;default:return t;}}).join('\n');
  if(MD_PLAIN.size>3000)MD_PLAIN.clear();MD_PLAIN.set(md,s);return s;
}

// ----- editor DOM → Markdown -----
const RT_BLOCK=/^(DIV|P|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|SECTION|ARTICLE|HEADER|FOOTER|MAIN|ASIDE|NAV|FIGURE|TABLE|THEAD|TBODY|TR|HR|DL|DT|DD)$/;
const RT_BLOCK_SEL='div,p,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,section,article,header,footer,main,aside,nav,figure,table,tr,hr,dl,dt,dd';
const rtWs=s=>s.replace(/\u200b/g,'').replace(/[\t\n\r\f \u00a0]+/g,' ');
// escape what would read as Markdown in typed text; underscores only where they could open or close italics
const rtEsc=s=>s.replace(/[\\`*\[]/g,'\\$&').replace(/~~/g,'\\~\\~').replace(/(^|[^\w\\])_|_(?=[^\w]|$)/g,m=>m.replace('_','\\_'));
// a paragraph line that starts like a heading, list or quote keeps its text by escaping the marker
const rtEscStart=s=>s.replace(/^(\s*)(#{1,6}\s|>|[-+]\s|```)/,'$1\\$2').replace(/^(\s*\d+)([.)]\s)/,'$1\\$2');
const rtWrap=(s,mk)=>s.split('\n').map(p=>{const m=p.match(/^(\s*)([\s\S]*?)(\s*)$/);return m[2]?m[1]+mk+m[2]+mk+m[3]:p;}).join('\n');
function rtToMd(root){
  const lines=rtLines(root,true);
  while(lines.length&&!lines.at(-1).trim())lines.pop();
  while(lines.length&&!lines[0].trim())lines.shift();
  return lines.join('\n');
}
function rtLines(node,para){
  const out=[];let cur=null;
  const push=s=>out.push(para?rtEscStart(s):s);
  const add=s=>{const p=s.split('\n');cur=(cur??'')+p[0];for(let i=1;i<p.length;i++){push(cur);cur=p[i];}};
  const end=()=>{if(cur!==null){push(cur);cur=null;}};
  const walk=n=>{for(const c of n.childNodes){
    if(c.nodeType===3){const t=rtWs(c.data);if(cur!==null||t.trim())add(rtEsc(t));}
    else if(c.nodeType!==1)continue;
    else if(c.tagName==='BR'){cur=cur??'';end();}
    else if(RT_BLOCK.test(c.tagName)){end();out.push(...rtBlockLines(c));}
    // an inline wrapper around blocks (Google Docs wraps a whole copy in <b>) is looked through, so its blocks stay blocks
    else if(!/^(A|CODE|KBD|SAMP|SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName)&&c.querySelector(RT_BLOCK_SEL))walk(c);
    else add(rtInline(c));
  }};
  walk(node);end();
  return out;
}
function rtItem(li){
  let txt='';const extra=[];
  for(const c of li.childNodes){
    if(c.nodeType===3)txt+=rtEsc(rtWs(c.data));
    else if(c.nodeType!==1)continue;
    else if(c.tagName==='BR')txt+=' ';
    else if(c.tagName==='UL'||c.tagName==='OL')extra.push(...rtBlockLines(c));
    else if(RT_BLOCK.test(c.tagName))txt+=' '+rtLines(c,false).join(' ');
    else txt+=rtInline(c).replace(/\n/g,' ');
  }
  return [txt.trim(),extra];
}
function rtBlockLines(el){
  const tag=el.tagName;
  if(/^H[1-6]$/.test(tag)){const t=rtLines(el,false).join(' ').trim();return t?['#'.repeat(Math.min(3,+tag[1]))+' '+t]:[''];}
  if(tag==='UL'||tag==='OL'){
    let n=+(el.getAttribute('start')||1)||1;const out=[];
    for(const li of el.children){
      if(li.tagName==='UL'||li.tagName==='OL'){out.push(...rtBlockLines(li));continue;}
      const [t,extra]=rtItem(li);
      out.push((tag==='OL'?`${n++}. `:li.classList.contains('rt-task')?`- [${li.hasAttribute('data-done')?'x':' '}] `:'- ')+t,...extra);
    }
    return out;
  }
  if(tag==='BLOCKQUOTE'){const ls=rtLines(el,false);while(ls.length&&!ls.at(-1).trim())ls.pop();return (ls.length?ls:['']).map(l=>('> '+l).trimEnd());}
  if(tag==='PRE')return ['```',...el.textContent.replace(/\n$/,'').split('\n'),'```'];
  if(tag==='HR')return [];
  const ls=rtLines(el,true);
  // web paragraphs are spaced apart, so a blank line follows; Google Docs sets zero margins and spaces with blank lines of its own
  return tag==='P'&&!/^0/.test(el.style.marginBottom)?[...ls,'']:ls;
}
function rtInline(el){
  const tag=el.tagName;
  const inner=()=>{let s='';for(const c of el.childNodes){if(c.nodeType===3)s+=rtEsc(rtWs(c.data));else if(c.nodeType===1){if(c.tagName==='BR')s+='\n';else if(RT_BLOCK.test(c.tagName))s+='\n'+rtBlockLines(c).join('\n')+'\n';else s+=rtInline(c);}}return s;};
  switch(tag){
    case 'B':case 'STRONG':return /^(normal|lighter|[1-5]00)$/.test(el.style?.fontWeight||'')?inner():rtWrap(inner(),'**');
    case 'I':case 'EM':return rtWrap(inner(),'_');
    case 'S':case 'STRIKE':case 'DEL':return rtWrap(inner(),'~~');
    case 'CODE':case 'KBD':case 'SAMP':{const t=rtWs(el.textContent);if(!t.trim())return t;const n=Math.max(0,...(t.match(/`+/g)||[]).map(x=>x.length));const f='`'.repeat(n+1);return n?`${f} ${t} ${f}`:f+t+f;}
    case 'A':{const t=inner();const u=mdUrl(el.getAttribute('href'));if(!u||!t.trim())return t;if(t===u&&!/[\\`*_\[~]/.test(u))return u;return `[${t.replace(/]/g,'\\]')}](${u.replace(/[()\s]/g,c=>encodeURIComponent(c))})`;}
    case 'SCRIPT':case 'STYLE':case 'TEMPLATE':case 'IMG':case 'SVG':case 'svg':case 'VIDEO':case 'AUDIO':case 'IFRAME':case 'OBJECT':case 'BUTTON':case 'INPUT':case 'SELECT':case 'TEXTAREA':return '';
  }
  const st=el.style;
  // Google Docs marks code with a monospace font, not a <code> tag
  if(st&&tag==='SPAN'&&/mono|courier|consolas|menlo/i.test(st.fontFamily)){const c=document.createElement('code');c.textContent=el.textContent;return rtInline(c);}
  let s=inner();
  if(st&&(tag==='SPAN'||tag==='FONT')){
    if(/^(bold|bolder|[6-9]00)$/.test(st.fontWeight))s=rtWrap(s,'**');
    if(st.fontStyle==='italic')s=rtWrap(s,'_');
    if(/line-through/.test(st.textDecorationLine||st.textDecoration||''))s=rtWrap(s,'~~');
  }
  if(tag==='TD'||tag==='TH')s+=' ';
  return s;
}

// ----- the editor -----
const RT_TOOLS=[['bold','bold','Bold','B'],['italic','italic','Italic','I'],['strike','strikethrough','Strikethrough','⇧X'],['code','code','Code','E'],['link','link','Link','K'],null,
  ['h1','heading-1','Heading 1'],['h2','heading-2','Heading 2'],null,['ul','list','Bulleted list','⇧8'],['ol','list-ordered','Numbered list','⇧7'],['task','list-todo','Checklist','⇧9'],['quote','text-quote','Quote']];
function rtEditorHTML(md,{label='Text',rid=''}={}){
  return `<div class="rt-wrap"${rid?` data-rid="${esc(rid)}"`:''}><div class="rt rt-ed" contenteditable="true" role="textbox" aria-multiline="true" aria-label="${esc(label)}" data-in>${mdToHtml(md)}</div><div class="rt-bar" role="toolbar" aria-label="Formatting">${RT_TOOLS.map(t=>t?`<button type="button" class="rt-b" data-rt="${t[0]}" aria-label="${t[2]}" data-tip="${t[2]}${t[3]?` (${MOD}${t[3]})`:''}" tabindex="-1">${ic(t[1])}</button>`:'<span class="rt-sep"></span>').join('')}</div></div>`;
}
const rtUp=(ed,n,sel)=>{for(;n&&n!==ed;n=n.parentNode)if(n.nodeType===1&&n.matches(sel))return n;return null;};
function rtSelNode(ed){const s=getSelection();const n=s?.rangeCount?s.anchorNode:null;if(!n||!ed.contains(n))return null;return n.nodeType===3?n.parentNode:n;}
function rtCaretEnd(ed){const r=document.createRange();r.selectNodeContents(ed.lastElementChild||ed);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);}
const rtTouch=ed=>ed.dispatchEvent(new Event('input',{bubbles:true}));
function rtCmd(w,cmd){
  const ed=$('.rt-ed',w);if(!ed)return;if(document.activeElement!==ed)ed.focus();
  const ex=(c,v=null)=>document.execCommand(c,false,v);
  const n=rtSelNode(ed)||ed;const list=rtUp(ed,n,'li')?.parentNode;
  // the list items the selection touches (the caret's own item when nothing is selected)
  const items=()=>{const s=getSelection();const r=s.rangeCount?s.getRangeAt(0):null;const li=rtUp(ed,rtSelNode(ed),'li');const all=r?$$('ul>li',ed).filter(x=>r.intersectsNode(x)):[];return all.length?all:li?[li]:[];};
  const setTask=(lis,on,done)=>{for(const x of lis){x.classList.toggle('rt-task',on);if(!on||!done)x.removeAttribute('data-done');else x.setAttribute('data-done','');if(!x.classList.length)x.removeAttribute('class');}rtTouch(ed);};
  switch(cmd){
    case 'bold':ex('bold');break;
    case 'italic':ex('italic');break;
    case 'strike':ex('strikeThrough');break;
    case 'code':rtCode(ed);break;
    case 'link':rtLinkOpen(w);return;
    case 'h1':case 'h2':case 'h3':ex('formatBlock',rtUp(ed,n,cmd)?'div':cmd);break;
    case 'quote':if(rtUp(ed,n,'blockquote'))ex('outdent');else ex('formatBlock','blockquote');break;
    case 'ul':{const t=list?.tagName==='UL'?items().filter(x=>x.classList.contains('rt-task')):[];if(t.length)setTask(t,false);else ex('insertUnorderedList');break;}
    case 'ol':ex('insertOrderedList');break;
    case 'task':case 'taskdone':{
      if(list?.tagName==='UL'){const its=items();if(its.length&&its.every(x=>x.classList.contains('rt-task'))&&cmd==='task')ex('insertUnorderedList');else setTask(its,true,cmd==='taskdone');break;}
      ex('insertUnorderedList');setTask(items(),true,cmd==='taskdone');
      break;
    }
  }
  rtState(ed);
}
function rtCode(ed){
  const s=getSelection();const c=rtUp(ed,rtSelNode(ed),'code');
  if(c){c.replaceWith(document.createTextNode(c.textContent));rtTouch(ed);return;}
  if(s.isCollapsed||!ed.contains(s.anchorNode))return;
  const t=s.toString();if(!t.trim()||/\n/.test(t))return;
  document.execCommand('insertHTML',false,`<code>${esc(t)}</code>`);
}
function rtLinkOpen(w){
  const ed=$('.rt-ed',w);const s=getSelection();
  const range=s.rangeCount&&ed.contains(s.anchorNode)?s.getRangeAt(0).cloneRange():null;
  const a=rtUp(ed,rtSelNode(ed),'a');w._link={range,a};
  let bar=$('.rt-linkbar',w);if(!bar){bar=document.createElement('div');bar.className='rt-linkbar';w.appendChild(bar);}
  bar.innerHTML=`<input class="inp" type="url" placeholder="Paste or type a link" aria-label="Link address" value="${esc(a?.getAttribute('href')||'')}">${a?'<button type="button" class="btn ghost" data-rt="unlink">Remove</button>':''}<button type="button" class="btn base" data-rt="link-ok">${a?'Update':'Add link'}</button>`;
  const inp=$('input',bar);inp.focus();inp.select();
}
function rtLinkDone(w,how,refocus=true){
  const bar=$('.rt-linkbar',w);if(!bar)return;const ed=$('.rt-ed',w);const L=w._link||{};const raw=$('input',bar).value.trim();
  const u=how==='ok'&&raw?mdUrl(raw):null;
  if(how==='ok'&&raw&&!u){toast('That doesn’t look like a web address.');return;}
  w._link=null;
  // focus goes back first: removing the focused input fires focusout, which would close the bar a second time
  if(how||refocus)ed.focus();bar.remove();if(!how)return;
  const s=getSelection();if(L.range){s.removeAllRanges();s.addRange(L.range);}
  if(how==='unlink'||(how==='ok'&&!raw)){if(L.a){const r=document.createRange();r.selectNodeContents(L.a);s.removeAllRanges();s.addRange(r);document.execCommand('unlink');}}
  else{
    if(L.a){L.a.setAttribute('href',u);rtTouch(ed);}
    else if(s.isCollapsed)document.execCommand('insertHTML',false,`<a href="${esc(u)}">${esc(raw)}</a>`);
    else document.execCommand('createLink',false,u);
    // the caret lands just after the link, so typing carries on in plain text instead of replacing it
    const r=s.rangeCount&&s.getRangeAt(0);
    if(r){const n=r.endContainer;const a=rtUp(ed,n.nodeType===3?n.parentNode:n,'a')||L.a;const c=document.createRange();if(a?.isConnected)c.setStartAfter(a);else c.setStart(n,r.endOffset);s.removeAllRanges();s.addRange(c);}
  }
  rtState(ed);
}
// toolbar buttons light up for what the caret is in
function rtState(ed){
  const w=ed.closest('.rt-wrap');if(!w)return;const n=rtSelNode(ed);const s=getSelection();
  const q=c=>{try{return document.queryCommandState(c);}catch{return false;}};
  const up=sel=>!!(n&&rtUp(ed,n,sel));const head=up('h1,h2,h3,h4,h5,h6');
  const li=n&&rtUp(ed,n,'li'),list=li?.parentNode;
  const on={bold:up('b,strong')||(s?.isCollapsed&&!head&&q('bold')),italic:up('i,em')||(s?.isCollapsed&&q('italic')),strike:up('s,strike,del')||(s?.isCollapsed&&q('strikeThrough')),
    code:up('code'),link:up('a'),h1:up('h1'),h2:up('h2'),quote:up('blockquote'),
    ul:list?.tagName==='UL'&&!li.classList.contains('rt-task'),ol:list?.tagName==='OL',task:!!li?.classList.contains('rt-task')};
  for(const b of $$('.rt-b',w))b.classList.toggle('on',!!on[b.dataset.rt]);
}
document.addEventListener('selectionchange',()=>{const n=getSelection()?.anchorNode;const ed=(n?.nodeType===3?n.parentNode:n)?.closest?.('.rt-ed');if(ed)rtState(ed);});
// typing "- ", "1. ", "# ", "> " or "[ ] " at the start of a line turns it into that block
const RT_MD_KEYS={'- ':'ul','* ':'ul','+ ':'ul','1. ':'ol','1) ':'ol','# ':'h1','## ':'h2','### ':'h3','> ':'quote','[] ':'task','[ ] ':'task','[x] ':'taskdone'};
function rtShortcut(ed){
  const s=getSelection();if(!s.rangeCount||!s.isCollapsed)return;const r=s.getRangeAt(0);
  let blk=r.startContainer.nodeType===3?r.startContainer.parentNode:r.startContainer;
  blk=rtUp(ed,blk,'div,p,li,h1,h2,h3,h4,h5,h6')||ed;
  const pre=document.createRange();pre.setStart(blk,0);pre.setEnd(r.startContainer,r.startOffset);
  const cmd=RT_MD_KEYS[pre.toString().replace(/\u00a0/g,' ')];if(!cmd)return;
  if(blk.tagName==='LI'){if(!cmd.startsWith('task')||blk.parentNode.tagName!=='UL'||blk.classList.contains('rt-task'))return;}
  else if(rtUp(ed,blk,'li,pre,blockquote,h1,h2,h3,h4,h5,h6'))return;
  s.removeAllRanges();s.addRange(pre);document.execCommand('delete');
  rtCmd(ed.closest('.rt-wrap'),cmd);
}
// a web address becomes a link once a space or a new line follows it (as in Docs), matching how the saved text shows it
const RT_AUTO=/(^|[\s(\[])((?:https?:\/\/|www\.)[^\s<>()\[\]]*[^\s<>()\[\].,;:!?'"*_~])[.,;:!?'")\]*_~]*$/i;
function rtAutoLink(ed,back=0){
  const s=getSelection();if(!s.rangeCount||!s.isCollapsed)return;
  const n=s.anchorNode,o=s.anchorOffset;
  if(n?.nodeType!==3||!ed.contains(n)||rtUp(ed,n.parentNode,'a,code,pre')||(back&&!/\s/.test(n.data[o-1]||'')))return;
  const m=n.data.slice(0,o-back).match(RT_AUTO);const u=m&&mdUrl(m[2]);if(!u)return;
  const start=m.index+m[1].length,end=start+m[2].length;
  const r=document.createRange();r.setStart(n,start);r.setEnd(n,end);s.removeAllRanges();s.addRange(r);
  document.execCommand('createLink',false,u);
  // the caret goes back where it was, just after the link and anything typed after it
  const lr=s.rangeCount&&s.getRangeAt(0);const a=lr&&$$('a',ed).find(x=>lr.intersectsNode(x));if(!a)return;
  const k=o-end,t=a.nextSibling,c=document.createRange();
  if(k>0&&t?.nodeType===3)c.setStart(t,Math.min(k,t.length));else c.setStartAfter(a);
  s.removeAllRanges();s.addRange(c);
}
function rtPaste(e){
  const cd=e.clipboardData;if(!cd)return;const html=cd.getData('text/html'),text=cd.getData('text/plain');
  if(!html&&!text)return;
  e.preventDefault();
  const md=(html?rtToMd(new DOMParser().parseFromString(html,'text/html').body):text.replace(/\r\n?/g,'\n')).replace(/\n{3,}/g,'\n\n');
  if(!md.includes('\n')&&!html){document.execCommand('insertText',false,md);return;}
  const B=mdBlocks(md);
  document.execCommand('insertHTML',false,B.length===1&&B[0].k==='p'?mdInline(md):mdToHtml(md));
}
// wire editors inside root: toolbar, shortcuts, checklists, links and paste. save(ed, markdown) runs after a
// pause in typing and when focus leaves the editor; pass null where the caller saves on its own (the grid).
function rtBind(root,save){
  const timers=new WeakMap();
  const flush=ed=>{clearTimeout(timers.get(ed));timers.delete(ed);if(save)save(ed,rtToMd(ed));};
  root.addEventListener('input',e=>{
    const ed=e.target.closest?.('.rt-ed');if(!ed)return;
    if(e.inputType==='insertText'&&e.data===' '){rtShortcut(ed);rtAutoLink(ed,1);}
    // a new checklist item starts unchecked, whatever the one above it was
    if(e.inputType==='insertParagraph'){const li=rtUp(ed,rtSelNode(ed),'li');if(li&&!li.textContent.trim())li.removeAttribute('data-done');}
    if(save){clearTimeout(timers.get(ed));timers.set(ed,setTimeout(()=>flush(ed),800));}
  });
  root.addEventListener('focusout',e=>{
    const w=e.target.closest?.('.rt-wrap');if(!w||w.contains(e.relatedTarget))return;
    if($('.rt-linkbar',w))rtLinkDone(w,null,false);
    const ed=$('.rt-ed',w);if(ed&&save)flush(ed);
  });
  root.addEventListener('mousedown',e=>{
    if(e.target.closest('.rt-bar button,.rt-linkbar button'))e.preventDefault();
    const li=e.target.closest?.('.rt-ed li.rt-task');const x=li&&e.clientX-li.getBoundingClientRect().left;
    if(li&&e.target===li&&x<2&&x>-26){e.preventDefault();li.toggleAttribute('data-done');rtTouch(li.closest('.rt-ed'));}
  });
  root.addEventListener('click',e=>{
    const b=e.target.closest('.rt-wrap [data-rt]');
    if(b){const w=b.closest('.rt-wrap');const k=b.dataset.rt;if(k==='link-ok')rtLinkDone(w,'ok');else if(k==='unlink')rtLinkDone(w,'unlink');else rtCmd(w,k);return;}
    const a=e.target.closest('.rt-ed a[href]');
    if(a&&(e.metaKey||e.ctrlKey)){e.preventDefault();const l=document.createElement('a');l.href=a.href;l.target='_blank';l.rel='noopener noreferrer';l.click();}
  });
  root.addEventListener('keydown',e=>{
    if(e.target.matches?.('.rt-linkbar input')){
      e.stopPropagation();const w=e.target.closest('.rt-wrap');
      if(e.key==='Enter'){e.preventDefault();rtLinkDone(w,'ok');}else if(e.key==='Escape'){e.preventDefault();rtLinkDone(w,null);}
      return;
    }
    const ed=e.target.closest?.('.rt-ed');if(!ed)return;const w=ed.closest('.rt-wrap');
    if(e.key==='Escape'){flush(ed);return;}
    // Return and Shift+Return: link the address before the line ends (this runs before the grid's own Return handling)
    if(e.key==='Enter'&&!e.isComposing&&!e.metaKey&&!e.ctrlKey&&!e.altKey)rtAutoLink(ed);
    const mod=e.metaKey||e.ctrlKey;if(!mod||e.altKey)return;
    const k=e.key.toLowerCase();let cmd=null;
    if(!e.shiftKey)cmd={b:'bold',i:'italic',e:'code',k:'link',u:'none'}[k];
    else cmd={x:'strike',Digit7:'ol',Digit8:'ul',Digit9:'task'}[k==='x'?'x':e.code];
    if(!cmd)return;
    e.preventDefault();e.stopPropagation();if(cmd!=='none')rtCmd(w,cmd);
  });
  root.addEventListener('paste',e=>{if(e.target.closest?.('.rt-ed'))rtPaste(e);});
  root.addEventListener('drop',e=>{if(e.target.closest?.('.rt-ed')&&e.dataTransfer?.files?.length)e.preventDefault();});
}
