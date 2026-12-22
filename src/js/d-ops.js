// ===== Mutations (records with undo; schema; views) =====
const nowIso=()=>new Date().toISOString();
function guard(){if(!S.canWrite){toast('You have read-only access to this base.');return false;}return true;}
function workSet(){
  const work=new Map(),orig=new Map();
  return {
    get(rid,fid){const k=rid+'|'+fid;if(work.has(k))return work.get(k);const r=S.records.get(rid);return r?.c?.[fid]??null;},
    set(rid,fid,v){const k=rid+'|'+fid;if(!orig.has(k))orig.set(k,this.get(rid,fid));work.set(k,v);},
    cells(){const out=[];for(const [k,v] of work){const i=k.indexOf('|');const before=orig.get(k);if(!sameVal(before,v))out.push({rid:k.slice(0,i),fid:k.slice(i+1),before:clone(before),after:clone(v)});}return out;}
  };
}
function linkInverse(W,rid,f,oldIds,newIds,skip){
  const inv=FIELDS.get(f.options?.inverseFieldId);if(!inv||inv.type!=='link')return;
  const add=newIds.filter(x=>!oldIds.includes(x)),rem=oldIds.filter(x=>!newIds.includes(x));
  for(const oid of add){
    if(!S.records.has(oid)||skip?.has(oid))continue;
    const cur=W.get(oid,inv.id)||[];if(cur.includes(rid))continue;
    if(inv.options?.single){for(const prev of cur){if(prev===rid)continue;const pv=W.get(prev,f.id)||[];W.set(prev,f.id,pv.filter(x=>x!==oid));}W.set(oid,inv.id,[rid]);}
    else W.set(oid,inv.id,[...cur,rid]);
  }
  for(const oid of rem){if(!S.records.has(oid)||skip?.has(oid))continue;const cur=W.get(oid,inv.id)||[];if(cur.includes(rid))W.set(oid,inv.id,cur.filter(x=>x!==rid));}
}
function stageCell(W,rid,fid,value){
  const f=FIELDS.get(fid);if(!f||isComputed(f)||!S.records.has(rid))return;
  if(f.type==='link'){const b=W.get(rid,fid);const before=Array.isArray(b)?b:[];let ids=Array.isArray(value)?[...new Set(value)].filter(id=>S.records.has(id)):[];if(f.options?.single)ids=ids.slice(-1);W.set(rid,fid,ids);linkInverse(W,rid,f,before,ids);}
  else W.set(rid,fid,value===undefined?null:value);
}
function setCell(rid,fid,value,label='Edit'){if(!guard())return;const W=workSet();stageCell(W,rid,fid,value);const cells=W.cells();if(cells.length)commit({cells},label);}
function setCells(list,label='Edit'){if(!guard())return;const W=workSet();for(const x of list)stageCell(W,x.rid,x.fid,x.value);const cells=W.cells();if(cells.length)commit({cells},label);}
// record changes go through the store, so the undo journal (c-store.js) captures them like any other write
function commit(ch,label){txLabel(label);applyRaw(ch);}
function applyRaw(ch){
  const ts=nowIso();
  for(const r of ch.created||[]){const {id,...body}=r;put('records',id,body);}
  const byRec=new Map();
  for(const c of ch.cells||[]){if(!byRec.has(c.rid))byRec.set(c.rid,{});byRec.get(c.rid)[c.fid]=c.after===undefined?null:clone(c.after);}
  for(const [rid,cells] of byRec)if(S.records.has(rid))patch('records',rid,{c:cells,mt:ts});
  for(const r of ch.deleted||[])if(S.records.has(r.id))remove('records',r.id);
}
function undo(){if(!guard())return;txClose();const e=U.undo.pop();if(!e){toast('Nothing to undo');return;}applySnapshots(e.docs,'before');U.redo.push(e);toast('Undone: '+e.label);}
function redo(){if(!guard())return;txClose();const e=U.redo.pop();if(!e){toast('Nothing to redo');return;}applySnapshots(e.docs,'after');U.undo.push(e);toast('Redone: '+e.label);}
function nextN(tid){let n=0;for(const r of S.records.values())if(r.t===tid&&(r.n||0)>n)n=r.n;return n+1;}
function nextO(tid){let o=0;for(const r of S.records.values())if(r.t===tid&&(r.o||0)>o)o=r.o;return o+1;}
function createRecord(tid,cells={},{o,label='Add record',pin=true,cl}={}){
  if(!guard())return null;
  const id=uid('rec'),ts=nowIso(),c={};
  for(const [fid,v] of Object.entries(cells||{})){const f=FIELDS.get(fid);if(!f||isComputed(f)||isEmptyV(v)||FTABLE.get(fid)!==tid)continue;c[fid]=f.type==='link'?(f.options?.single?v.slice(-1):v).filter(x=>S.records.has(x)):clone(v);}
  const rec={id,t:tid,c,ct:ts,mt:ts,n:nextN(tid),o:o??nextO(tid),...(ME?{cb:ME}:{}),...(cl?.length?{cl}:{})};
  const W=workSet();
  for(const [fid,v] of Object.entries(c)){const f=FIELDS.get(fid);if(f.type==='link')linkInverse(W,id,f,[],v);}
  commit({created:[rec],cells:W.cells()},label);
  if(pin)U.pinned.add(id);
  return S.records.get(id);
}
function deleteRecords(ids){
  if(!guard())return;
  const set=new Set(ids),recs=ids.map(id=>S.records.get(id)).filter(Boolean);if(!recs.length)return;
  const W=workSet();
  for(const r of recs)for(const f of fieldsOf(S.tables.get(r.t))){if(f.type!=='link')continue;const l=r.c?.[f.id]||[];if(l.length)linkInverse(W,r.id,f,l,[],set);}
  commit({deleted:clone(recs),cells:W.cells()},recs.length>1?`delete ${recs.length} records`:'delete record');
  for(const id of ids){U.sel.delete(id);U.pinned.delete(id);}
  if(U.active&&set.has(U.active.rid))U.active=null;
  toast(recs.length>1?`Deleted ${recs.length} records`:'Deleted 1 record',{action:'Undo',fn:undo});
}
// the order value just above (dir<0) or below a record in its table
function orderBeside(rec,dir){
  const list=recsOf(rec.t);const i=list.indexOf(rec);
  if(dir<0){const p=list[i-1];return p?((p.o??0)+(rec.o??0))/2:(rec.o??1)-1;}
  const n=list[i+1];return n?((rec.o??0)+(n.o??0))/2:(rec.o??0)+1;
}
function insertNear(rid,dir,preset={}){const r=S.records.get(rid);if(!r)return null;return createRecord(r.t,preset,{o:orderBeside(r,dir)});}
// a copy keeps the record's links, except where the other side can hold only one: a task belongs to one project,
// so a copied project starts without tasks instead of taking the original's
function duplicateRecord(rid){
  const r=S.records.get(rid);if(!r)return;const c=clone(r.c||{});
  for(const f of fieldsOf(S.tables.get(r.t)))if(f.type==='link'&&FIELDS.get(f.options?.inverseFieldId)?.options?.single)delete c[f.id];
  const n=createRecord(r.t,c,{o:orderBeside(r,1),label:'duplicate record',cl:clCopy(r)});if(n)toast('Duplicated record');return n;
}
const clCopy=r=>clOf(r).map(x=>({...clone(x),id:uid('chk')}));
function ensureChoices(fid,names){
  const f=FIELDS.get(fid);if(!f)return [];
  const choices=[...(f.options?.choices||[])];const ids=[];let added=false;
  for(const nm of names){const n=String(nm).trim();if(!n)continue;let c=choices.find(x=>x.name.toLowerCase()===n.toLowerCase());if(!c){c={id:uid('sel'),name:n,color:COLORS[choices.length%COLORS.length]};choices.push(c);added=true;}ids.push(c.id);}
  if(added)updateField(FTABLE.get(fid),fid,{options:{...f.options,choices}});
  return ids;
}
function updateField(tid,fid,partial){const t=S.tables.get(tid);if(!t)return;patch('tables',tid,{fields:t.fields.map(f=>f.id===fid?{...f,...partial}:f)});}
function setFields(tid,fields){patch('tables',tid,{fields});}

