// ===== Popovers, menus, modals, dialogs, toasts =====
let POP=null,POP_CLOSED={anchor:null,at:0};
const MODALS=[];
function rectOf(a){return a&&a.getBoundingClientRect?a.getBoundingClientRect():a;}
// an anchor element can be swapped out under an open popup (e.g. the grid repaints the cell after a pick):
// find its replacement if it's a grid cell, otherwise stay where we last were
function liveAnchor(a){
  if(!a?.nodeType||a.isConnected)return a;
  const row=a.closest?.('.g-row')||a.parentNode;
  if(a.dataset?.f&&row?.dataset?.r){const c=document.querySelector(`.g-row[data-r="${CSS.escape(row.dataset.r)}"] .g-c[data-f="${CSS.escape(a.dataset.f)}"]`);if(c)return c;}
  return null;
}
function positionPop(el,anchor,align){
  const live=liveAnchor(anchor);if(live&&POP&&POP.el===el)POP.anchor=live;
  const r=live?rectOf(live):el._lastR;if(!r)return;el._lastR=r;const vw=innerWidth,vh=innerHeight;
  const w=el.offsetWidth,h=el.offsetHeight;
  // 'flyout' opens beside the anchor, out to its right (falls back below when there is no room)
  if(align==='flyout'&&r.right+6+w<=vw-8){el.style.left=(r.right+6)+'px';el.style.top=clamp(r.top,8,Math.max(8,vh-h-8))+'px';return;}
  let x=align==='right'?r.right-w:r.left;x=clamp(x,8,Math.max(8,vw-w-8));
  let y=r.bottom+4;
  if(y+h>vh-8){if(r.top-h-4>=8)y=r.top-h-4;else y=Math.max(8,vh-h-8);}
  el.style.left=x+'px';el.style.top=y+'px';
}
function openPop(anchor,html,{cls='',align='left',onClose,minWidth}={}){
  closePop();
  const el=document.createElement('div');el.className='pop '+cls;el.innerHTML=html;
  if(minWidth)el.style.minWidth=Math.min(minWidth,innerWidth-16)+'px';
  $('#layer').appendChild(el);
  POP={el,anchor,onClose,align,refresh:null};
  positionPop(el,anchor,align);
  return el;
}
function repositionPop(){if(POP)positionPop(POP.el,POP.anchor,POP.align);}
function closePop(){
  if(!POP)return;const p=POP;POP=null;
  POP_CLOSED={anchor:p.anchor,at:Date.now()};
  p.el.remove();p.onClose?.();
}
// toolbar buttons: a second click on the same anchor closes instead of reopening
// a toolbar re-render can swap the button for an identical one, so match on data-act too
function sameAnchor(a,b){return a===b||(!!a&&!!b&&!!a.dataset?.act&&a.dataset.act===b.dataset?.act&&a.dataset.f===b.dataset?.f&&!a.isConnected);}
function togglePop(anchor,open){if(POP&&sameAnchor(POP.anchor,anchor)){closePop();return;}if(sameAnchor(POP_CLOSED.anchor,anchor)&&Date.now()-POP_CLOSED.at<250)return;open();}
// a popover that redraws itself on every data change; inputs keep focus because a focused popover is left alone
function livePop(anchor,build,opts={}){
  const h0=build();const el=openPop(anchor,h0,opts);el._raw=h0;
  POP.refresh=()=>{
    if(!POP||POP.el!==el)return;
    if(POP.anchor&&!POP.anchor.isConnected&&POP.anchor.dataset?.act){const n=document.querySelector(`[data-act="${CSS.escape(POP.anchor.dataset.act)}"]`);if(n)POP.anchor=n;}
    if(el.contains(document.activeElement)&&document.activeElement.matches('input,textarea'))return;
    const h=build();if(h===el._raw)return;el._raw=h;el.innerHTML=h;repositionPop();opts.after?.(el);
  };
  opts.after?.(el);
  return el;
}
document.addEventListener('pointerdown',e=>{
  if(!POP)return;if(POP.el.contains(e.target))return;
  if(e.target.closest&&e.target.closest('.modal-wrap')&&!MODALS.length)return;
  closePop();
},true);
addEventListener('resize',()=>repositionPop());
function openMenu(anchor,items,opts={}){
  const html=items.map((it,i)=>it.sep?'<div class="menu-sep"></div>':it.head?`<div class="menu-h">${esc(it.head)}</div>`:`<button class="menu-i${it.danger?' danger':''}" data-i="${i}" ${it.disabled?'disabled':''}>${it.icon?(it.color?`<span class="vt-ic" style="color:${it.color}">${ic(it.icon)}</span>`:ic(it.icon)):''}<span>${esc(it.label)}</span>${it.hint?`<span class="menu-hint">${esc(it.hint)}</span>`:''}${it.checked?ic('check','mk'):''}</button>`).join('');
  const el=openPop(anchor,html,{cls:'menu',...opts});
  el.addEventListener('click',e=>{const b=e.target.closest('.menu-i');if(!b||b.disabled)return;const it=items[+b.dataset.i];closePop();it.fn?.();});
  return el;
}
function openModal(html,{cls='',onClose,refresh,closeOnBackdrop=true}={}){
  closePop();
  const wrap=document.createElement('div');wrap.className='modal-wrap';
  wrap.innerHTML=`<div class="modal ${cls}" role="dialog" aria-modal="true">${html}</div>`;
  $('#layer-modal').appendChild(wrap);
  const m={wrap,el:wrap.firstChild,onClose,refresh};
  MODALS.push(m);
  wrap.addEventListener('pointerdown',e=>{if(e.target===wrap&&closeOnBackdrop)m.downOnBackdrop=true;});
  wrap.addEventListener('click',e=>{if(e.target===wrap&&m.downOnBackdrop)closeModal(m);m.downOnBackdrop=false;});
  return m;
}
function closeModal(m){
  m=m||MODALS.at(-1);if(!m)return;const i=MODALS.indexOf(m);if(i<0)return;
  const a=document.activeElement;if(a&&m.el.contains(a)&&typeof a.blur==='function')a.blur();
  MODALS.splice(i,1);m.wrap.remove();m.onClose?.();
  scheduleRender();
}
// a choice dialog takes focus itself (no ring drawn on a button nobody tabbed to); Enter picks its main button
function dialogKeys(m){m.el.tabIndex=-1;m.el.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.target.matches('button,input,textarea')){e.preventDefault();$('.dlg-f .btn:not(.ghost)',m.el)?.click();}});setTimeout(()=>m.el.focus(),0);}
function confirmDialog({title,body='',ok='OK',danger=false}){
  return new Promise(res=>{
    let done=false;
    const m=openModal(`<div class="dlg"><h3>${esc(title)}</h3>${body?`<p>${esc(body)}</p>`:''}<div class="dlg-f"><button class="btn ghost" data-a="no">Cancel</button><button class="btn ${danger?'danger':'pri'}" data-a="yes">${esc(ok)}</button></div></div>`,{cls:'m-sm',onClose:()=>{if(!done)res(false);}});
    m.el.addEventListener('click',e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;done=true;closeModal(m);res(a==='yes');});
    dialogKeys(m);
  });
}
function promptDialog({title,value='',ok='Save',placeholder=''}){
  return new Promise(res=>{
    let done=false;
    const m=openModal(`<form class="dlg"><h3>${esc(title)}</h3><input class="inp wide" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="200"><div class="dlg-f"><button type="button" class="btn ghost" data-a="no">Cancel</button><button class="btn pri" type="submit">${esc(ok)}</button></div></form>`,{cls:'m-sm',onClose:()=>{if(!done)res(null);}});
    const inp=$('input',m.el);setTimeout(()=>{inp.focus();inp.select();},0);
    m.el.addEventListener('submit',e=>{e.preventDefault();done=true;const v=inp.value;closeModal(m);res(v);});
    m.el.addEventListener('click',e=>{if(e.target.closest('[data-a=no]')){done=true;closeModal(m);res(null);}});
  });
}
/* ---------- Tooltips: any element with data-tip shows its text on hover or keyboard focus, after a short pause ---------- */
const TIP={el:null,on:null,t:0};
function showTip(a){
  // data-tip-trunc names the text inside a that must be cut off for the tip to show
  const tr=a.dataset.tipTrunc;if(tr){const t=a.querySelector(tr);if(!t||t.scrollWidth<=t.clientWidth+1)return;}
  if(!TIP.el){TIP.el=document.createElement('div');TIP.el.className='tip';TIP.el.setAttribute('role','tooltip');document.body.appendChild(TIP.el);}
  TIP.on=a;TIP.el.textContent=a.dataset.tip;TIP.el.classList.add('on');
  const r=a.getBoundingClientRect(),w=TIP.el.offsetWidth,h=TIP.el.offsetHeight;
  let x=r.left+r.width/2-w/2;x=Math.max(8,Math.min(x,innerWidth-w-8));
  let y=r.bottom+8;if(y+h>innerHeight-8)y=r.top-h-8; // below, or above when there's no room
  TIP.el.style.left=x+'px';TIP.el.style.top=y+'px';
}
function hideTip(){clearTimeout(TIP.t);TIP.on=null;TIP.el?.classList.remove('on');}
document.addEventListener('mouseover',e=>{const a=e.target.closest?.('[data-tip]');if(a===TIP.on)return;hideTip();if(a)TIP.t=setTimeout(()=>{if(document.contains(a))showTip(a);},250);});
document.addEventListener('focusin',e=>{const a=e.target.closest?.('[data-tip]');if(a)showTip(a);});
document.addEventListener('focusout',hideTip);
document.addEventListener('pointerdown',hideTip,true);
document.addEventListener('scroll',hideTip,true);
function toast(msg,{action,fn,ms=4200}={}){
  const el=document.createElement('div');el.className='toast';
  const s=document.createElement('span');s.textContent=msg;el.appendChild(s);
  if(action){const b=document.createElement('button');b.textContent=action;b.onclick=()=>{el.remove();fn?.();};el.appendChild(b);}
  $('#toasts').appendChild(el);
  while($('#toasts').children.length>3)$('#toasts').firstChild.remove();
  setTimeout(()=>el.remove(),ms);
}
function banner(msg){
  const el=$('#banner');if(!el)return;
  if(!msg){el.innerHTML='';return;}
  el.innerHTML=`${ic('info')}<span></span><button aria-label="Dismiss">${ic('x')}</button>`;
  $('span',el).textContent=msg;$('button',el).onclick=()=>{el.innerHTML='';};
}

