// ===== Linked-record cards and attachment tiles (record panel, link picker, form) =====
function linkCard(id,removable){
  const r=S.records.get(id);if(!r)return '';const t=S.tables.get(r.t);const pf=primaryField(t);
  const fs=fieldsOf(t).filter(f=>f!==pf&&!['attachment','longText','link'].includes(f.type)).map(f=>[f,disp(r,f)]).filter(([,s])=>s).slice(0,3);
  return `<div class="lcard" data-rid="${esc(id)}" role="button" tabindex="0"><div class="lcard-b"><div class="lcard-t">${esc(primaryText(r))}</div>${fs.length?`<div class="lcard-fs">${fs.map(([f,s])=>`<span><b>${esc(f.name)}</b>${esc(s.length>40?s.slice(0,40)+'…':s)}</span>`).join('')}</div>`:''}</div>${removable?`<button type="button" class="ibtn lcard-x" data-act="unlink" data-rid="${esc(id)}" aria-label="Remove link">${ic('x')}</button>`:''}</div>`;
}
// a file tile; clicking it opens the viewer over the page (its siblings in the same .atts become the viewer's strip)
function attCard(a,i,removable=true){
  const u=safeImg(a.url);const img=/^image\//.test(a.type||'')&&u;
  return `<div class="att-card" title="${esc(a.name||'')}" data-att-i="${i}" data-att='${esc(JSON.stringify({url:a.url,name:a.name,type:a.type,size:a.size}))}'><button type="button" class="att-open" aria-label="Open ${esc(a.name||'file')}">${img?`<img src="${esc(u)}" alt="" loading="lazy">`:`<div class="af">${esc(attExt(a))}</div>`}<span>${esc(a.name||'File')}</span></button>${removable?`<button type="button" data-att-rm="${i}" aria-label="Remove ${esc(a.name||'file')}">${ic('x')}</button>`:''}</div>`;
}
document.addEventListener('click',e=>{
  const b=e.target.closest('.att-open');if(!b)return;const card=b.closest('.att-card');const box=card.closest('.atts')||card.parentNode;
  const cards=$$('.att-card',box);const list=cards.map(c=>{try{return JSON.parse(c.dataset.att);}catch{return {};}});
  const rmOf=i=>cards[i]?.querySelector('[data-att-rm]');
  openAttViewer(list,cards.indexOf(card),{remove:rmOf(0)?i=>rmOf(i)?.click():null});
});
function pickFiles(multiple=true){
  return new Promise(res=>{
    const inp=document.createElement('input');inp.type='file';inp.multiple=multiple;inp.style.display='none';document.body.appendChild(inp);
    const done=list=>{inp.remove();res(list);};
    inp.addEventListener('change',()=>done([...inp.files]));inp.addEventListener('cancel',()=>done([]));
    inp.click();
  });
}
async function uploadFiles(files){
  files=[...files||[]];if(!files.length)return [];
  if(S.mode==='local')return files.map(f=>({id:uid('att'),url:URL.createObjectURL(f),name:f.name,type:f.type||'application/octet-stream',size:f.size}));
  if(!ASSETS){toast('File uploads aren’t available in this base.');return [];}
  toast(files.length>1?`Uploading ${files.length} files…`:`Uploading ${files[0].name}…`,{ms:2500});
  const out=[];
  for(const f of files){
    try{const a=await ASSETS.upload(f);out.push({id:a.id,url:a.url||('/_blob/'+a.id),name:f.name,type:a.contentType||f.type||'application/octet-stream',size:a.sizeBytes??f.size});}
    catch(e){toast(`Couldn’t upload ${f.name}${e?.message?': '+e.message:''}`);}
  }
  return out;
}