// ----- tables -----
function addTable(name){
  if(!guard())return;txLabel('add table');
  const tid=uid('tbl');
  const f1={id:uid('fld'),name:'Name',type:'text',options:{}};
  const f2={id:uid('fld'),name:'Notes',type:'longText',options:{}};
  const f3={id:uid('fld'),name:'Status',type:'singleSelect',options:{choices:[{id:uid('sel'),name:'To do',color:'blue'},{id:uid('sel'),name:'In progress',color:'yellow'},{id:uid('sel'),name:'Done',color:'green',done:true}]}};
  const sib=tablesSorted();const order=Math.max(0,...sib.map(t=>t.order||0))+1;
  put('tables',tid,{b:U.baseId||DEFAULT_BASE,name:uniqueName(sib.map(t=>t.name),name||'Table'),order,primaryFieldId:f1.id,fields:[f1,f2,f3]});
  const vid=uid('viw');put('views',vid,{tableId:tid,name:'Grid view',type:'grid',order:1});
  const ts=nowIso();for(let i=0;i<3;i++)put('records',uid('rec'),{t:tid,c:{},ct:ts,mt:ts,n:i+1,o:i+1});
  go(vid);
}
async function renameTable(tid){const t=S.tables.get(tid);if(!t||!guard())return;if(!U.home&&baseOf(t)===U.baseId){closePop();U.renamingTable=tid;renderTabs();return;}const n=await promptDialog({title:'Rename table',value:t.name});if(n&&n.trim()&&n!==t.name){txLabel('rename table');patch('tables',tid,{name:n.trim()});}}
// copy a table with its fields, records and views. Every id inside the table is remapped; a link to another
// table gets a new paired field there, so the copy's links stay two-way without touching the original's
function duplicateTable(tid){
  const t=S.tables.get(tid);if(!t||!guard())return;txLabel('duplicate table');
  const ntid=uid('tbl'),idm=new Map([[tid,ntid]]);
  for(const f of t.fields)idm.set(f.id,uid('fld'));
  const recs=recsOf(tid).slice();for(const r of recs)idm.set(r.id,uid('rec'));
  const re=x=>Array.isArray(x)?x.map(re):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[idm.get(k)??k,re(v)])):typeof x==='string'&&idm.has(x)?idm.get(x):x;
  const sib=tablesSorted(),i=sib.indexOf(t),next=sib[i+1];
  const name=uniqueName(sib.map(x=>x.name),t.name+' copy');
  const fields=re(clone(t.fields)),invs=[],added=new Map();
  for(const f of fields){
    if(f.type!=='link'||!f.options?.inverseFieldId)continue;
    const target=S.tables.get(f.options.tableId);if(!target||target.id===ntid)continue;
    const old=FIELDS.get(f.options.inverseFieldId),list=added.get(target.id)||[];
    const inv={id:uid('fld'),name:uniqueName([...target.fields,...list].map(x=>x.name),name),type:'link',options:{tableId:ntid,inverseFieldId:f.id,single:!!old?.options?.single}};
    f.options.inverseFieldId=inv.id;list.push(inv);added.set(target.id,list);invs.push({fid:f.id,inv:inv.id});
  }
  const {id,...rest}=clone(t);
  put('tables',ntid,{...re(rest),name,fields,order:next?((t.order||0)+(next.order||0))/2:(t.order||0)+1});
  for(const [ttid,list] of added)setFields(ttid,[...S.tables.get(ttid).fields,...list]);
  const ts=nowIso(),back=new Map();
  for(const r of recs){
    const nid=idm.get(r.id),c=re(clone(r.c||{}));
    for(const {fid,inv} of invs){
      const ids=(c[fid]||[]).filter(x=>S.records.has(x));c[fid]=ids;
      for(const x of ids){const m=back.get(x)||{};(m[inv]=m[inv]||[]).push(nid);back.set(x,m);}
    }
    const cl=clCopy(r);put('records',nid,{t:ntid,c,ct:ts,mt:ts,n:r.n,o:r.o,...(cl.length?{cl}:{})});
  }
  for(const [rid,cells] of back)patch('records',rid,{c:cells,mt:ts});
  let first=null;
  for(const v of viewsOf(tid)){const {id,...vr}=clone(v);const nv=uid('viw');put('views',nv,{...re(vr),tableId:ntid});if(v.id===U.viewId||!first)first=nv;}
  if(!first){first=uid('viw');put('views',first,{tableId:ntid,name:'Grid view',type:'grid',order:1});}
  go(first);
  toast(`Duplicated table “${t.name}”`,{action:'Undo',fn:undo});
}
async function deleteTable(tid){
  const t=S.tables.get(tid);if(!t||!guard())return;
  if(tablesSorted().length<=1){toast('A base needs at least one table.');return;}
  const n=recsOf(tid).length;
  if(!await confirmDialog({title:`Delete table “${t.name}”?`,body:`This deletes the table, its ${n} record${n===1?'':'s'} and its views. Link fields in other tables that point here are removed too. You can undo this.`,ok:'Delete table',danger:true}))return;
  txLabel('delete table');
  for(const o of S.tables.values()){if(o.id===tid)continue;const keep=o.fields.filter(f=>!(f.type==='link'&&f.options?.tableId===tid));if(keep.length!==o.fields.length)setFields(o.id,keep);}
  for(const r of recsOf(tid).slice())remove('records',r.id);
  for(const v of viewsOf(tid))remove('views',v.id);
  remove('tables',tid);
  const next=tablesSorted()[0];if(next){U.tableId=next.id;U.viewId=viewsOf(next.id)[0]?.id||null;}
  toast(`Deleted table “${t.name}”`);
}

