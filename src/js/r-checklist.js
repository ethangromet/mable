// ===== Checklists =====
// Any record can have a checklist: quick steps that live inside the record, kept in record.cl as
// [{id, t: text, d: done}]. Items aren't records, so they have no status, assignee or date of their own;
// ticking them all off doesn't change the record's status. Records show the checklist under the title, and grids
// and cards show a "2/5" count.
const clOf=rec=>Array.isArray(rec?.cl)?rec.cl.filter(x=>x&&typeof x.t==='string'):[];
function clProgress(rec){const l=clOf(rec);return {n:l.length,done:l.filter(x=>x.d).length};}
function clSet(rid,list,label){
  const rec=S.records.get(rid);if(!rec||!guard())return;
  txLabel(label);patch('records',rid,{cl:list,mt:nowIso()});
}
const clNew=t=>({id:uid('chk'),t:String(t).trim().slice(0,500),d:false});
function clAdd(rid,text,at){
  if(!String(text||'').trim())return;const l=clOf(S.records.get(rid));const it=clNew(text);
  at==null?l.push(it):l.splice(at,0,it);clSet(rid,l,'Add checklist item');return it;
}
function clEdit(rid,id,fn,label){const l=clOf(S.records.get(rid)).map(x=>x.id===id?fn({...x}):x).filter(Boolean);clSet(rid,l,label);}

// ----- counts in grids and on cards -----
function clCount(rec){
  const p=clProgress(rec);if(!p.n)return '';
  return `<span class="cl-n${p.done===p.n?' all':''}" title="Checklist: ${p.done} of ${p.n} done">${ic('list-checks')}${p.done}/${p.n}</span>`;
}
function clCell(rec,inner){const n=clCount(rec);return n?`<div class="cl-w"><div class="cl-v">${inner}</div>${n}</div>`:inner;}
function clCardHTML(r){const n=clCount(r);return n?`<div class="card-cl">${n}</div>`:'';}

// ----- the record -----
function clSectionHTML(rec){
  const l=clOf(rec),p=clProgress(rec),w=S.canWrite;
  const add=w?`<div class="cl-add${l.length?'':' cl-first'}">${ic('plus')}<input class="cl-in" placeholder="${l.length?'Add an item':'Add checklist'}" aria-label="Add a checklist item" maxlength="500"></div>`:'';
  if(!l.length)return add;
  const pct=Math.round(p.done/p.n*100);
  const row=x=>`<div class="cl-row${x.d?' is-done':''}" data-ci="${esc(x.id)}"><button class="mt-ck" data-act="cl-tick" ${w?'':'disabled'} aria-label="${x.d?'Mark not done':'Mark done'}">${ic('check')}</button>${w?`<input class="cl-t" value="${esc(x.t)}" aria-label="Checklist item" maxlength="500">`:`<span class="cl-t">${esc(x.t)}</span>`}${w?`<button class="cl-del" data-act="cl-del" aria-label="Delete item" title="Delete">${ic('x')}</button>`:''}</div>`;
  return `<div class="cl-h"><span class="cl-l">${ic('list-checks')}Checklist</span><span class="cl-prog"><span class="cl-bar"><span style="width:${pct}%"></span></span>${p.done} of ${p.n}</span></div>
<div class="cl-list">${l.map(row).join('')}</div>${add}`;
}
function clRender(m,rec){
  const box=$('.rm-cl',m.el);if(!box)return;
  const h=clSectionHTML(rec);box.hidden=!h;
  if(box._h===h)return;
  // keep what's being typed while the record redraws
  const a=document.activeElement,inBox=box.contains(a),newText=$('.cl-in',box)?.value||'';
  const editing=inBox&&a.matches('.cl-t')?{id:a.closest('[data-ci]').dataset.ci,v:a.value,s:a.selectionStart}:null;
  const adding=inBox&&a.matches('.cl-in');
  box._h=h;box.innerHTML=h;
  const n=$('.cl-in',box);if(n){n.value=newText;if(adding)n.focus();}
  if(editing){const e=$(`[data-ci="${CSS.escape(editing.id)}"] .cl-t`,box);if(e){e.value=editing.v;e.focus();try{e.setSelectionRange(editing.s,editing.s);}catch{}}}
}
function clSave(inp){
  const row=inp.closest('[data-ci]');if(!row)return;const rec=S.records.get(R.rid);if(!rec)return;
  const id=row.dataset.ci,cur=clOf(rec).find(x=>x.id===id);if(!cur)return;
  const v=inp.value.trim();
  if(!v){clEdit(rec.id,id,()=>null,'Delete checklist item');return;}
  if(v!==cur.t)clEdit(rec.id,id,x=>({...x,t:v.slice(0,500)}),'Edit checklist item');
}
function bindChecklist(m){
  m.el.addEventListener('keydown',e=>{
    const tg=e.target;if(!tg.matches('.cl-in,.cl-t'))return;
    if(e.key==='Enter'&&!e.isComposing){
      e.preventDefault();const rec=S.records.get(R.rid);if(!rec)return;
      if(tg.matches('.cl-in')){if(clAdd(rec.id,tg.value)){tg.value='';renderRecord(false);}return;}
      tg.blur();return;
    }
    if(e.key==='Escape'){e.stopPropagation();if(tg.matches('.cl-in'))tg.value='';else{const c=clOf(S.records.get(R.rid)).find(x=>x.id===tg.closest('[data-ci]').dataset.ci);if(c)tg.value=c.t;}tg.blur();}
  });
  m.el.addEventListener('focusout',e=>{if(e.target.matches('.cl-t'))clSave(e.target);});
  m.el.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]')?.dataset.act;if(a!=='cl-tick'&&a!=='cl-del')return;
    e.stopPropagation();const rec=S.records.get(R.rid);const id=e.target.closest('[data-ci]')?.dataset.ci;if(!rec||!id)return;
    if(a==='cl-tick')clEdit(rec.id,id,x=>({...x,d:!x.d}),'Tick checklist item');
    else clEdit(rec.id,id,()=>null,'Delete checklist item');
  });
}