// ===== Option picker (single / multiple select) =====
// cellMode (grid multi-select cell): chosen options live in the cell, so the list shows only the rest and a pick adds and closes
function openChoicePicker(anchor,fid,get,set,init,{cellMode=false}={}){
  const f0=FIELDS.get(fid);if(!f0)return;const multi=f0.type==='multipleSelect';cellMode=cellMode&&multi;
  let q=typeof init==='string'&&init.length===1?init:'';let kb=cellMode&&!q?-1:0; // cellMode opens with nothing highlighted until you type or arrow
  const cur=()=>{const v=get();return multi?(v||[]):(v?[v]:[]);};
  const opts=()=>{const f=FIELDS.get(fid);const s=q.trim().toLowerCase();const have=cellMode?cur():[];return (f?.options?.choices||[]).filter(c=>!have.includes(c.id)&&(!s||c.name.toLowerCase().includes(s)));};
  const canAdd=()=>{const s=q.trim();return S.canWrite&&s&&!(FIELDS.get(fid)?.options?.choices||[]).some(c=>c.name.toLowerCase()===s.toLowerCase());};
  const listHTML=()=>{const sel=cur();const os=opts();if(kb>=0)kb=clamp(kb,0,Math.max(0,os.length+(canAdd()?1:0)-1));
    return os.map((c,i)=>`<button class="se-opt${i===kb?' hl':''}" data-cid="${esc(c.id)}">${pill(c)}${sel.includes(c.id)?ic('check','se-ck'):''}</button>`).join('')+(canAdd()?`<button class="se-opt se-new${os.length===kb?' hl':''}" data-act="se-add">${ic('plus')} Add option “${esc(q.trim())}”</button>`:'')+(!os.length&&!canAdd()?`<div class="se-empty">${cellMode&&!q.trim()&&cur().length?'All options added':'No options'}</div>`:'');};
  const selHTML=()=>cur().map(id=>choiceOf(FIELDS.get(fid),id)).filter(Boolean).map(c=>`<span class="pill c-${esc(c.color)}">${esc(c.name)}<button class="pill-x" data-rm="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">${ic('x')}</button></span>`).join('');
  const el=openPop(anchor,`<div class="se${cellMode?' se-cell':''}">${cellMode?'':`<div class="se-sel">${selHTML()}</div>`}<input class="se-q" placeholder="Find an option" value="${esc(q)}" aria-label="Find an option"><div class="se-list">${listHTML()}</div></div>`,{minWidth:Math.max(240,rectOf(anchor).width)});
  const inp=$('.se-q',el),list=$('.se-list',el),selEl=$('.se-sel',el);
  const paint=()=>{list.innerHTML=listHTML();if(selEl)selEl.innerHTML=selHTML();repositionPop();$('.se-opt.hl',list)?.scrollIntoView({block:'nearest'});};
  POP.refresh=paint;
  const pick=id=>{
    const sel=cur();
    if(cellMode){if(!sel.includes(id))set([...sel,id]);closePop();}
    else if(multi){set(sel.includes(id)?sel.filter(x=>x!==id):[...sel,id]);q='';inp.value='';paint();inp.focus();}
    else{set(sel[0]===id?null:id);closePop();}
  };
  const add=()=>{const ids=ensureChoices(fid,[q.trim()]);if(ids[0])pick(ids[0]);};
  setTimeout(()=>{inp.focus();inp.setSelectionRange(q.length,q.length);},0);
  inp.addEventListener('input',()=>{q=inp.value;kb=0;paint();});
  inp.addEventListener('keydown',e=>{
    const n=opts().length+(canAdd()?1:0);
    if(e.key==='ArrowDown'){e.preventDefault();kb=Math.min(n-1,kb+1);paint();}
    else if(e.key==='ArrowUp'){e.preventDefault();kb=Math.max(0,kb-1);paint();}
    else if(e.key==='Enter'){e.preventDefault();const os=opts();if(kb<os.length&&os[kb])pick(os[kb].id);else if(canAdd())add();}
    else if(e.key==='Backspace'&&!inp.value&&multi){const s=cur();if(s.length)set(s.slice(0,-1));paint();}
    else if(e.key==='Tab'){closePop();}
  });
  el.addEventListener('click',e=>{
    const rm=e.target.closest('[data-rm]');if(rm){const s=cur().filter(x=>x!==rm.dataset.rm);set(multi?s:null);paint();inp.focus();return;}
    const o=e.target.closest('[data-cid]');if(o){pick(o.dataset.cid);return;}
    if(e.target.closest('[data-act=se-add]'))add();
  });
}