// ===== Cell rendering =====
const pill=c=>`<span class="pill c-${esc(c.color||'gray')}">${esc(c.name)}</span>`;
// ===== People (User field) =====
// a User field stores only ids; names and photos are looked up for whoever is viewing, each time they're drawn
const PEOPLE=new Map(),PEOPLE_ASKED=new Set();let PEOPLE_T=0;
function keepPerson(p){if(p?.id&&p.id!==CLAUDE_ID)PEOPLE.set(p.id,{id:p.id,name:p.name||'',color:p.color||'#8e8e93',isMe:!!p.isMe});}
// Claude is a member of every base: it can be put in User fields and @mentioned, and what it writes is stored "by" this id
const CLAUDE_ID='claude';
// the Claude mark (Simple Icons), drawn in white on Claude's orange
const CLAUDE_MARK='<svg viewBox="0 0 24 24" fill="#fff"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>';
PEOPLE.set(CLAUDE_ID,{id:CLAUDE_ID,name:'Claude',color:'#D97757',agent:true});
// Claude, when it matches what's typed in a people picker
const claudeHit=q=>'claude'.startsWith(String(q||'').trim().toLowerCase().replace(/^@/,''))?[PEOPLE.get(CLAUDE_ID)]:[];
const aiTag=id=>person(id)?.agent?' <span class="ai-tag">AI</span>':'';
function person(id){
  const p=PEOPLE.get(id);if(p)return p;
  if(USER&&!PEOPLE_ASKED.has(id)){PEOPLE_ASKED.add(id);if(!PEOPLE_T)PEOPLE_T=setTimeout(resolvePeople,0);}
  return null;
}
async function resolvePeople(){
  PEOPLE_T=0;const ids=[...PEOPLE_ASKED].filter(id=>!PEOPLE.has(id));if(!ids.length||!USER)return;
  let ps={};try{ps=await USER.profiles(ids)||{};}catch{}
  for(const id of ids)keepPerson(ps[id]||{id});
  scheduleRender();VIEWS.grid?.repaint?.();
}
const personName=id=>person(id)?.name||'Someone';
// initials on the person's colour (no photos)
function avatar(id,size=20){const p=person(id);
  const col=/^(#[0-9a-f]{3,8}|(rgb|hsl|oklch)a?\([\d\s.,%/a-z-]+\))$/i.test(p?.color||'')?p.color:'#8e8e93';
  if(p?.agent)return `<span class="uav uav-ai" style="width:${size}px;height:${size}px;background:${col}" aria-hidden="true">${CLAUDE_MARK}</span>`;
  const ini=p?.name?p.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase():'';
  return `<span class="uav" style="width:${size}px;height:${size}px;font-size:${Math.round(size*.42)}px;background:${col}">${esc(ini)}</span>`;}
const uchip=id=>`<span class="uchip" title="${esc(personName(id))}">${avatar(id)}<span class="uchip-n">${esc(personName(id))}</span></span>`;
const lchip=id=>`<span class="lchip" data-rid="${esc(id)}">${esc(primaryText(S.records.get(id)))}</span>`;
function ratingHTML(v,max=5,interactive=true){let h='<span class="stars">';for(let i=1;i<=max;i++)h+=`<span ${interactive?`data-star="${i}"`:''} class="${i<=(v||0)?'on':''}">${i<=(v||0)?STAR_F:ic('star')}</span>`;return h+'</span>';}
function attExt(a){return (String(a?.name||'').split('.').pop()||'file').slice(0,4);}
function fmtSize(n){if(!(n>=0))return '';if(n<1024)return n+' B';if(n<1048576)return (n/1024).toFixed(1).replace(/\.0$/,'')+' KB';return (n/1048576).toFixed(1).replace(/\.0$/,'')+' MB';}
/* ---------- Attachment viewer: full-screen, one file at a time, strip of thumbnails, download and delete ---------- */
function openAttViewer(list,start,{remove}={}){
  list=[...list];if(!list.length)return;let i=clamp(start||0,0,list.length-1);
  closePop();document.querySelector('.av')?.remove();
  const el=document.createElement('div');el.className='av';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.tabIndex=-1;
  const prevFocus=document.activeElement;
  const paint=()=>{
    const a=list[i];const u=safeImg(a.url),href=u||safeUrl(a.url);const t=a.type||'';
    const body=/^image\//.test(t)&&u?`<img src="${esc(u)}" alt="${esc(a.name||'')}">`
      :/^video\//.test(t)&&href?`<video src="${esc(href)}" controls></video>`
      :`<div class="av-file"><div class="af">${esc(attExt(a))}</div><div>No preview for this file type</div></div>`;
    const kind=(t.split('/')[1]||attExt(a)).split(/[+;.-]/)[0].toUpperCase();
    el.innerHTML=`<div class="av-top"><button class="av-ic" data-av="close" aria-label="Close">${ic('x')}</button><div class="av-name">${esc(a.name||'File')}</div><span class="av-n">${list.length>1?`${i+1} of ${list.length}`:''}</span></div>
      <div class="av-stage">${list.length>1?`<button class="av-ic av-prev" data-av="prev" aria-label="Previous file">${ic('chevron-left')}</button>`:''}<div class="av-media">${body}</div>${list.length>1?`<button class="av-ic av-next" data-av="next" aria-label="Next file">${ic('chevron-right')}</button>`:''}</div>
      <div class="av-bot"><div class="av-meta">${esc([kind,fmtSize(a.size)].filter(Boolean).join(' · '))}</div>
        <div class="av-strip">${list.map((x,j)=>{const xu=safeImg(x.url);return `<button class="av-th${j===i?' on':''}" data-av-go="${j}" aria-label="${esc(x.name||'File')}">${/^image\//.test(x.type||'')&&xu?`<img src="${esc(xu)}" alt="">`:`<span class="af">${esc(attExt(x))}</span>`}</button>`;}).join('')}</div>
        <div class="av-act">${remove&&S.canWrite?`<button class="av-ic" data-av="del" aria-label="Remove file" title="Remove file">${ic('trash-2')}</button>`:''}${href?`<button class="btn pri" data-av="dl">${ic('download')} Download</button>`:''}</div></div>`;
  };
  const close=()=>{el.remove();removeEventListener('keydown',key,true);prevFocus?.focus?.();};
  const go=d=>{i=(i+d+list.length)%list.length;paint();};
  const key=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();}else if(e.key==='ArrowLeft'&&list.length>1){e.preventDefault();e.stopPropagation();go(-1);}else if(e.key==='ArrowRight'&&list.length>1){e.preventDefault();e.stopPropagation();go(1);}};
  el.addEventListener('click',async e=>{
    const g=e.target.closest('[data-av-go]');if(g){i=+g.dataset.avGo;paint();return;}
    const b=e.target.closest('[data-av]');const act=b?.dataset.av;
    if(!b){if(e.target===el||e.target.matches('.av-stage,.av-media,.av-top,.av-bot,.av-act,.av-strip'))close();return;}
    if(act==='close')close();else if(act==='prev')go(-1);else if(act==='next')go(1);
    else if(act==='del'){remove(i);list.splice(i,1);if(!list.length){close();return;}i=Math.min(i,list.length-1);paint();toast('File removed',{action:'Undo',fn:()=>undo()});}
    else if(act==='dl')downloadAtt(list[i]);
  });
  addEventListener('keydown',key,true);
  paint();document.body.appendChild(el);el.focus();
}
// save through the page's downloads permission when there is one; otherwise open the file so the browser can save it
async function downloadAtt(a){
  const href=safeImg(a.url)||safeUrl(a.url);if(!href)return;
  if(DL){try{const blob=await (await fetch(href)).blob();await DL.save({filename:a.name||'file',data:blob});return;}catch(e){if(e&&e.code==='cancelled')return;}}
  const l=document.createElement('a');l.href=href;l.target='_blank';l.rel='noopener noreferrer';l.click();
}
function attHTML(list){return `<span class="att">${(list||[]).slice(0,6).map(a=>{const u=safeImg(a.url);return /^image\//.test(a.type||'')&&u?`<img src="${esc(u)}" alt="${esc(a.name||'')}" loading="lazy">`:`<span class="af" title="${esc(a.name||'')}">${esc((String(a.name||'').split('.').pop()||'file').slice(0,4))}</span>`;}).join('')}</span>`;}
function computedHTML(v,o){
  if(isErr(v))return '<span class="err">#ERROR!</span>';
  if(v==null||v==='')return '';
  if(typeof v==='boolean')return v?`<span class="boolc">${ic('circle-check')}</span>`:'';
  if(typeof v==='number')return `<span class="num">${esc(fmtComputed(v,o))}</span>`;
  return `<span class="tx">${esc(fmtComputed(v,o))}</span>`;
}
// one value that can't be drawn shows as an error in its own cell instead of stopping the whole view
function cellHTML(rec,f,mode){try{return cellDraw(rec,f,mode);}catch(e){console.warn('cell',rec?.id,f?.id,e);return '<span class="err">#ERROR!</span>';}}
function cellDraw(rec,f,mode){
  const v=val(rec,f);const o=f.options||{};
  switch(f.type){
    case 'text':return isEmptyV(v)?'':`<span class="tx">${esc(v)}</span>`;
    case 'phone':return isEmptyV(v)?'':`<span class="tx">${esc(fmtPhone(v))}</span>`;
    case 'longText':if(isEmptyV(v))return '';if(!isRich(f))return `<span class="tx">${esc(v)}</span>`;return mode==='expanded'?`<div class="rt">${mdToHtml(v)}</div>`:`<span class="tx rt-c">${mdCompact(v)}</span>`;
    case 'email':return isEmptyV(v)?'':(mode==='expanded'?`<a class="lnk" href="mailto:${esc(v)}">${esc(v)}</a>`:`<span class="tx lnk">${esc(v)}</span>`);
    case 'url':{if(isEmptyV(v))return '';const u=safeUrl(v);return mode==='expanded'&&u?`<a class="lnk" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>`:`<span class="tx lnk">${esc(v)}</span>`;}
    case 'number':case 'currency':case 'percent':return isEmptyV(v)?'':`<span class="num">${esc(dispVal(v,f))}</span>`;
    case 'checkbox':return `<span class="chk${v?' on':''}" role="checkbox" aria-checked="${!!v}">${v?ic('check','fill'):''}</span>`;
    case 'singleSelect':{const c=choiceOf(f,Array.isArray(v)?v[0]:v);return c?pill(c):'';}
    // list fields tolerate a lone value (from an older field type, or an agent's write) so one bad cell can't blank a view
    case 'multipleSelect':return asList(v).map(id=>choiceOf(f,id)).filter(Boolean).map(pill).join('');
    case 'date':case 'createdTime':case 'lastModifiedTime':return isEmptyV(v)?'':`<span class="tx">${esc(fmtDate(v,o))}</span>`;
    case 'rating':return mode==='group'&&!v?'':ratingHTML(v,o.max||5,mode==='grid'||mode==='expanded');
    case 'link':return asList(v).map(lchip).join('');
    case 'user':return asList(v).map(uchip).join('');
    case 'attachment':return isEmptyV(v)?'':attHTML(v);
    case 'lookup':{const t=terminal(f);if(!v?.length)return '';if(t.type==='singleSelect'||t.type==='multipleSelect')return v.map(id=>choiceOf(t,id)).filter(Boolean).map(pill).join('');if(t.type==='link')return v.map(lchip).join('');if(t.type==='attachment')return attHTML(v);return v.map(x=>{const s=dispScalar(x,t);return s===''?'':`<span class="lkp">${esc(s)}</span>`;}).join('');}
    case 'count':case 'autoNumber':return v==null?'':`<span class="num">${esc(String(v))}</span>`;
    case 'rollup':case 'formula':return computedHTML(v,o);
  }
  return esc(dispVal(v,f));
}
function groupLabel(rep,f,key){
  if(key==='')return f.type==='checkbox'?'<span class="chk" style="box-shadow:inset 0 0 0 1.5px var(--line2)"></span> <span class="muted">Unchecked</span>':'<span class="muted">Empty</span>';
  const h=cellHTML(rep,f,'group');return h||esc(key);
}
// the text an inline editor starts with
function editString(rec,f){
  const v=val(rec,f);if(isEmptyV(v))return '';
  switch(f.type){
    case 'percent':return String(+(v*100).toFixed(10));
    case 'number':case 'currency':case 'rating':return String(v);
    case 'date':{const d=parseDate(v);return d?(f.options?.includeTime?ymdhm(d):ymd(d)):'';}
    default:return typeof v==='string'?v:dispVal(v,f);
  }
}
// "Smith, John, Acme" → the names in it. A name may hold commas itself, so the longest run that is a known name wins
function splitNames(text,known){
  const p=text.split(',').map(x=>x.trim()).filter(Boolean),out=[];
  for(let i=0;i<p.length;){let j=p.length;while(j>i+1&&!known(p.slice(i,j).join(', ').toLowerCase()))j--;out.push(p.slice(i,j).join(', '));i=j;}
  return out;
}
const nameSet=l=>{const s=new Set(l.map(x=>String(x||'').toLowerCase().replace(/\s*,\s*/g,', ')));return n=>s.has(n);};
const sameName=(a,b)=>String(a||'').toLowerCase().replace(/\s*,\s*/g,', ')===String(b||'').toLowerCase().replace(/\s*,\s*/g,', ');
// text (typed or pasted) → stored value; undefined means "leave unchanged"
function parseInput(text,f,{create=false}={}){
  const s=String(text??'');const tr=s.trim();
  if(isComputed(f))return undefined;
  switch(f.type){
    case 'text':case 'email':return tr===''?null:s.replace(/\n+/g,' ');
    case 'phone':return tr===''?null:fmtPhone(s.replace(/\n+/g,' '));
    case 'url':return tr===''?null:tr;
    case 'longText':return tr===''?null:s;
    case 'number':case 'currency':case 'percent':case 'rating':{
      if(tr==='')return null;
      let n=parseFloat(tr.replace(/[^0-9.\-eE]/g,''));if(isNaN(n))return undefined;
      if(f.type==='percent')n/=100;
      if(f.type==='rating')n=clamp(Math.round(n),0,f.options?.max||5)||null;
      return n;
    }
    case 'checkbox':return /^(true|yes|y|1|checked|x|✓|✔|on)$/i.test(tr);
    case 'user':{if(tr==='')return [];const ids=[];for(const n of splitNames(tr,nameSet([...PEOPLE.values()].map(p=>p.name)))){const p=[...PEOPLE.values()].find(x=>x.name&&sameName(x.name,n));if(p)ids.push(p.id);}return ids.length?(f.options?.single?[ids[0]]:[...new Set(ids)]):undefined;}
    case 'singleSelect':{if(tr==='')return null;const c=(f.options?.choices||[]).find(x=>x.name.toLowerCase()===tr.toLowerCase());if(c)return c.id;return create?ensureChoices(f.id,[tr])[0]:undefined;}
    case 'multipleSelect':{if(tr==='')return [];const names=splitNames(tr,nameSet((f.options?.choices||[]).map(c=>c.name)));const ids=[];const missing=[];for(const n of names){const c=(f.options?.choices||[]).find(x=>sameName(x.name,n));if(c)ids.push(c.id);else missing.push(n);}if(missing.length&&create)ids.push(...ensureChoices(f.id,missing));return [...new Set(ids)];}
    case 'date':{if(tr==='')return null;const d=parseLooseDate(tr,f.options?.dateFormat==='european');if(!d)return undefined;return f.options?.includeTime?ymdhm(d):ymd(d);}
    case 'link':{
      if(tr==='')return [];
      const tt=S.tables.get(f.options?.tableId);if(!tt)return undefined;const pf=primaryField(tt);
      const ids=[];
      for(const n of splitNames(tr,nameSet(recsOf(tt.id).map(primaryText)))){
        const hit=recsOf(tt.id).find(r=>sameName(primaryText(r),n));
        if(hit)ids.push(hit.id);
        else if(create&&pf&&!isComputed(pf)){const nr=createRecord(tt.id,{[pf.id]:parseInput(n,pf)},{label:'add linked record',pin:false});if(nr)ids.push(nr.id);}
      }
      return ids;
    }
    case 'attachment':return undefined;
  }
  return tr===''?null:s;
}

// ===== List reorder drag: same feel as kanban cards (ghost under the pointer, a gap opens where it will land) =====
// horiz: the list runs left to right (table tabs) instead of top to bottom
function listDrag(e,row,box,sel,onDone,horiz=false){
  e.preventDefault();
  const r=row.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;
  const g=row.cloneNode(true);g.classList.add('drag-ghost');g.style.width=r.width+'px';g.style.height=r.height+'px';g.style.left=r.left+'px';g.style.top=r.top+'px';
  const gap=document.createElement('div');gap.className='list-gap';if(horiz)gap.style.width=r.width+'px';else gap.style.height=r.height+'px';
  const P=horiz?'left':'top',S2=horiz?'width':'height',C=horiz?'clientX':'clientY',T=horiz?'translateX':'translateY';
  const items=()=>[...box.querySelectorAll(sel)].filter(x=>x!==row);
  const slide=fn=>{const it=items();const b=new Map(it.map(x=>[x,x.getBoundingClientRect()[P]]));fn();for(const x of it){const d=b.get(x)-x.getBoundingClientRect()[P];if(d)x.animate([{transform:`${T}(${d}px)`},{transform:'none'}],{duration:140,easing:'cubic-bezier(.2,.7,.3,1)'});}};
  let on=false,last=null,raf=0;const x0=e.clientX,y0=e.clientY;
  // the list's scrolling container scrolls on its own while the pointer is near (or past) its top or bottom edge
  let sc=box;while(sc&&sc!==document.body){const st=getComputedStyle(sc),o=horiz?st.overflowX:st.overflowY;if((o==='auto'||o==='scroll')&&(horiz?sc.scrollWidth>sc.clientWidth:sc.scrollHeight>sc.clientHeight))break;sc=sc.parentElement;}
  if(sc===document.body)sc=null;
  const place=ev=>{
    const it=items();const before=it.find(x=>{const b=x.getBoundingClientRect();return ev[C]<b[P]+b[S2]/2;});
    const ref=before||it[it.length-1]?.nextSibling||null;
    if(gap.nextSibling!==ref&&gap!==ref)slide(()=>box.insertBefore(gap,ref));
  };
  const tick=()=>{raf=0;if(!on||!sc||!last)return;
    const b=sc.getBoundingClientRect(),E=56,y=last[C],lo=b[P],hi=horiz?b.right:b.bottom,K=horiz?'scrollLeft':'scrollTop';
    const d=y<lo+E?-Math.min(1,(lo+E-y)/E):y>hi-E?Math.min(1,(y-(hi-E))/E):0;
    if(!d)return;const top=sc[K];sc[K]+=d*16;if(sc[K]!==top)place(last);raf=requestAnimationFrame(tick);};
  const begin=()=>{on=true;document.body.appendChild(g);box.insertBefore(gap,row);row.classList.add('ldragging');document.body.classList.add('is-dragging');};
  const move=ev=>{
    if(!on){if(Math.hypot(ev.clientX-x0,ev.clientY-y0)<4)return;begin();}
    last=ev;
    // the ghost stays inside the scrolling list rather than floating over headers around it, and on its line for a row of tabs
    if(horiz){let gx=ev.clientX-dx;if(sc){const b=sc.getBoundingClientRect();gx=Math.max(b.left,Math.min(b.right-r.width,gx));}g.style.left=gx+'px';}
    else{let gy=ev.clientY-dy;if(sc){const b=sc.getBoundingClientRect();gy=Math.max(b.top,Math.min(b.bottom-r.height,gy));}g.style.top=gy+'px';}
    place(ev);if(!raf)raf=requestAnimationFrame(tick);
  };
  const stop=drop=>{
    if(raf)cancelAnimationFrame(raf);raf=0;
    removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',cancel);removeEventListener('keydown',esc,true);
    if(!on){onDone(null);return;}
    g.remove();row.classList.remove('ldragging');document.body.classList.remove('is-dragging');
    if(drop)box.insertBefore(row,gap);gap.remove();box._dragEnd=Date.now();
    onDone(drop?[...box.querySelectorAll(sel)].indexOf(row):null);
  };
  const up=()=>stop(true),cancel=()=>stop(false),esc=ev=>{if(ev.key==='Escape'){ev.stopPropagation();stop(false);}};
  addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',cancel);addEventListener('keydown',esc,true);
}

// ===== Pointer drag (mouse drag, or long-press then drag on touch) =====
let DRAG=null;
// onMove(over,x,y) runs while dragging (over is null when it ends), onDrop gets the last pointer position too
function pointerDrag(root,{item,target,onDrop,onMove,scroller}){
  root.addEventListener('pointerdown',e=>{
    if(e.button!==0||!S.canWrite||DRAG?.on)return;if(DRAG)clearTimeout(DRAG.timer);DRAG=null;
    const it=e.target.closest(item);if(!it||!root.contains(it)||e.target.closest('button,a,input,select,textarea'))return;
    DRAG={root,it,target,onDrop,onMove,scroller,lx:e.clientX,ly:e.clientY,x:e.clientX,y:e.clientY,id:e.pointerId,touch:e.pointerType!=='mouse',on:false,over:null,timer:null};
    if(DRAG.touch)DRAG.timer=setTimeout(()=>{if(DRAG&&!DRAG.on)dragBegin();},380);
  });
  root.addEventListener('click',e=>{if(Date.now()-(root._dragEnd||0)<350){e.stopPropagation();e.preventDefault();}},true);
  root.addEventListener('contextmenu',e=>{if(DRAG)e.preventDefault();});
}
function dragBegin(){
  const d=DRAG;d.on=true;const r=d.it.getBoundingClientRect();
  const g=d.it.cloneNode(true);g.classList.add('drag-ghost');g.style.width=r.width+'px';g.style.height=r.height+'px';g.style.left=r.left+'px';g.style.top=r.top+'px';
  d.dx=d.x-r.left;d.dy=d.y-r.top;document.body.appendChild(g);d.ghost=g;d.it.classList.add('dragging');document.body.classList.add('is-dragging');
  if(d.touch)navigator.vibrate?.(8);
}
function dragEnd(e,drop){
  const d=DRAG;if(!d||(e&&e.pointerId!==d.id&&d.on))return;clearTimeout(d.timer);DRAG=null;if(!d.on)return;
  d.onMove?.(null);
  d.ghost.remove();d.it.classList.remove('dragging');d.over?.classList.remove('over');document.body.classList.remove('is-dragging');
  d.root._dragEnd=Date.now();
  if(drop&&d.over)d.onDrop(d.it,d.over,d.lx,d.ly);
}
addEventListener('pointermove',e=>{
  const d=DRAG;if(!d||e.pointerId!==d.id)return;
  const dist=Math.hypot(e.clientX-d.x,e.clientY-d.y);
  if(!d.on){if(d.touch){if(dist>8){clearTimeout(d.timer);DRAG=null;}return;}if(dist<5)return;dragBegin();}
  e.preventDefault();
  d.ghost.style.left=(e.clientX-d.dx)+'px';d.ghost.style.top=(e.clientY-d.dy)+'px';
  const el=document.elementFromPoint(e.clientX,e.clientY);const tg=el?.closest(d.target);const ok=tg&&d.root.contains(tg)?tg:null;
  if(ok!==d.over){d.over?.classList.remove('over');d.over=ok;ok?.classList.add('over');}
  d.lx=e.clientX;d.ly=e.clientY;d.onMove?.(d.over,e.clientX,e.clientY);
  const sc=d.scroller;if(sc){const b=sc.getBoundingClientRect();if(e.clientX>b.right-48)sc.scrollLeft+=14;else if(e.clientX<b.left+48)sc.scrollLeft-=14;}
},{passive:false});
addEventListener('pointerup',e=>dragEnd(e,true));
addEventListener('pointercancel',e=>dragEnd(e,false));
addEventListener('keydown',e=>{if(e.key==='Escape'&&DRAG?.on){e.stopPropagation();dragEnd(null,false);}},true);
document.addEventListener('touchmove',e=>{if(DRAG?.on)e.preventDefault();},{passive:false});

// ----- the record under the pointer -----
// keys act on the record you point at, or on the keyboard's own pick: whichever you used last
let LAST_INPUT='key',LAST_XY='';
// double-click renames things, but only with a mouse: two quick taps on a phone are just taps
let TOUCH=false;
addEventListener('pointerdown',e=>{TOUCH=e.pointerType==='touch';},true);
const dblRename=()=>S.canWrite&&!TOUCH;
addEventListener('pointermove',e=>{if(e.pointerType!=='mouse')return;const xy=e.screenX+','+e.screenY;if(xy!==LAST_XY){LAST_XY=xy;LAST_INPUT='pointer';}},{passive:true});
addEventListener('keydown',e=>{if(/^(Arrow|Page|Tab$|Home$|End$)/.test(e.key)||(/^[jk]$/i.test(e.key)&&!e.metaKey&&!e.ctrlKey))LAST_INPUT='key';},true);
// the row, card or event under the pointer in the main view, while the pointer is the last thing used
function hoverRow(){
  if(LAST_INPUT!=='pointer')return null;const view=$('#view');
  const el=[...document.querySelectorAll(':hover')].reverse().find(x=>x.dataset?.r);
  return el&&view?.contains(el)?el:null;
}
// open what's under the pointer the way clicking it would
function openRow(el){
  const rid=el.dataset.r;if(!S.records.has(rid))return false;
  if(el.matches('.mt-row'))openRecord(rid,{list:MW.list});
  else if(el.matches('.g-row,.card,.cal-ev,.tl-row'))openRecord(rid,{list:visibleOrder()});
  else openRecord(rid);
  return true;
}
const asList=v=>Array.isArray(v)?v:v==null||v===''?[]:[v];
