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
  const html=items.map((it,i)=>it.sep?'<div class="menu-sep"></div>':it.head?`<div class="menu-h">${esc(it.head)}</div>`:`<button class="menu-i${it.danger?' danger':''}" data-i="${i}" ${it.disabled?'disabled':''}>${it.icon?(it.color?`<span class="vt-ic" style="color:${it.color}">${ic(it.icon)}</span>`:ic(it.icon)):''}<span>${esc(it.label)}</span>${it.checked?ic('check','mk'):''}</button>`).join('');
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
function confirmDialog({title,body='',ok='OK',danger=false}){
  return new Promise(res=>{
    let done=false;
    const m=openModal(`<div class="dlg"><h3>${esc(title)}</h3>${body?`<p>${esc(body)}</p>`:''}<div class="dlg-f"><button class="btn ghost" data-a="no">Cancel</button><button class="btn ${danger?'danger':'pri'}" data-a="yes">${esc(ok)}</button></div></div>`,{cls:'m-sm',onClose:()=>{if(!done)res(false);}});
    m.el.addEventListener('click',e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;done=true;closeModal(m);res(a==='yes');});
    setTimeout(()=>$('[data-a=yes]',m.el)?.focus(),0);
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
const lchip=id=>`<span class="lchip" data-rid="${esc(id)}">${esc(primaryText(S.records.get(id)))}</span>`;
function ratingHTML(v,max=5,interactive=true){let h='<span class="stars">';for(let i=1;i<=max;i++)h+=`<span ${interactive?`data-star="${i}"`:''} class="${i<=(v||0)?'on':''}">${ic('star',i<=(v||0)?'fill':'')}</span>`;return h+'</span>';}
function attHTML(list){return `<span class="att">${(list||[]).slice(0,6).map(a=>{const u=safeImg(a.url);return /^image\//.test(a.type||'')&&u?`<img src="${esc(u)}" alt="${esc(a.name||'')}" loading="lazy">`:`<span class="af" title="${esc(a.name||'')}">${esc((String(a.name||'').split('.').pop()||'file').slice(0,4))}</span>`;}).join('')}</span>`;}
function computedHTML(v,o){
  if(isErr(v))return '<span class="err">#ERROR!</span>';
  if(v==null||v==='')return '';
  if(typeof v==='boolean')return v?`<span class="boolc">${ic('check-circle')}</span>`:'';
  if(typeof v==='number')return `<span class="num">${esc(fmtComputed(v,o))}</span>`;
  return `<span class="tx">${esc(fmtComputed(v,o))}</span>`;
}
function cellHTML(rec,f,mode){
  const v=val(rec,f);const o=f.options||{};
  switch(f.type){
    case 'text':return isEmptyV(v)?'':`<span class="tx">${esc(v)}</span>`;
    case 'phone':return isEmptyV(v)?'':`<span class="tx">${esc(fmtPhone(v))}</span>`;
    case 'longText':return isEmptyV(v)?'':`<span class="tx">${esc(v)}</span>`;
    case 'email':return isEmptyV(v)?'':(mode==='expanded'?`<a class="lnk" href="mailto:${esc(v)}">${esc(v)}</a>`:`<span class="tx lnk">${esc(v)}</span>`);
    case 'url':{if(isEmptyV(v))return '';const u=safeUrl(v);return mode==='expanded'&&u?`<a class="lnk" href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(v)}</a>`:`<span class="tx lnk">${esc(v)}</span>`;}
    case 'number':case 'currency':case 'percent':return isEmptyV(v)?'':`<span class="num">${esc(dispVal(v,f))}</span>`;
    case 'checkbox':return `<span class="chk${v?' on':''}" role="checkbox" aria-checked="${!!v}">${v?ic('check-fat','fill'):''}</span>`;
    case 'singleSelect':{const c=choiceOf(f,v);return c?pill(c):'';}
    case 'multipleSelect':return (v||[]).map(id=>choiceOf(f,id)).filter(Boolean).map(pill).join('');
    case 'date':case 'createdTime':case 'lastModifiedTime':return isEmptyV(v)?'':`<span class="tx">${esc(fmtDate(v,o))}</span>`;
    case 'rating':return mode==='group'&&!v?'':ratingHTML(v,o.max||5,mode==='grid'||mode==='expanded');
    case 'link':return (v||[]).map(lchip).join('');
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
    case 'singleSelect':{if(tr==='')return null;const c=(f.options?.choices||[]).find(x=>x.name.toLowerCase()===tr.toLowerCase());if(c)return c.id;return create?ensureChoices(f.id,[tr])[0]:undefined;}
    case 'multipleSelect':{if(tr==='')return [];const names=tr.split(/\s*,\s*/).filter(Boolean);const ids=[];const missing=[];for(const n of names){const c=(f.options?.choices||[]).find(x=>x.name.toLowerCase()===n.toLowerCase());if(c)ids.push(c.id);else missing.push(n);}if(missing.length&&create)ids.push(...ensureChoices(f.id,missing));return [...new Set(ids)];}
    case 'date':{if(tr==='')return null;const d=parseLooseDate(tr);if(!d)return undefined;return f.options?.includeTime?ymdhm(d):ymd(d);}
    case 'link':{
      if(tr==='')return [];
      const tt=S.tables.get(f.options?.tableId);if(!tt)return undefined;const pf=primaryField(tt);
      const ids=[];
      for(const n of tr.split(/\s*,\s*/).filter(Boolean)){
        const hit=recsOf(tt.id).find(r=>primaryText(r).toLowerCase()===n.toLowerCase());
        if(hit)ids.push(hit.id);
        else if(create&&pf&&!isComputed(pf)){const nr=createRecord(tt.id,{[pf.id]:parseInput(n,pf)},{label:'add linked record',pin:false});if(nr)ids.push(nr.id);}
      }
      return ids;
    }
    case 'attachment':return undefined;
  }
  return tr===''?null:s;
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