// ----- fields -----
function createLinkInverse(t,f){
  const target=S.tables.get(f.options.tableId);if(!target||target.id===t.id)return null;
  const inv={id:uid('fld'),name:uniqueName(target.fields.map(x=>x.name),t.name),type:'link',options:{tableId:t.id,inverseFieldId:f.id,single:false}};
  setFields(target.id,[...target.fields,inv]);
  return inv.id;
}
function removeLinkInverse(f){const inv=FIELDS.get(f.options?.inverseFieldId);if(!inv)return;const tt=S.tables.get(FTABLE.get(inv.id));if(tt)setFields(tt.id,tt.fields.filter(x=>x.id!==inv.id));}
function createField(tid,def,{viewId,ref,side}={}){
  const t=S.tables.get(tid);if(!t||!guard())return null;txLabel('add field');
  const f={id:uid('fld'),name:def.name,type:def.type,options:clone(def.options)||{}};
  if(def.desc)f.desc=def.desc;
  if(f.type==='link'&&f.options.tableId){f.options.inverseFieldId=def.noInverse?null:createLinkInverse(t,f);}
  setFields(tid,[...S.tables.get(tid).fields,f]);
  if(viewId&&ref){const v=S.views.get(viewId)||curView();const ids=orderedFields(v,t).slice(1).map(x=>x.id);let i=ids.indexOf(ref);if(ref===t.primaryFieldId)i=-1;ids.splice(side==='left'?Math.max(0,i):i+1,0,f.id);updateView(v.id,{fieldOrder:ids});}
  return f;
}
function convertValue(oldV,oldF,newF,rec){
  if(isComputed(newF))return undefined;
  if(oldF.type===newF.type)return oldV;
  const sel=t=>t==='singleSelect'||t==='multipleSelect';
  if(sel(oldF.type)&&sel(newF.type)){const a=Array.isArray(oldV)?oldV:(oldV?[oldV]:[]);return newF.type==='singleSelect'?(a[0]??null):a;}
  if(newF.type==='checkbox'){if(oldF.type==='checkbox')return oldV;const s=dispVal(oldV,oldF).trim();return !!s&&!/^(0|false|no|off|unchecked)$/i.test(s);}
  // a date stays the same date, whichever way round either field writes it
  if(newF.type==='date'&&isDateType(oldF)){const d=parseDate(isComputed(oldF)?val(rec,oldF):oldV);return d?(newF.options?.includeTime?ymdhm(d):ymd(d)):null;}
  const text=isComputed(oldF)?disp(rec,oldF):dispVal(oldV,oldF);
  return parseInput(text,newF,{create:newF.type==='link'});
}
function saveFieldEdit(tid,fid,def){
  const t=S.tables.get(tid),old=FIELDS.get(fid);if(!t||!old||!guard())return;
  let nf={...old,name:def.name,type:def.type,options:clone(def.options)||{},desc:def.desc||''};
  const typeChanged=old.type!==nf.type;
  if(old.type==='link'&&(nf.type!=='link'||nf.options.tableId!==old.options?.tableId))removeLinkInverse(old);
  if(nf.type==='link'&&(old.type!=='link'||nf.options.tableId!==old.options?.tableId))nf.options.inverseFieldId=def.noInverse?null:createLinkInverse(t,nf);
  // values convert before the schema changes, while the old definition still computes
  const pending=[];
  if(typeChanged){
    if((nf.type==='singleSelect'||nf.type==='multipleSelect')&&!(old.type==='singleSelect'||old.type==='multipleSelect')){
      const names=new Set(nf.options.choices.map(c=>c.name.toLowerCase()));
      for(const r of recsOf(tid)){const s=disp(r,old);for(const p of (nf.type==='multipleSelect'?s.split(','):[s])){const n=p.trim();if(n&&!names.has(n.toLowerCase())){names.add(n.toLowerCase());nf.options.choices.push({id:uid('sel'),name:n,color:COLORS[nf.options.choices.length%COLORS.length]});}}}
    }
    for(const r of recsOf(tid)){
      const ov=r.c?.[fid];
      if(!isComputed(old)&&isEmptyV(ov))continue;
      let nv;try{nv=convertValue(ov,old,nf,r);}catch{nv=null;}
      // what can't be converted is cleared; a computed field leaves the old values alone
      if(nv===undefined&&!isComputed(nf))nv=null;
      if(nv!==undefined&&!sameVal(nv,ov))pending.push({rid:r.id,value:nv});
    }
  }
  let fields=S.tables.get(tid).fields.map(f=>f.id===fid?nf:f);
  if(old.name!==nf.name){const re=new RegExp('\\{'+old.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'\\}','g');fields=fields.map(f=>f.type==='formula'&&f.options?.formula?.includes('{'+old.name+'}')?{...f,options:{...f.options,formula:f.options.formula.replace(re,'{'+nf.name+'}')}}:f);}
  setFields(tid,fields);
  if(pending.length){if(nf.type==='link'){setCells(pending.map(p=>({rid:p.rid,fid,value:p.value})),'convert field');}else{const ts=nowIso();for(const p of pending)patch('records',p.rid,{c:{[fid]:p.value},mt:ts});}}
}
async function deleteField(tid,fid){
  const t=S.tables.get(tid),f=FIELDS.get(fid);if(!t||!f||!guard())return;
  if(fid===t.primaryFieldId){toast('The primary field can’t be deleted.');return;}
  const inv=f.type==='link'?FIELDS.get(f.options?.inverseFieldId):null;
  if(!await confirmDialog({title:`Delete field “${f.name}”?`,body:inv?`This deletes the field and its values. Its paired field “${inv.name}” in ${S.tables.get(FTABLE.get(inv.id))?.name} is deleted too. You can undo this.`:'This deletes the field and its values in every record. Lookups, rollups and formulas that use it stop working. You can undo this.',ok:'Delete field',danger:true}))return;
  txLabel('delete field');
  if(inv)removeLinkInverse(f);
  setFields(tid,S.tables.get(tid).fields.filter(x=>x.id!==fid));
  toast(`Deleted field “${f.name}”`);
}
function duplicateField(tid,fid,viewId){
  const t=S.tables.get(tid),f=FIELDS.get(fid);if(!t||!f||!guard())return;
  const def={name:uniqueName(t.fields.map(x=>x.name),f.name+' copy'),type:f.type,options:clone(f.options),desc:f.desc};
  if(f.type==='link')def.noInverse=true;
  const nf=createField(tid,def,{viewId,ref:fid,side:'right'});if(!nf)return;
  if(!isComputed(f)&&f.type!=='link'){const ts=nowIso();for(const r of recsOf(tid)){const v=r.c?.[fid];if(!isEmptyV(v))patch('records',r.id,{c:{[nf.id]:clone(v)},mt:ts});}}
}

