// ===== Store: artifact database (shared, realtime) or in-memory preview =====
let DB=null,USER=null,ASSETS=null,DL=null,ME=null;
const QUEUES=new Map();let INFLIGHT=0,PENDING=0;const WAITERS=[];
function slot(){if(INFLIGHT<6){INFLIGHT++;return Promise.resolve();}return new Promise(r=>WAITERS.push(r)).then(()=>{INFLIGHT++;});}
function release(){INFLIGHT--;const w=WAITERS.shift();if(w)w();}
async function withRetry(fn){try{return await fn();}catch(e){if(e&&e.code==='unavailable'){await new Promise(r=>setTimeout(r,400+Math.random()*900));return fn();}throw e;}}
function enqueue(path,fn,kind){
  PENDING++;setSync();
  const prev=QUEUES.get(path)||Promise.resolve();
  const p=prev.then(async()=>{await slot();try{await withRetry(fn);}finally{release();}})
    .catch(e=>onWriteError(e,kind))
    .finally(()=>{PENDING--;setSync();if(QUEUES.get(path)===p)QUEUES.delete(path);});
  QUEUES.set(path,p);return p;
}
let ERR_SHOWN=0;
function onWriteError(e,kind){
  console.warn('write failed',e);
  const code=e&&e.code;
  if(code==='invalid_argument'&&kind==='set'&&S.canWrite){S.canWrite=false;setSync();scheduleRender();toast('You can view this base but not change it.');return;}
  if(Date.now()-ERR_SHOWN<3000)return;ERR_SHOWN=Date.now();
  if(code==='quota_exceeded')toast('This base is full ('+(e.message||'storage limit')+'). Delete some records to add more.');
  else if(code==='revoked'||code==='not_granted')toast('Lost the connection to this base. New changes are not being saved.');
  else toast('A change could not be saved'+(e&&e.message?': '+e.message:'.'));
}
function deepMerge(a,b){const out={...a};for(const k in b){const bv=b[k];if(bv&&typeof bv==='object'&&!Array.isArray(bv)&&a&&a[k]&&typeof a[k]==='object'&&!Array.isArray(a[k]))out[k]=deepMerge(a[k],bv);else out[k]=bv;}return out;}
function changed(coll){if(coll==='comments'){CMT_IDX=null;VIEWS.grid?.repaint?.();}if(coll==='tables')reindexFields();BYT_DIRTY=true;CACHE=new Map();KIND_CACHE=new Map();scheduleRender();}
const P=(coll,id)=>coll+'/'+id;
// ----- undo journal -----
// Every local write (put/patch/remove) notes the document's state before it. All writes made in one task
// (one click, drop, keypress or dialog answer) close together as one undo step holding before/after snapshots.
// Undo and redo patch back only the keys that step changed, so other people's edits to the same document survive.
let TX=null,TX_OFF=0;
const JOURNAL_SKIP=new Set(['comments']);
const docOf=(coll,id)=>{const d=S[coll].get(id);return d?clone(d):null;};
const stable=v=>JSON.stringify(v,(k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.keys(x).sort().reduce((o,kk)=>(o[kk]=x[kk],o),{}):x);
function txOpen(){if(!TX){TX={docs:new Map(),label:null};setTimeout(txClose,0);}return TX;}
function txLabel(label){if(TX_OFF)return;const t=txOpen();t.label=t.label||label;}
function txNote(coll,id){if(TX_OFF||JOURNAL_SKIP.has(coll))return;const t=txOpen();const k=coll+'/'+id;if(!t.docs.has(k))t.docs.set(k,{coll,id,before:docOf(coll,id)});}
function txClose(){
  const t=TX;TX=null;if(!t)return;
  const docs=[];for(const d of t.docs.values()){const after=docOf(d.coll,d.id);if(stable(d.before)!==stable(after))docs.push({...d,after});}
  if(!docs.length)return;
  const cs=new Set(docs.map(d=>d.coll));
  const label=t.label||autoLabel(docs,cs);
  U.undo.push({docs,label});if(U.undo.length>100)U.undo.shift();U.redo=[];
}
// a readable name for an unlabelled step, from what it changed
const VIEW_KEY_LABEL={sorts:'sort',filters:'filter',groups:'group',hidden:'hide fields',fieldOrder:'reorder fields',recordOrder:'reorder record fields',widths:'resize field',colorField:'color',groupField:'group',kanbanField:'stack by',barFields:'customize bars',colorRules:'color',rowHeight:'row height',name:'rename view',order:'reorder views',summaries:'summary',kanbanField:'stack field',dateField:'date field',startField:'timeline dates',endField:'timeline dates',scale:'timeline scale',coverField:'cover field',hiddenStacks:'hide stacks'};
function autoLabel(docs,cs){
  if(cs.size===1&&cs.has('views')&&docs.length===1&&docs[0].before&&docs[0].after){const ks=Object.keys(diffPatch(docs[0].before,docs[0].after));for(const k of ks)if(VIEW_KEY_LABEL[k])return VIEW_KEY_LABEL[k];return 'view change';}
  if(cs.has('tables'))return 'field change';if(cs.has('views'))return 'view change';if(cs.has('meta'))return 'base change';return 'edit';
}
// the partial that turns `from` into `to`: changed keys only, nested one object at a time, removed keys become null
function diffPatch(from,to){
  const out={};const keys=new Set([...Object.keys(from||{}),...Object.keys(to||{})]);
  for(const k of keys){if(k==='id')continue;const a=from?.[k],b=to?.[k];if(stable(a)===stable(b))continue;
    out[k]=b&&typeof b==='object'&&!Array.isArray(b)&&a&&typeof a==='object'&&!Array.isArray(a)?diffPatch(a,b):(b===undefined?null:clone(b));}
  return out;
}
function applySnapshots(docs,dir){
  TX_OFF++;
  try{
    const list=dir==='before'?[...docs].reverse():docs;
    for(const d of list){
      const want=d[dir],had=d[dir==='before'?'after':'before'],cur=docOf(d.coll,d.id);
      if(!want){if(cur)remove(d.coll,d.id);continue;}
      if(!cur){put(d.coll,d.id,want);continue;}
      const p=diffPatch(had,want);if(Object.keys(p).length)patch(d.coll,d.id,p);
    }
  }finally{TX_OFF--;}
}
function put(coll,id,data,{local=false}={}){
  if(!local)txNote(coll,id);
  const body=clone(data);delete body.id;
  if(coll==='records'&&!local)histRecordWrite(id,S.records.get(id)||null,body);
  S[coll].set(id,{id,...body});
  if(DB&&!local)enqueue(P(coll,id),()=>DB.doc(P(coll,id)).set(body),'set');
  changed(coll);
}
function patch(coll,id,partial,{local=false}={}){
  const body=clone(partial);
  const cur=S[coll].get(id);if(!cur)return;
  if(!local)txNote(coll,id);
  if(coll==='records'&&!local)histRecordWrite(id,cur,body);
  S[coll].set(id,deepMerge(cur,body));
  if(DB&&!local)enqueue(P(coll,id),()=>DB.doc(P(coll,id)).update(body),'update');
  changed(coll);
}
function remove(coll,id){if(!S[coll]?.has(id))return;txNote(coll,id);S[coll].delete(id);if(DB)enqueue(P(coll,id),()=>DB.doc(P(coll,id)).delete(),'delete');changed(coll);}
function setSync(){
  const el=$('#sync');if(!el)return;
  el.textContent=S.mode==='local'?'Preview: changes are not saved':!S.canWrite?'Read only':PENDING>0?'Saving…':S.mode==='db'?'All changes saved':'';
}
// A view whose type this version doesn't have (form views, removed for now) stays in the database untouched but isn't loaded,
// so it never shows up, and it comes back as it was if that view type returns.
const shown=(coll,d)=>coll!=='views'||!d?.type||!!VT[d.type];
function startDb(){
  S.mode='db';
  const need=new Set(['tables','views','records','meta']);
  const timer=setTimeout(()=>{if(!S.loaded)banner('The base can’t be reached yet. It will appear as soon as the connection returns.');},10000);
  const done=n=>{need.delete(n);if(!need.size&&!S.loaded){S.loaded=true;clearTimeout(timer);banner(null);changed('tables');seedTemplate();ensureAgentGuide();}};
  jobsStart();
  const fail=(n,err)=>{console.warn(n,err);done(n);if(err?.code==='revoked'){S.canWrite=false;banner('This view lost its connection to the base. Reload to reconnect.');}};
  for(const coll of ['tables','views','records','comments','meta']){
    DB.collection(coll).onSnapshot(snap=>{
      const m=S[coll];
      for(const ch of snap.docChanges()){const d=ch.doc.data();if(ch.type==='removed'||!shown(coll,d))m.delete(ch.doc.id);else m.set(ch.doc.id,{id:ch.doc.id,...d});}
      if(!snap.metadata.fromCache)done(coll);
      changed(coll);
    },err=>fail(coll,err));
  }
}
// a brand-new copy of the app has an empty database: fill it with the Template base so people can see how it works.
// Every doc keeps its id, so two first visitors writing it at once just write the same thing twice.
async function seedTemplate(){
  if(!S.canWrite||S.meta.size||S.tables.size)return;
  let tpl;try{tpl=await (await fetch('template.json')).json();}catch(e){console.warn('no template',e);return;}
  if(S.meta.size||S.tables.size)return;
  TX_OFF++;HIST_OFF++;
  try{for(const coll of ['meta','tables','views','records'])for(const d of tpl[coll]||[])put(coll,d.id,d);}
  finally{TX_OFF--;HIST_OFF--;}
}
async function startLocal(msg){
  S.mode='local';
  try{const tpl=await (await fetch('template.json')).json();for(const coll of ['meta','tables','views','records'])for(const d of tpl[coll]||[])if(shown(coll,d))S[coll].set(d.id,d);}
  catch(e){console.warn('no sample data',e);}
  S.loaded=true;changed('tables');setSync();
  if(msg)banner(msg);
}