// ===== People picker (User field) =====
// lists you and the people this base is shared with (the platform's own typeahead); picks toggle, Esc closes
function openUserPicker(anchor,get,set,single=false){
  let q='',kb=0,hits=[];
  const cur=()=>get()||[];
  const el=openPop(anchor,`<div class="se"><div class="se-sel"></div><input class="se-q" placeholder="Find a person" aria-label="Find a person"><div class="se-list"></div></div>`,{minWidth:Math.max(260,rectOf(anchor).width)});
  const inp=$('.se-q',el),list=$('.se-list',el),selEl=$('.se-sel',el);
  const paint=()=>{
    const sel=cur();kb=clamp(kb,0,Math.max(0,hits.length-1));
    selEl.innerHTML=sel.map(id=>`<span class="uchip">${avatar(id)}<span class="uchip-n">${esc(personName(id))}</span><button class="pill-x" data-rm="${esc(id)}" aria-label="Remove ${esc(personName(id))}">${ic('x')}</button></span>`).join('');
    list.innerHTML=hits.length?hits.map((p,i)=>`<button class="se-opt up-opt${i===kb?' hl':''}" data-uid="${esc(p.id)}">${avatar(p.id,24)}<span class="up-n">${esc(p.name)}${p.isMe?' <span class="muted">(you)</span>':''}${aiTag(p.id)}</span>${sel.includes(p.id)?ic('check','se-ck'):''}</button>`).join('')
      :`<div class="se-empty">${q.trim()?'No one matches':USER?'No people yet':'People show up when this base is opened in Claude.'}</div>`;
    repositionPop();$('.se-opt.hl',list)?.scrollIntoView({block:'nearest'});
  };
  const find=async()=>{
    let r=[];
    if(USER){
      try{r=await USER.search(q.trim())||[];}catch{}
      if(!q.trim()){try{const me=await USER.me();if(me?.id&&!r.some(p=>p.id===me.id))r=[{...me,isMe:true},...r];}catch{}}
      for(const p of r)keepPerson(p);
    }
    // Claude sits right after you
    const people=r.filter(p=>p.id&&p.name&&p.id!==CLAUDE_ID),cl=claudeHit(q),at=people[0]?.isMe?1:0;
    hits=[...people.slice(0,at),...cl,...people.slice(at)];paint();
  };
  POP.refresh=paint;
  const pick=id=>{const s=cur();if(single){set(s.length===1&&s[0]===id?[]:[id]);closePop();return;}set(s.includes(id)?s.filter(x=>x!==id):[...s,id]);paint();inp.focus();};
  paint();find();setTimeout(()=>inp.focus(),0);
  inp.addEventListener('input',()=>{q=inp.value;kb=0;find();});
  inp.addEventListener('keydown',e=>{
    if(e.key==='ArrowDown'){e.preventDefault();kb=Math.min(hits.length-1,kb+1);paint();}
    else if(e.key==='ArrowUp'){e.preventDefault();kb=Math.max(0,kb-1);paint();}
    else if(e.key==='Enter'){e.preventDefault();if(hits[kb])pick(hits[kb].id);}
    else if(e.key==='Backspace'&&!inp.value){const s=cur();if(s.length){set(s.slice(0,-1));paint();}}
    else if(e.key==='Tab')closePop();
  });
  el.addEventListener('click',e=>{
    const rm=e.target.closest('[data-rm]');if(rm){set(cur().filter(x=>x!==rm.dataset.rm));paint();inp.focus();return;}
    const o=e.target.closest('[data-uid]');if(o)pick(o.dataset.uid);
  });
}

// ===== Attachment popover (grid cells) =====
function openAttachPicker(anchor,get,set){
  const build=()=>{const list=get()||[];return `<div class="pop-pad" style="width:300px"><div class="pop-t">Attachments</div>${list.length?`<div class="atts">${list.map((a,i)=>attCard(a,i,S.canWrite)).join('')}</div>`:'<div class="pop-empty">No files yet.</div>'}${S.canWrite?`<div class="att-drop" data-act="upload">${ic('upload')}<span>Drop files here or <b>browse</b></span></div>`:''}</div>`;};
  const el=livePop(anchor,build);
  const addFiles=async files=>{const up=await uploadFiles(files);if(up.length)set([...(get()||[]),...up]);};
  el.addEventListener('click',async e=>{
    const rm=e.target.closest('[data-att-rm]');if(rm){set((get()||[]).filter((_,i)=>i!==+rm.dataset.attRm));return;}
    if(e.target.closest('[data-act=upload]')){const files=await pickFiles();await addFiles(files);}
  });
  el.addEventListener('dragover',e=>{if(e.dataTransfer?.types?.includes('Files')){e.preventDefault();$('.att-drop',el)?.classList.add('over');}});
  el.addEventListener('dragleave',()=>$('.att-drop',el)?.classList.remove('over'));
  el.addEventListener('drop',e=>{e.preventDefault();$('.att-drop',el)?.classList.remove('over');addFiles(e.dataTransfer.files);});
}

