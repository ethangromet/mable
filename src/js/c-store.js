// ===== Store: artifact database (shared, realtime) or in-memory preview =====
let DB=null,USER=null,ASSETS=null,DL=null,ME=null;
const QUEUES=new Map();let INFLIGHT=0,PENDING=0;const WAITERS=[];
function slot(){if(INFLIGHT<6){INFLIGHT++;return Promise.resolve();}return new Promise(r=>WAITERS.push(r)).then(()=>{INFLIGHT++;});}
function release(){INFLIGHT--;const w=WAITERS.shift();if(w)w();}
// a brief outage or rate limit passes by itself, so those writes try again, waiting longer each time; a rate limit holds every write back
const RETRY_MS=[500,1000,2000,4000,8000,15000];
const PERMANENT=new Set(['invalid_argument','quota_exceeded','revoked','not_granted','capability_disabled','capability_removed','transform_error']);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let HOLD_UNTIL=0,RETRYING=0;
async function withRetry(fn){
  for(let i=0,wait=0;;i++){
    while(HOLD_UNTIL>Date.now())await sleep(HOLD_UNTIL-Date.now()+Math.random()*200);
    await slot();
    try{return await fn();}
    catch(e){
      if(PERMANENT.has(e?.code)||i>=RETRY_MS.length)throw e;
      const ms=RETRY_MS[i]*(.8+Math.random()*.4);
      if(e?.code==='resource_exhausted')HOLD_UNTIL=Math.max(HOLD_UNTIL,Date.now()+ms);
      RETRYING++;setSync();
      setTimeout(()=>{RETRYING--;setSync();},ms);
      wait=ms;
    }finally{release();}
    await sleep(wait);
  }
}
function enqueue(path,fn,kind){
  PENDING++;setSync();
  const prev=QUEUES.get(path)||Promise.resolve();
  const p=prev.then(()=>withRetry(fn))
    .catch(e=>onWriteError(e,kind))
    .finally(()=>{PENDING--;setSync();if(QUEUES.get(path)===p)QUEUES.delete(path);});
  QUEUES.set(path,p);return p;
}
// Writes to the base's own documents. One that can't be saved is kept in FAILED: the header says so, the next write to that
// document carries it along, and Retry sends it again, so what's on screen is never quietly missing from the database.
const FAILED=new Map();let WROTE=false,CAN_KNOWN=false;
const MAX_DOC=256*1024;
function saveDoc(path,op,body){
  return enqueue(path,async()=>{
    const f=FAILED.get(path);let o=op,b=body;
    if(f&&op==='update'&&f.op!=='delete'){o=f.op;b=deepMerge(f.body,body);}
    try{
      const ref=DB.doc(path);
      await (o==='delete'?ref.delete():o==='set'?ref.set(b):ref.update(b));
      WROTE=true;FAILED.delete(path);
    }catch(e){
      // someone else deleted the document meanwhile: there is nothing left to save the change to
      const at=path.lastIndexOf('/');if(o==='update'&&!S[path.slice(0,at)]?.has(path.slice(at+1))){FAILED.delete(path);return;}
      // remember it; withRetry calls this again after a passing error
      FAILED.set(path,{op:o,body:b});throw e;
    }
  },op);
}
function retryFailed(){for(const [path,f] of [...FAILED])saveDoc(path,f.op,f.body);}
// a document as the database has it, with any change of ours that hasn't been saved on top (null: we deleted it)
function withFailed(path,d){const f=FAILED.get(path);return !f?d:f.op==='delete'?null:f.op==='set'?f.body:deepMerge(d,f.body);}
addEventListener('beforeunload',e=>{if(DB&&(PENDING||FAILED.size)){e.preventDefault();e.returnValue='';}});
let ERR_SHOWN=0;
function onWriteError(e,kind){
  console.warn('write failed',e);
  const code=e&&e.code;
  if(kind==='history')return;// a missed history line isn't worth interrupting anyone
  // nothing has ever saved and the platform didn't say whether this person can write: they can only view
  if(code==='invalid_argument'&&kind==='set'&&S.canWrite&&!WROTE&&!CAN_KNOWN&&![...FAILED.values()].some(f=>JSON.stringify(f.body||'').length>MAX_DOC)){FAILED.clear();S.canWrite=false;setSync();scheduleRender();toast('You can view this base but not change it.');return;}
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
  if(DB&&!local)saveDoc(P(coll,id),'set',body);
  changed(coll);
}
function patch(coll,id,partial,{local=false}={}){
  const body=clone(partial);
  const cur=S[coll].get(id);if(!cur)return;
  if(!local)txNote(coll,id);
  if(coll==='records'&&!local)histRecordWrite(id,cur,body);
  S[coll].set(id,deepMerge(cur,body));
  if(DB&&!local)saveDoc(P(coll,id),'update',body);
  changed(coll);
}
function remove(coll,id){if(!S[coll]?.has(id))return;txNote(coll,id);S[coll].delete(id);if(DB)saveDoc(P(coll,id),'delete');changed(coll);}
function setSync(){
  const el=$('#sync');if(!el)return;
  el.textContent=S.mode==='local'?'Preview: changes are not saved':!S.canWrite?'Read only':RETRYING>0?'Retrying…':PENDING>0?'Saving…':FAILED.size?'Not saved · Retry':S.mode==='db'&&S.loaded?'All changes saved':'';
  const bad=S.mode==='db'&&S.canWrite&&!PENDING&&FAILED.size>0;el.classList.toggle('bad',bad);el.disabled=!bad;
}
// A view whose type this version doesn't have (form views, removed for now) stays in the database untouched but isn't loaded,
// so it never shows up, and it comes back as it was if that view type returns.
const shown=(coll,d)=>coll!=='views'||!d?.type||!!VT[d.type];
function startDb(){
  S.mode='db';
  const need=new Set(['tables','views','records','meta']),tries={};
  const timer=setTimeout(()=>{if(!S.loaded&&!S.loadFailed)banner('The base can’t be reached yet. It will appear as soon as the connection returns.');},10000);
  const done=n=>{need.delete(n);if(!need.size&&!S.loaded){S.loaded=true;clearTimeout(timer);banner(null);changed('tables');seedTemplate();ensureAgentGuide();}};
  jobsStart();
  // A collection that failed to load is not an empty one: the base stays closed to changes, and above all is never filled with the Template
  const fail=(n,err)=>{
    console.warn(n,err);
    if(n==='comments'&&err?.code!=='revoked')return;
    S.canWrite=false;clearTimeout(timer);
    if(S.loaded)banner('This view lost its connection to the base. Reload to reconnect.');
    else{S.loadFailed=true;banner('This base couldn’t load. Your data is safe. Reload to try again.');}
    setSync();scheduleRender();
  };
  const listen=(coll,again)=>{
    let first=true;
    DB.collection(coll).onSnapshot(snap=>{
      const m=S[coll],live=!snap.metadata.fromCache;
      for(const ch of snap.docChanges()){
        const id=ch.doc.id,path=P(coll,id);
        if(ch.type==='removed'){FAILED.delete(path);m.delete(id);continue;}
        const d=withFailed(path,ch.doc.data());if(!d||!shown(coll,d))m.delete(id);else m.set(id,{id,...d});
      }
      // listening again after a gap: drop what was deleted meanwhile, but not what is still on its way out from here
      if(live&&first&&again){const ids=new Set(snap.docs.map(d=>d.id));for(const id of [...m.keys()])if(!ids.has(id)&&!QUEUES.has(P(coll,id))&&!FAILED.has(P(coll,id)))m.delete(id);}
      if(live){first=false;tries[coll]=0;done(coll);}
      changed(coll);
    },err=>{
      const n=tries[coll]||0;
      if(err?.code==='unavailable'&&n<RETRY_MS.length){tries[coll]=n+1;setTimeout(()=>listen(coll,true),RETRY_MS[n]);}
      else fail(coll,err);
    });
  };
  for(const coll of ['tables','views','records','comments','meta'])listen(coll,false);
}
// The sample content is written around the day in template.json's "today". Move its dates so it reads as current
// whenever a copy is first opened, by whole weeks (the nearest one) so work stays on weekdays.
function freshenTemplate(tpl,now=new Date()){
  if(!tpl.today)return tpl;
  const DAY=864e5,by=Math.round((Date.parse(ymd(now))-Date.parse(tpl.today))/DAY/7)*7*DAY;
  const day=s=>new Date(Date.parse(s)+by).toISOString().slice(0,10),stamp=s=>new Date(Math.min(Date.parse(s)+by,+now)).toISOString();
  const dates=new Set((tpl.tables||[]).flatMap(t=>(Array.isArray(t.fields)?t.fields:Object.entries(t.fields||{}).map(([id,f])=>({id,...f}))).filter(f=>f.type==='date').map(f=>f.id)));
  for(const r of tpl.records||[]){
    for(const k in r.c)if(dates.has(k)&&/^\d{4}-\d\d-\d\d$/.test(r.c[k]))r.c[k]=day(r.c[k]);
    if(r.ct)r.ct=stamp(r.ct);if(r.mt)r.mt=stamp(r.mt);
  }
  return tpl;
}
async function loadTemplate(){return freshenTemplate(await (await fetch('template.json',{cache:'no-cache'})).json());}
// a brand-new copy of the app has an empty database: fill it with the template bases so people can see how it works.
// Every doc keeps its id, so two first visitors writing it at once just write the same thing twice.
async function seedTemplate(){
  if(!S.canWrite||S.meta.size||S.tables.size)return;
  let tpl;try{tpl=await loadTemplate();}catch(e){console.warn('no template',e);return;}
  if(S.meta.size||S.tables.size)return;
  TX_OFF++;HIST_OFF++;
  try{for(const coll of ['meta','tables','views','records'])for(const d of tpl[coll]||[])put(coll,d.id,d);}
  finally{TX_OFF--;HIST_OFF--;}
}
// no database: a visitor is told how to get their own copy, the copy's owner how to turn saving on
async function startPreview(){
  let own=false;try{own=await USER?.isOwner?.()===true;}catch{}
  // Claude shows visitors its own sign-in bar at the bottom of the page, so theirs sits above it
  document.body.classList.toggle('visitor',!own);
  return startLocal(own?'Your changes aren’t being saved yet. Ask Claude: “Turn on the db, assets, downloads and user capabilities for my Mable artifact.”':'This is a preview, so changes aren’t saved. Sign in and choose Duplicate to make your own.');
}
async function startLocal(msg){
  S.mode='local';
  try{const tpl=await loadTemplate();for(const coll of ['meta','tables','views','records'])for(const d of tpl[coll]||[])if(shown(coll,d))S[coll].set(d.id,d);}
  catch(e){console.warn('no sample data',e);}
  S.loaded=true;changed('tables');setSync();
  if(msg)banner(msg);
}
