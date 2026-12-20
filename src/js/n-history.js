// ===== Record history: who changed what, and when =====
// One document per record, history/<recordId>: {rid, t, at, ev:[{at, by, f, from, to, edit?}]}, newest last, at most HIST_MAX.
// Every local write to a record (edits, pastes, links made on the other side, undo and redo) is noted in the store's put/patch,
// gathered for a moment, then appended. Quick edits by one person to one field fold into a single event (from = the first value),
// and an edit that ends where it started disappears. Other people's edits arrive through their own writes, never ours.
// Only the open record's history is read, so bases with many records don't load it all.
const HIST_MAX=100,HIST_FOLD_MS=10*60e3;
let HIST_OFF=0;
const HIST={pending:new Map(),timer:0,local:new Map(),rid:null,doc:null,unsub:null};
// what we keep of a value: structured values as they are, text cut short, files by name
function histVal(f,v){
  if(isEmptyV(v))return null;
  switch(f.type){
    case 'text':case 'url':case 'email':case 'phone':{const s=String(v);return s.length>140?s.slice(0,140)+'…':s;}
    case 'longText':return null;// long text shows as "edited", without its contents
    case 'attachment':return (v||[]).map(a=>a?.name||'File');
  }
  return clone(v);
}
function histNote(rid,t,ev){
  ev.at=nowIso();ev.by=ME||null;
  let p=HIST.pending.get(rid);if(!p)HIST.pending.set(rid,p={t,ev:[]});
  p.ev=histFold(p.ev,[ev]);
  clearTimeout(HIST.timer);HIST.timer=setTimeout(histFlush,1200);
  if(rid===HIST.rid)scheduleRender();
}
// called by the store before a record changes
function histRecordWrite(rid,before,after){
  if(HIST_OFF)return;
  jobsRecordWrite(rid,before,after);
  // a new record needs no event: it carries its own created time (ct) and creator (cb)
  if(!before)return;
  // filling in a record just after making it isn't a change worth listing
  if(histSettling(before,nowIso(),ME||null))return;
  const bc=before.c||{},ac=after.c;if(!ac)return;
  for(const fid of Object.keys(ac)){
    const f=FIELDS.get(fid);if(!f||isComputed(f))continue;
    const from=bc[fid]??null,to=ac[fid]??null;if(sameVal(from,to))continue;
    histNote(rid,before.t,{f:fid,from:histVal(f,from),to:histVal(f,to),...(f.type==='longText'?{edit:1}:{})});
  }
}
// edits by the record's creator within its first minute
const HIST_SETTLE_MS=60e3;
function histSettling(rec,at,by){
  const ct=Date.parse(rec?.ct||''),t=Date.parse(at||'');
  // sample records can carry created times in the future, so only a real first minute counts
  return !!ct&&!!t&&t>=ct&&t-ct<HIST_SETTLE_MS&&(by||null)===(rec.cb||null);
}
// append events to a list, folding a quick follow-up edit of the same field by the same person into the last event
function histFold(list,add){
  const out=list.slice();
  for(const e of add){
    // the same person's recent edit of the same field, even with their edits of other fields in between
    let j=-1;for(let i=out.length-1;i>=Math.max(0,out.length-12);i--){const x=out[i];if(x.by!==e.by)break;if(x.f===e.f){j=i;break;}}
    const last=j>=0?out[j]:null;
    if(last&&e.f&&Date.parse(e.at)-Date.parse(last.at)<HIST_FOLD_MS){
      const m={...last,to:e.to,at:e.at};out.splice(j,1);if(m.edit||!sameVal(m.from,m.to))out.push(m);
    }else out.push(e);
  }
  return out.slice(-HIST_MAX);
}
function histFlush(){
  HIST.timer=0;const all=[...HIST.pending];HIST.pending.clear();
  for(const [rid,p] of all){
    if(!DB){const d=HIST.local.get(rid)||{rid,t:p.t,ev:[]};d.ev=histFold(d.ev,p.ev);d.at=d.ev.at(-1)?.at;HIST.local.set(rid,d);if(rid===HIST.rid)scheduleRender();continue;}
    const ref=DB.doc(P('history',rid));
    // read-append-write, one at a time per record; writes are last-writer-wins, so two people editing the same record
    // in the same second can drop one event, which is fine for a history
    enqueue(P('history',rid),async()=>{
      const s=await ref.get();const cur=s.exists?s.data():null;
      const ev=histFold(Array.isArray(cur?.ev)?cur.ev:[],p.ev);
      await ref.set({rid,t:p.t||cur?.t||null,at:ev.at(-1)?.at||nowIso(),ev});
    },'history');
  }
}
addEventListener('pagehide',()=>{if(HIST.timer){clearTimeout(HIST.timer);histFlush();}});
// the open record's saved history, live
function histWatch(rid){
  if(HIST.rid===rid)return;
  histUnwatch();HIST.rid=rid;HIST.doc=null;
  if(DB&&rid){try{HIST.unsub=DB.doc(P('history',rid)).onSnapshot(s=>{if(HIST.rid!==rid)return;HIST.doc=s.exists?s.data():null;scheduleRender();},e=>console.warn('history',e));}catch(e){console.warn(e);}}
}
function histUnwatch(){try{HIST.unsub?.();}catch{}HIST.unsub=null;HIST.rid=null;HIST.doc=null;}
function histOf(rid){
  const saved=DB?(HIST.rid===rid?HIST.doc?.ev:null):HIST.local.get(rid)?.ev;
  const p=HIST.pending.get(rid),rec=S.records.get(rid);
  return histFold(Array.isArray(saved)?saved:[],p?p.ev:[]).filter(e=>!histSettling(rec,e.at,e.by));
}
// ----- drawing -----
let HN=0;
function histShow(f,v){
  if(v==null||(Array.isArray(v)&&!v.length))return '<span class="muted">empty</span>';
  switch(f.type){
    case 'text':case 'url':case 'email':case 'phone':return `<span class="ev-v">${esc(String(v))}</span>`;
    case 'singleSelect':{const c=choiceOf(f,v);return c?pill(c):'<span class="muted">a removed option</span>';}
    case 'checkbox':return v?'checked':'unchecked';
  }
  return cellHTML({id:'_h'+(++HN),t:FTABLE.get(f.id),c:{[f.id]:v}},f,'card')||esc(String(v));
}
// the items in an array field that an event added and removed, drawn as chips
function histChips(f,ids){
  switch(f.type){
    case 'user':return ids.map(uchip).join(' ');
    case 'link':return ids.map(id=>S.records.has(id)?lchip(id):'<span class="muted">a deleted record</span>').join(' ');
    case 'multipleSelect':return ids.map(id=>{const c=choiceOf(f,id);return c?pill(c):'';}).join(' ');
    case 'attachment':return ids.map(n=>`<span class="ev-v">${esc(n)}</span>`).join(', ');
  }
  return '';
}
function histLine(e,rec){
  const who=`<span class="ev-who">${esc(e.by?personName(e.by):'Someone')}</span>`;
  const f=FIELDS.get(e.f);if(!f)return '';
  const fn=`<b>${esc(f.name)}</b>`;
  if(e.edit)return `${who} edited ${fn}`;
  if(f.type==='checkbox')return `${who} ${e.to?'checked':'unchecked'} ${fn}`;
  if(['user','link','multipleSelect','attachment'].includes(f.type)){
    const a=Array.isArray(e.from)?e.from:[],b=Array.isArray(e.to)?e.to:[];
    const add=b.filter(x=>!a.includes(x)),rem=a.filter(x=>!b.includes(x));
    const parts=[];
    if(add.length)parts.push(`added ${histChips(f,add)} to ${fn}`);
    if(rem.length)parts.push(`removed ${histChips(f,rem)} from ${fn}`);
    return parts.length?`${who} ${parts.join(' and ')}`:'';
  }
  if(e.from==null)return `${who} set ${fn} to ${histShow(f,e.to)}`;
  if(e.to==null)return `${who} cleared ${fn}`;
  return `${who} changed ${fn} from ${histShow(f,e.from)} to ${histShow(f,e.to)}`;
}
function histHTML(e,rec){
  const line=histLine(e,rec);if(!line)return '';const d=parseDate(e.at);
  return `<div class="ev">${e.by?avatar(e.by,18):'<span class="uav cm-anon" style="width:18px;height:18px"></span>'}<div class="ev-t">${line}<span class="ev-time" title="${d?esc(d.toLocaleString()):''}"> · ${esc(relTime(e.at))}</span></div></div>`;
}