// ===== Link picker (modal) =====
function openLinkPicker(fid,get,set){
  const f=FIELDS.get(fid);if(!f)return;const tt=S.tables.get(f.options?.tableId);
  if(!tt){toast('This link field doesn’t point at a table. Edit the field to choose one.');return;}
  const single=!!f.options?.single;let q='',kb=0;
  const m=openModal(`<div class="lp-h"><h3>${single?'Choose':'Add'} a ${esc(tt.name)} record</h3><input class="lp-q" placeholder="Find a record by name or any field" aria-label="Find a record"></div><div class="lp-list" role="listbox"></div><div class="lp-f"><span class="muted lp-n"></span><span class="sp"></span>${S.canWrite?`<button class="btn ghost" data-act="lp-new">${ic('plus')} New record</button>`:''}<button class="btn pri" data-act="lp-done">Done</button></div>`,{cls:'m-link'});
  const inp=$('.lp-q',m.el),list=$('.lp-list',m.el);
  const matches=()=>{
    const s=q.trim().toLowerCase();const all=recsOf(tt.id);
    if(!s)return all;const fs=fieldsOf(tt).filter(x=>!['attachment'].includes(x.type));
    return all.filter(r=>fs.some(x=>disp(r,x).toLowerCase().includes(s)));
  };
  const paint=()=>{
    const sel=new Set(get()||[]);const ms=matches();const shown=ms.slice(0,200);kb=clamp(kb,0,Math.max(0,shown.length-1));
    list.innerHTML=shown.map((r,i)=>`<button class="lp-i${sel.has(r.id)?' on':''}${i===kb?' hl':''}" data-rid="${esc(r.id)}" role="option" aria-selected="${sel.has(r.id)}">${linkCard(r.id,false).replace(/^<div class="lcard"[^>]*>/,'').replace(/<\/div>$/,'')}${sel.has(r.id)?ic('circle-check','lp-ck fill'):''}</button>`).join('')
      +(ms.length>200?`<div class="muted" style="padding:8px 10px">Showing 200 of ${ms.length}. Type to narrow the list.</div>`:'')
      +(!ms.length?`<div class="se-empty">No records match${q.trim()?` “${esc(q.trim())}”`:''}.</div>`:'');
    $('.lp-n',m.el).textContent=sel.size?`${sel.size} linked`:'';
    $('.lp-i.hl',list)?.scrollIntoView({block:'nearest'});
  };
  m.refresh=paint;
  const toggle=rid=>{const cur=get()||[];if(single){set(cur[0]===rid?[]:[rid]);closeModal(m);return;}set(cur.includes(rid)?cur.filter(x=>x!==rid):[...cur,rid]);paint();};
  paint();setTimeout(()=>inp.focus(),0);
  inp.addEventListener('input',()=>{q=inp.value;kb=0;paint();});
  inp.addEventListener('keydown',e=>{
    const n=Math.min(200,matches().length);
    if(e.key==='ArrowDown'){e.preventDefault();kb=Math.min(n-1,kb+1);paint();}
    else if(e.key==='ArrowUp'){e.preventDefault();kb=Math.max(0,kb-1);paint();}
    else if(e.key==='Enter'){e.preventDefault();const r=matches()[kb];if(r)toggle(r.id);}
  });
  m.el.addEventListener('click',e=>{
    if(e.target.closest('[data-act=lp-done]')){closeModal(m);return;}
    if(e.target.closest('[data-act=lp-new]')){
      const pf=primaryField(tt);const cells=pf&&!isComputed(pf)&&q.trim()?{[pf.id]:parseInput(q.trim(),pf)}:{};
      const r=createRecord(tt.id,cells,{label:'add linked record',pin:false});if(!r)return;
      const cur=get()||[];set(single?[r.id]:[...cur,r.id]);closeModal(m);
      if(!q.trim())openRecord(r.id,{focusPrimary:true});
      return;
    }
    const it=e.target.closest('.lp-i');if(it)toggle(it.dataset.rid);
  });
}

// ===== Expanded record =====
const R={m:null,rid:null,list:null,hist:[]};
// an expanded record opens as a centered pop-up or a panel on the right; the last choice is this device's default
let REC_LAYOUT=(()=>{try{return localStorage.getItem('tc-rec-layout')==='side'?'side':'center';}catch{return 'center';}})();
function setRecLayout(k){REC_LAYOUT=k==='side'?'side':'center';try{localStorage.setItem('tc-rec-layout',REC_LAYOUT);}catch{}if(R.m&&MODALS.includes(R.m)){R.m.wrap.classList.toggle('rm-as-side',REC_LAYOUT==='side');renderRecord(false);}}
// expanded records can keep their own field order (view.recordOrder); without one they follow the view's
function recFieldView(v){return v?.recordOrder?{...v,fieldOrder:v.recordOrder}:v;}
function recReorder(box,fid){
  const rec=S.records.get(R.rid);const v=rec&&recordView(rec);if(!v)return;const t=S.tables.get(rec.t);
  const all=orderedFields(recFieldView(v),t).slice(1).map(f=>f.id);
  const shown=$$('.rf[data-fid]:not(.prim)',box).map(x=>x.dataset.fid);const set=new Set(shown);
  let k=0;const ids=all.map(id=>set.has(id)?shown[k++]:id);
  if(ids.join()===all.join())return;
  // closing the dialog without choosing keeps the new order for expanded records only
  const m=openModal(`<div class="dlg"><h3>Reorder ${esc(t.fields.find(f=>f.id===fid)?.name||'this')} field in the ${esc(v.name)} view?</h3><div class="dlg-f"><button class="btn ghost" data-a="both">Reorder view</button><button class="btn pri" data-a="here">${REC_LAYOUT==='side'?'Side panel only':'Pop-up only'}</button></div></div>`,{cls:'m-sm',onClose:()=>{if(!chosen)updateView(v.id,{recordOrder:ids});}});
  let chosen=false;
  m.el.addEventListener('click',e=>{const a=e.target.closest('[data-a]')?.dataset.a;if(!a)return;chosen=true;closeModal(m);
    updateView(v.id,a==='both'?{fieldOrder:ids,recordOrder:null}:{recordOrder:ids});});
  dialogKeys(m);
}
function recordView(rec){const t=S.tables.get(rec.t);return (!U.mw&&U.tableId===t.id&&curView()?.tableId===t.id?curView():null)||viewsOf(t.id).find(x=>x.type==='grid')||viewsOf(t.id)[0]||null;}