// ----- views -----
function viewDefaults(t,type){
  const fs=fieldsOf(t),cfg={};
  if(type==='kanban')cfg.kanbanField=fs.find(f=>f.type==='singleSelect')?.id||null;
  if(type==='calendar')cfg.dateField=fs.find(f=>f.type==='date')?.id||fs.find(isDateType)?.id||null;
  if(type==='timeline'){const ds=fs.filter(f=>f.type==='date');cfg.startField=ds[0]?.id||null;cfg.endField=ds[1]?.id||null;cfg.scale='week';}
  if(type==='gallery'||type==='kanban'){cfg.coverField=fs.find(f=>f.type==='attachment')?.id||null;const keep=new Set(fs.filter(f=>f.id!==t.primaryFieldId&&f.type!=='attachment'&&f.id!==cfg.kanbanField).slice(0,4).map(f=>f.id));cfg.hidden=fs.filter(f=>f.id!==t.primaryFieldId&&f.id!==cfg.coverField&&!keep.has(f.id)).map(f=>f.id);}
  return cfg;
}
function addView(tid,type){
  if(!guard())return;txLabel('create view');const t=S.tables.get(tid);const vs=viewsOf(tid);
  const name=uniqueName(vs.map(v=>v.name),VT[type].label+(type==='grid'?' view':''));
  const vid=uid('viw');
  put('views',vid,{tableId:tid,name,type,order:(vs.at(-1)?.order||0)+1,...viewDefaults(t,type)});
  go(vid);
}
function updateView(vid,partial){
  const v=S.views.get(vid)||(TMP_VIEW&&TMP_VIEW.id===vid?TMP_VIEW:null);if(!v)return;
  if(v.tmp){if(!S.canWrite){Object.assign(TMP_VIEW,deepMerge(TMP_VIEW,partial));scheduleRender();return;}const nid=uid('viw');const {id,tmp,...rest}=v;put('views',nid,deepMerge(rest,partial));TMP_VIEW=null;go(nid);return;}
  patch('views',vid,partial,{local:!S.canWrite});
}
async function renameView(vid){const v=S.views.get(vid);if(!v)return;if(U.side&&$(`#side [data-vid="${CSS.escape(vid)}"]`)){U.renaming=vid;renderSide();return;}const n=await promptDialog({title:'Rename view',value:v.name});if(n&&n.trim())updateView(vid,{name:n.trim()});}
function duplicateView(vid){if(!guard())return;txLabel('duplicate view');const v=S.views.get(vid);if(!v)return;const {id,...rest}=clone(v);const nid=uid('viw');const vs=viewsOf(v.tableId);put('views',nid,{...rest,name:uniqueName(vs.map(x=>x.name),v.name+' copy'),order:(v.order||0)+0.5});go(nid);}
async function deleteView(vid){
  const v=S.views.get(vid);if(!v||!guard())return;
  if(viewsOf(v.tableId).length<=1){toast('A table needs at least one view.');return;}
  if(!await confirmDialog({title:`Delete view “${v.name}”?`,body:'The records stay in the table. Only this view’s filters, sorts and layout are removed. You can undo this.',ok:'Delete view',danger:true}))return;
  txLabel('delete view');remove('views',vid);
  if(U.viewId===vid)go(viewsOf(v.tableId)[0]?.id);
}
function go(vid){
  if(!vid)return;const v=S.views.get(vid);
  U.home=false;U.mw=false;U.viewId=vid;if(v){U.tableId=v.tableId;U.baseId=baseOf(S.tables.get(v.tableId));remember('tc-lastview',U.baseId,vid);}
  U.active=null;U.sel.clear();U.pinned.clear();U.search='';
  const si=$('#search-in');if(si){si.value='';$('.search')?.classList.remove('open');}
  try{if(location.hash.slice(1)!==vid)history.replaceState(null,'','#'+vid);}catch{try{location.hash=vid;}catch{}}
  if(innerWidth<=900)U.side=false;
  closePop();scheduleRender();
}
