// ===== Record history: who changed what, and when =====
// One document per record, history/<recordId>: {rid, t, at, ev:[{at, by, f, from, to, edit?}]}, newest last, at most HIST_MAX.
// Checklist changes are events without f: {at, by, cl: 'done' | 'undone' | 'add' | 'del', id, t: the item's text}.
// Editing an item's text isn't logged, and checklist events never reach the Inbox.
// Every local write to a record (edits, pastes, links made on the other side, undo and redo) is noted in the store's put/patch,
// gathered for a moment, then appended. Quick edits by one person to one field fold into a single event (from = the first value),
// and an edit that ends where it started disappears. Other people's edits arrive through their own writes, never ours.
// Only the open record's history is read, so bases with many records don't load it all.
const HIST_MAX=100,HIST_FOLD_MS=10*60e3;
let HIST_OFF=0;
const HIST={pending:new Map(),timer:0,local:new Map(),rid:null,doc:null,unsub:null};
// what we keep of a value: structured values as they are, text cut short, files by name
function histVal(f,v){
  if(f.type!=='link')v=normVal(v,f);// just after a field changes type, the old value is still in the old shape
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
  if('cl' in after)histChecklist(rid,before,after.cl);
  const bc=before.c||{},ac=after.c;if(!ac)return;
  for(const fid of Object.keys(ac)){
    const f=FIELDS.get(fid);if(!f||isComputed(f))continue;
    const from=bc[fid]??null,to=ac[fid]??null;if(sameVal(from,to))continue;
    histNote(rid,before.t,{f:fid,from:histVal(f,from),to:histVal(f,to),...(f.type==='longText'?{edit:1}:{})});
  }
}
// ticks, new items and deleted items; text edits are left out
function histChecklist(rid,before,next){
  const a=clOf(before),b=Array.isArray(next)?next:[];const old=new Map(a.map(x=>[x.id,x])),now=new Set(b.map(x=>x.id));
  const cut=t=>String(t||'').slice(0,140);
  for(const x of b){const o=old.get(x.id);
    if(!o)histNote(rid,before.t,{cl:'add',id:x.id,t:cut(x.t)});
    else if(!!o.d!==!!x.d)histNote(rid,before.t,{cl:x.d?'done':'undone',id:x.id,t:cut(x.t)});}
  for(const o of a)if(!now.has(o.id))histNote(rid,before.t,{cl:'del',id:o.id,t:cut(o.t)});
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
    // ticking an item and unticking it again (or adding it and deleting it) soon after leaves nothing to say
    if(e.cl){
      const k=out.findLastIndex(x=>x.cl&&x.id===e.id&&x.by===e.by);const p=k>=0?out[k]:null;
      const undo={done:'undone',undone:'done',del:'add'}[e.cl];
      if(p&&p.cl===undo&&Date.parse(e.at)-Date.parse(p.at)<HIST_FOLD_MS){out.splice(k,1);continue;}
      out.push(e);continue;
    }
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
    // read-append-write, one at a time per record. Grok retries version conflicts; Claude stays last-writer-wins.
    enqueue(P('history',rid),async()=>{
      const s=await ref.get();const cur=s.exists?s.data():null;
      const ev=histFold(Array.isArray(cur?.ev)?cur.ev:[],p.ev);
      const body={rid,t:p.t||cur?.t||null,at:ev.at(-1)?.at||nowIso(),ev};
      if(s.version!=null)await ref.set(body,{ifVersion:s.version});
      else await ref.set(body);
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
    case 'text':case 'url':case 'email':case 'phone':return `<span class="ev-v" title="${esc(String(v))}">${esc(histCut(v))}</span>`;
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
// each change in words, the way a person would say it: "changed Assignee from the host agent to Ethan", "assigned themselves",
// "renamed this to …", "moved this from Backlog to Done"
const HIST_GROUP_MS=60e3;
const histWho=by=>`<span class="ev-who">${esc(by?personName(by):'Someone')}</span>`;
const histCut=(t,n=40)=>{t=String(t??'').replace(/\s+/g,' ').trim();return t.length>n?t.slice(0,n-1)+'…':t;};
const histIsStatus=f=>f.type==='singleSelect'&&/status|stage/i.test(f.name);
const histIsAssignee=f=>f.type==='user'&&/assign|owner/i.test(f.name);
const HIST_CL={done:'completed',undone:'reopened',add:'added',del:'removed'};
const histItems=l=>histJoin(l.map(e=>`<span class="ev-v">${esc(histCut(e.t))}</span>`));
// "completed A, B and C", "added A to the checklist"
function histClClause(op,l){const v=HIST_CL[op];if(!v)return '';return op==='add'?`added ${histItems(l)} to the checklist`:op==='del'?`removed ${histItems(l)} from the checklist`:`${v} ${histItems(l)}`;}
function histClause(e){
  if(e.cl)return histClClause(e.cl,[e]);
  const f=FIELDS.get(e.f);if(!f)return '';
  const fn=`<b>${esc(f.name)}</b>`;
  if(e.edit)return `edited ${fn}`;
  if(f.type==='checkbox')return `${e.to?'checked':'unchecked'} ${fn}`;
  const t=S.tables.get(FTABLE.get(f.id));
  if(t&&primaryField(t)===f&&['text','longText'].includes(f.type))
    return e.to==null||e.to===''?'cleared the name':`renamed this to <span class="ev-v">${esc(histCut(e.to))}</span>`;
  if(['user','link','multipleSelect','attachment'].includes(f.type)){
    const a=Array.isArray(e.from)?e.from:[],b=Array.isArray(e.to)?e.to:[];
    const add=b.filter(x=>!a.includes(x)),rem=a.filter(x=>!b.includes(x));
    if(add.length&&rem.length)return `changed ${fn} from ${histChips(f,rem)} to ${histChips(f,add)}`;
    if(histIsAssignee(f)){
      const self=l=>l.length===1&&l[0]===e.by;
      if(add.length)return self(add)?'assigned themselves':`assigned ${histChips(f,add)}`;
      if(rem.length)return self(rem)?'unassigned themselves':`unassigned ${histChips(f,rem)}`;
    }
    if(add.length)return `added ${histChips(f,add)} to ${fn}`;
    if(rem.length)return `removed ${histChips(f,rem)} from ${fn}`;
    return '';
  }
  if(histIsStatus(f)){
    if(e.to==null)return `cleared ${fn}`;
    return e.from==null?`moved this to ${histShow(f,e.to)}`:`moved this from ${histShow(f,e.from)} to ${histShow(f,e.to)}`;
  }
  if(e.from==null)return `set ${fn} to ${histShow(f,e.to)}`;
  if(e.to==null)return `cleared ${fn}`;
  return `changed ${fn} from ${histShow(f,e.from)} to ${histShow(f,e.to)}`;
}
const histJoin=l=>l.length<2?l.join(''):l.slice(0,-1).join(', ')+' and '+l.at(-1);
function histLine(e){const c=histClause(e);return c?`${histWho(e.by)} ${c}`:'';}
// changes one person makes within a minute of each other read as one line: "moved this to Done and assigned Ethan"
function histGroups(evs){
  const out=[];
  for(const e of evs){
    const g=out.at(-1);
    if(g&&g.by===(e.by||null)&&Date.parse(e.at)-Date.parse(g.at)<HIST_GROUP_MS){g.ev.push(e);g.at=e.at;}
    else out.push({by:e.by||null,at:e.at,ev:[e]});
  }
  return out;
}
function histHTML(g){
  // a run of checklist events of one kind reads as one clause
  const cl=[];for(let i=0;i<g.ev.length;){const e=g.ev[i];
    if(e.cl){let j=i;while(j<g.ev.length&&g.ev[j].cl===e.cl)j++;cl.push(histClClause(e.cl,g.ev.slice(i,j)));i=j;}
    else{cl.push(histClause(e));i++;}}
  for(let i=cl.length-1;i>=0;i--)if(!cl[i])cl.splice(i,1);
  if(!cl.length)return '';const d=parseDate(g.at);
  return `<div class="ev">${g.by?avatar(g.by,18):'<span class="uav cm-anon" style="width:18px;height:18px"></span>'}<div class="ev-t">${histWho(g.by)} ${histJoin(cl)}<span class="ev-time" title="${d?esc(d.toLocaleString()):''}"> · ${esc(relTime(g.at))}</span></div></div>`;
}