// the records of the current view in the order they appear on screen (groups, stacks and sorts included; collapsed groups left out),
// so stepping through records with the arrows follows what you see
function visibleOrder(){
  const v=curView();if(!v)return [];
  if(v.type==='grid')return (G.recIt||[]).map(it=>it.rec.id);
  const sel={kanban:'.card',gallery:'.card',calendar:'.cal-ev',timeline:'.tl-row[data-r]'}[v.type];
  return sel?[...new Set($$(sel,$('#view')).map(x=>x.dataset.r).filter(Boolean))]:[];
}
function openRecord(rid,{list=null,focusPrimary=false}={}){
  if(!list||!list.includes(rid)){const o=visibleOrder();list=o.includes(rid)?o:null;}
  if(!S.records.has(rid))return;
  if(R.m&&MODALS.includes(R.m)){R.hist=[];R.rid=rid;R.list=list;renderRecord(true);return;}
  commitEditor?.();
  R.rid=rid;R.list=list;R.hist=[];
  R.m=openModal(`<div class="rm-h"></div><div class="rm-b"><div class="rm-fields"><div class="rm-fields-in"></div></div></div>`,{cls:'m-record',onClose:()=>{R.m=null;histUnwatch();if(U.viewId)setHash(U.viewId);},refresh:()=>renderRecord(false)});
  R.m.wrap.classList.toggle('rm-as-side',REC_LAYOUT==='side');
  // as a side panel, the wheel over the dimmed area still scrolls whatever is underneath (the grid, board, calendar…)
  R.m.wrap.addEventListener('wheel',e=>{
    if(e.target!==R.m?.wrap||!R.m.wrap.classList.contains('rm-as-side'))return;
    const under=document.elementsFromPoint(e.clientX,e.clientY).find(el=>!R.m.wrap.contains(el)&&el!==R.m.wrap);
    for(let el=under;el&&el!==document.body;el=el.parentElement){const cs=getComputedStyle(el);
      const y=/(auto|scroll)/.test(cs.overflowY)&&el.scrollHeight>el.clientHeight,x=/(auto|scroll)/.test(cs.overflowX)&&el.scrollWidth>el.clientWidth;
      if(y||x){e.preventDefault();el.scrollBy({top:y?e.deltaY:0,left:x?e.deltaX:0,behavior:'instant'});return;}}
  },{passive:false});
  bindRecord(R.m);bindChecklist(R.m);
  renderRecord(true);
  if(focusPrimary){const rec=S.records.get(rid);const pf=primaryField(S.tables.get(rec.t));setTimeout(()=>$(`.rf[data-fid="${CSS.escape(pf.id)}"] [data-in]`,R.m?.el)?.focus(),30);}
}
function rfCtl(rec,f){
  const v=val(rec,f),o=f.options||{};const ro=!S.canWrite||isComputed(f);
  if(f.type==='link'){
    const ids=(v||[]).filter(id=>S.records.has(id));const tn=S.tables.get(o.tableId)?.name||'linked';
    return `<div class="rf-links">${ids.map(id=>linkCard(id,!ro)).join('')}${!ro&&!(o.single&&ids.length)?`<button class="rf-add" data-act="link">${ic('plus')} ${ids.length?'Link another':'Link a'} ${esc(tn)} record</button>`:''}${ro&&!ids.length?'<div class="rf-ro"><span class="muted">None</span></div>':''}</div>`;
  }
  if(f.type==='attachment'){
    const list=v||[];
    return `<div class="atts">${list.map((a,i)=>attCard(a,i,!ro)).join('')}</div>${!ro?`<div class="att-drop" data-act="upload" style="margin-top:${list.length?8:0}px">${ic('upload')}<span>Drop files here or <b>browse</b></span></div>`:''}${ro&&!list.length?'<div class="rf-ro"><span class="muted">No files</span></div>':''}`;
  }
  if(ro){const h=cellHTML(rec,f,'expanded');return `<div class="rf-ro">${h||'<span class="muted">—</span>'}</div>`;}
  const val0=esc(editString(rec,f));
  switch(f.type){
    case 'longText':return isRich(f)?rtEditorHTML(editString(rec,f),{label:f.name,rid:rec.id}):`<textarea class="rf-in" data-in rows="4">${val0}</textarea>`;
    case 'checkbox':return `<div class="rf-ck">${cellHTML(rec,f,'expanded')}</div>`;
    case 'rating':return `<div class="rf-ck">${ratingHTML(v,o.max||5,true)}</div>`;
    case 'user':return `<div class="rf-box" data-act="people" tabindex="0" role="button" aria-haspopup="listbox">${cellHTML(rec,f,'expanded')||'<span class="muted">Add people</span>'}${ic('chevron-down')}</div>`;
    case 'singleSelect':case 'multipleSelect':return `<div class="rf-box" data-act="choose" tabindex="0" role="button" aria-haspopup="listbox">${cellHTML(rec,f,'expanded')||`<span class="muted">${f.type==='multipleSelect'?'Select options':'Select an option'}</span>`}${ic('chevron-down')}</div>`;
    case 'date':return `<input class="rf-in" data-in type="${o.includeTime?'datetime-local':'date'}" value="${val0}" style="max-width:260px">`;
    case 'number':case 'currency':case 'percent':return `<div class="rf-num">${f.type==='currency'?`<span>${esc(o.symbol||'$')}</span>`:''}<input class="rf-in" data-in inputmode="decimal" value="${val0}">${f.type==='percent'?'<span>%</span>':''}</div>`;
    case 'url':{const u=safeUrl(v);return `<div class="rf-num"><input class="rf-in" data-in type="url" value="${val0}">${u?`<a class="ibtn" href="${esc(u)}" target="_blank" rel="noopener noreferrer" aria-label="Open link">${ic('external-link')}</a>`:''}</div>`;}
    case 'email':return `<div class="rf-num"><input class="rf-in" data-in type="email" value="${val0}">${v?`<a class="ibtn" href="mailto:${esc(v)}" aria-label="Send email">${ic('mail')}</a>`:''}</div>`;
    case 'phone':return `<input class="rf-in" data-in type="tel" value="${val0}">`;
  }
  return `<input class="rf-in" data-in type="text" value="${val0}">`;
}
function rfBlock(rec,f){
  return `<div class="rf-l">${S.canWrite&&f!==primaryField(S.tables.get(rec.t))?`<span class="rf-drag" title="Drag to reorder">${ic('grip-vertical')}</span>`:''}${ic(FT[f.type]?.icon||'circle-help')}<span>${esc(f.name)}</span>${isComputed(f)?`<span class="rf-tag">${esc(FT[f.type].label)}</span>`:''}</div>${f.desc?`<div class="rf-d">${esc(f.desc)}</div>`:''}${rfCtl(rec,f)}`;
}
function renderRecord(full){
  const m=R.m;if(!m||!MODALS.includes(m))return;
  let rec=S.records.get(R.rid);
  if(!rec){while(R.hist.length&&!rec){R.rid=R.hist.pop();rec=S.records.get(R.rid);}if(!rec){closeModal(m);return;}full=true;}
  const t=S.tables.get(rec.t);const v=recordView(rec);
  // header
  const i=R.list?R.list.indexOf(R.rid):-1;const back=R.hist.length?S.records.get(R.hist.at(-1)):null;
  setHTML($('.rm-h',m.el),`${R.list&&i>=0?`<div class="rm-nav"><button class="ibtn" data-act="rec-prev" ${i>0?'':'disabled'} aria-label="Previous record" data-tip="Previous record">${ic('chevron-up')}</button><button class="ibtn" data-act="rec-next" ${i<R.list.length-1?'':'disabled'} aria-label="Next record" data-tip="Next record">${ic('chevron-down')}</button></div>`:''}${back?`<button class="btn ghost rm-back" data-act="rec-back">${ic('arrow-left')}<span>${esc(primaryText(back))}</span></button>`:''}<span class="sp"></span>${ME?(fw=>`<button class="ibtn rm-follow${fw?' on':''}" data-act="rec-follow" aria-pressed="${fw}" aria-label="${fw?'Unfollow':'Follow'}" data-tip="${fw?'Following · click to unfollow':'Follow to get updates in your Inbox'}">${ic(fw?'bell':'bell-plus')}</button>`)(ibFollows(rec.id)):''}<button class="ibtn" data-act="rec-more" aria-label="Record options" data-tip="More">${ic('ellipsis')}</button><button class="ibtn" data-act="rec-link" aria-label="Copy record link" data-tip="Copy record link">${ic('link')}</button><button class="ibtn" data-act="rec-layout" aria-label="${REC_LAYOUT==='side'?'Open as centered pop-up':'Open as side panel'}" data-tip="${REC_LAYOUT==='side'?'Open as centered pop-up':'Open as side panel'}">${ic(REC_LAYOUT==='side'?'app-window':'panel-right')}</button><span class="rm-div"></span><button class="ibtn" data-act="rec-close" aria-label="Close" data-tip="Close">${ic('x')}</button>`);
  if(U.viewId)setHash(`${U.viewId}/${rec.id}`);
  ibOpened(rec.id);if(cmdRecent()[0]!==rec.id)cmdNoteRecent(rec.id);
  // fields
  const pf=primaryField(t);const hid=new Set(v?.hidden||[]);
  const all=orderedFields(recFieldView(v),t);const shown=all.filter(f=>f===pf||!hid.has(f.id));const hidden=all.filter(f=>f!==pf&&hid.has(f.id));
  const box=$('.rm-fields-in',m.el);
  const skey=[rec.id,U.showHidden,...shown.map(f=>f.id),'|',...hidden.map(f=>f.id)].join(',');
  const focusFid=document.activeElement&&box.contains(document.activeElement)?document.activeElement.closest('.rf')?.dataset.fid:null;
  if(full||box._skey!==skey){
    box._skey=skey;
    // the primary field doubles as the record's title, so the header doesn't repeat the name
    const blk=f=>`<div class="rf${f===pf?' prim':''}" data-fid="${esc(f.id)}" data-type="${esc(f.type)}"></div>`;
    box.innerHTML=shown.map((f,i)=>blk(f)+(i===0?'<div class="rm-cl" hidden></div>':'')).join('')+(hidden.length?`<button class="rf-hidden-t" data-act="toggle-hidden">${ic(U.showHidden?'chevron-down':'chevron-right')}${U.showHidden?'Hide':'Show'} ${hidden.length} hidden field${hidden.length>1?'s':''}</button>${U.showHidden?hidden.map(blk).join(''):''}`:'')+(S.canWrite?`<button class="rf-addf" data-act="rec-addfield">${ic('plus')}Add new field to this table</button>`:'');
    if(full)$('.rm-fields',m.el).scrollTop=0;
  }
  for(const el of $$('.rf[data-fid]',box)){
    const f=FIELDS.get(el.dataset.fid);if(!f)continue;
    if(el.contains(document.activeElement)&&document.activeElement.matches('input,textarea,[contenteditable="true"]'))continue;
    const h=rfBlock(rec,f);if(el._h!==h){el._h=h;el.innerHTML=h;}
  }
  if(focusFid&&!box.contains(document.activeElement))$(`.rf[data-fid="${CSS.escape(focusFid)}"] [data-in]`,box)?.focus();
  clRender(m,rec);
  renderComments(m,rec);
}
// a link that opens this record: the page URL with #view/record
function copyRecordLink(rid){
  const ref=document.referrer&&/\/artifact\//.test(document.referrer)?document.referrer:location.href;
  const url=ref.split('#')[0]+'#'+encodeURIComponent(U.viewId||'')+'/'+encodeURIComponent(rid);
  navigator.clipboard?.writeText(url).then(()=>toast('Copied record link'),()=>toast('Couldn’t copy in this browser'));
}
function recGo(rid,pushHist){if(!S.records.has(rid))return;if(pushHist)R.hist.push(R.rid);R.rid=rid;renderRecord(true);
  // keep the grid's selected row in step with the record on show
  if(U.active&&curView()?.type==='grid'&&G.recs?.some(r=>r.id===rid))setActive(rid,U.active.fid,true);}
function bindRecord(m){
  const el=m.el;
  const ctx=e=>{const b=e.target.closest('.rf[data-fid]');if(!b)return null;const fid=b.dataset.fid;const rid=R.rid;return {b,fid,f:FIELDS.get(fid),get:()=>val(S.records.get(rid),FIELDS.get(fid)),set:v=>setCell(rid,fid,v)};};
  // rich text saves to the record it was opened on, even after moving to the next one
  rtBind(el,(ed,md)=>{const rid=ed.closest('.rt-wrap')?.dataset.rid;const f=FIELDS.get(ed.closest('.rf[data-fid]')?.dataset.fid);const rec=S.records.get(rid);if(!f||!rec)return;const nv=parseInput(md,f);if(nv!==undefined&&!sameVal(nv,val(rec,f)??null))setCell(rid,f.id,nv);});
  el.addEventListener('change',e=>{
    if(!e.target.matches('[data-in]'))return;const c=ctx(e);if(!c?.f)return;
    const nv=parseInput(e.target.value,c.f);
    if(nv===undefined){toast(`“${e.target.value}” isn’t a valid ${FT[c.f.type].label.toLowerCase()}.`);e.target.value=editString(S.records.get(R.rid),c.f);return;}
    if(!sameVal(nv,c.get()??null))c.set(nv);
  });
  el.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.matches('input[data-in]')){e.preventDefault();e.target.blur();return;}
    if((e.key==='Enter'||e.key===' ')&&e.target.matches('.rf-box,.lcard')){e.preventDefault();e.target.click();return;}
    if(!e.target.matches('input,textarea,[contenteditable]')&&!POP){
      if(e.key==='ArrowDown'||e.key==='j'){const b=$('[data-act=rec-next]',el);if(b&&!b.disabled){e.preventDefault();b.click();}}
      if(e.key==='ArrowUp'||e.key==='k'){const b=$('[data-act=rec-prev]',el);if(b&&!b.disabled){e.preventDefault();b.click();}}
    }
  });
  el.addEventListener('pointerdown',e=>{
    const g=e.target.closest('.rf-drag');if(!g||e.button!==0||!S.canWrite)return;
    const row=g.closest('.rf'),box=row.parentNode;
    listDrag(e,row,box,'.rf[data-fid]:not(.prim)',to=>{if(to!=null)recReorder(box,row.dataset.fid);});
  });
  el.addEventListener('click',async e=>{
    const a=e.target.closest('[data-act]')?.dataset.act;const rec=S.records.get(R.rid);
    switch(a){
      case 'rec-close':closeModal(m);return;
      case 'rec-layout':setRecLayout(REC_LAYOUT==='side'?'center':'side');return;
      case 'rec-prev':case 'rec-next':{const i=R.list.indexOf(R.rid);const n=R.list[i+(a==='rec-next'?1:-1)];if(n){R.hist=[];recGo(n);}return;}
      case 'rec-back':{const p=R.hist.pop();if(p)recGo(p);return;}
      case 'rec-more':{const b=e.target.closest('[data-act]');togglePop(b,()=>openMenu(b,[
        S.canWrite&&{icon:'copy',label:'Duplicate record',fn:()=>{const n=duplicateRecord(R.rid);if(n){R.hist=[];recGo(n.id);}}},
        {icon:'clipboard-list',label:'Copy record as text',fn:()=>copyRecordText(R.rid)},
        S.canWrite&&{sep:true},
        S.canWrite&&{icon:'trash-2',label:'Delete record',danger:true,fn:()=>{const id=R.rid;closeModal(m);deleteRecords([id]);}},
      ].filter(Boolean),{align:'right'}));return;}
      case 'rec-link':copyRecordLink(R.rid);return;
      case 'rec-follow':ibToggleFollow(R.rid);renderRecord(false);return;
      case 'rec-addfield':{const b=e.target.closest('[data-act]');const rec=S.records.get(R.rid);if(rec)openFieldEditor(b,{tableId:rec.t});return;}
      case 'toggle-hidden':U.showHidden=!U.showHidden;renderRecord(false);return;
    }
    const c=ctx(e);if(!c?.f)return;
    if(a==='unlink'){e.stopPropagation();const id=e.target.closest('[data-rid]').dataset.rid;c.set((c.get()||[]).filter(x=>x!==id));return;}
    const card=e.target.closest('.lcard');if(card){recGo(card.dataset.rid,true);return;}
    const chip=e.target.closest('.lchip');if(chip&&S.records.has(chip.dataset.rid)){recGo(chip.dataset.rid,true);return;}
    if(!S.canWrite||isComputed(c.f))return;
    if(e.target.closest('.chk')&&c.f.type==='checkbox'){c.set(!c.get());return;}
    const st=e.target.closest('[data-star]');if(st&&c.f.type==='rating'){const n=+st.dataset.star;c.set(c.get()===n?null:n);return;}
    if(a==='people'){const bx=e.target.closest('.rf-box');togglePop(bx,()=>openUserPicker(bx,c.get,c.set,c.f.options?.single));return;}
    if(a==='choose'){const bx=e.target.closest('.rf-box');togglePop(bx,()=>openChoicePicker(bx,c.fid,c.get,c.set));return;}
    if(a==='link'){openLinkPicker(c.fid,()=>c.get()||[],c.set);return;}
    const rm=e.target.closest('[data-att-rm]');if(rm){c.set((c.get()||[]).filter((_,i)=>i!==+rm.dataset.attRm));return;}
    if(a==='upload'){const files=await pickFiles();const up=await uploadFiles(files);if(up.length)c.set([...(c.get()||[]),...up]);}
  });
  el.addEventListener('dragover',e=>{const b=e.target.closest('.rf[data-type=attachment]');if(b&&S.canWrite&&e.dataTransfer?.types?.includes('Files')){e.preventDefault();$('.att-drop',b)?.classList.add('over');}});
  el.addEventListener('dragleave',e=>{const b=e.target.closest('.rf[data-type=attachment]');if(b&&!b.contains(e.relatedTarget))$('.att-drop',b)?.classList.remove('over');});
  el.addEventListener('drop',async e=>{const b=e.target.closest('.rf[data-type=attachment]');if(!b||!S.canWrite)return;e.preventDefault();$('.att-drop',b)?.classList.remove('over');const c=ctx(e);const up=await uploadFiles(e.dataTransfer.files);if(up.length)c.set([...(c.get()||[]),...up]);});
}
