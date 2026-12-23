// The web host serves the page and API together. Keep Mable credentials out of browser storage.
async function request(path,body,file){
  const options=file?{method:'POST',headers:{'x-mable-upload':'1'},body:file}:
    body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{};
  if(ME)options.headers={...options.headers,'x-mable-user':ME};
  const response=await fetch('/api/'+path,{...options,signal:AbortSignal.timeout(30000)});
  const data=await response.json();
  if(!response.ok){
    const code=({401:'revoked',403:'not_granted',413:'quota_exceeded',429:'resource_exhausted'})[response.status]||
      (response.status<500?'invalid_argument':'unavailable');
    throw Object.assign(new Error(data.message),{code});
  }
  return data;
}

// One incremental stream feeds all collection and individual document listeners.
// A write response can arrive before an older poll. Retain the newer revision.
function webStore(onSync){
  const rows=new Map(),listeners=new Set(),pending=new Map();
  let cursor='0',ready=false,offline=false;
  const snapshot=({path,body,version})=>({id:path.split('/').pop(),exists:body!=null,data:()=>clone(body),version});
  function deliver(l,changes){
    if(l.path){
      if(!l.initial||changes.some(r=>r.path===l.path))l.next(snapshot(rows.get(l.path)||{path:l.path}));
    }else{
      const match=r=>r.path.startsWith(l.collection+'/')&&(!l.cutoff||r.body?.at>l.cutoff);
      const delta=(l.initial?changes:[...rows.values()]).filter(r=>match(r)||(!r.body&&r.path.startsWith(l.collection+'/')));
      if(!l.initial||delta.length){
        const docs=[...rows.values()].filter(match).map(snapshot);
        l.next({docs,metadata:{fromCache:false},docChanges:()=>delta.map(r=>({doc:snapshot(r),type:r.body?'modified':'removed'}))});
      }
    }
    l.initial=true;
  }
  function subscribe(l){
    listeners.add(l);
    if(ready)queueMicrotask(()=>{if(listeners.has(l))deliver(l,[]);});
    return ()=>listeners.delete(l);
  }
  function remember(row){
    if(BigInt(row.version)>BigInt(pending.get(row.path)?.version||rows.get(row.path)?.version||0))pending.set(row.path,row);
  }
  async function poll(){
    try{
      const batch=await request('sync?after='+cursor);
      onSync(batch);
      for(const row of batch.rows)remember(row);
      cursor=batch.cursor;
      const delta=[];
      for(const [path,row] of pending){
        if(QUEUES.has(path))continue;
        pending.delete(path);
        if(row.body)rows.set(path,row);else rows.delete(path);
        delta.push(row);
      }
      ready=true;
      if(offline){offline=false;banner(null);}
      for(const l of listeners)if(delta.length||!l.initial)deliver(l,delta);
    }catch(e){
      if(e.code==='revoked'){
        if(!PENDING&&!FAILED.size){location.reload();return;}
        S.canWrite=false;setSync();scheduleRender();
        banner('Your session ended. Reload to continue.');
        return;
      }
      offline=true;banner('Connection interrupted. Reconnecting…');
      console.warn('Sync failed',e);
    }
    setTimeout(poll,offline?5000:2000);
  }
  function doc(path){
    const send=async(op,body,ifVersion)=>remember(await request('doc',{op,path,body,ifVersion}));
    return {
      get:async()=>snapshot(await request('doc?path='+encodeURIComponent(path))),
      set:(body,options)=>send('set',body,options?.ifVersion),
      update:body=>send('update',body),delete:()=>send('delete'),
      onSnapshot:next=>subscribe({path,next})
    };
  }
  function collection(name,cutoff){
    return {doc:id=>doc(name+'/'+id),where:(_field,_op,value)=>collection(name,value),
      onSnapshot:next=>subscribe({collection:name,cutoff,next})};
  }
  poll();
  return {doc,collection};
}

function connectWeb(session,onSync=()=>{}){
  ME=session.id;
  if(HOST==='grok')BOT_READY=session.bot;
  CAN_KNOWN=true;
  S.canWrite=['owner','contributor'].includes(session.role);
  const people=session.people.sort((a,b)=>Number(b.isMe)-Number(a.isMe));
  people.forEach(keepPerson);
  USER={
    me:async()=>people.find(p=>p.isMe),
    search:async q=>people.filter(p=>p.name.toLowerCase().includes(q.toLowerCase())),
    profiles:async ids=>Object.fromEntries(people.filter(p=>ids.includes(p.id)).map(p=>[p.id,p]))
  };
  ASSETS={upload:file=>request('files',null,file)};
  DL={save:async({filename,data})=>{
    const a=document.createElement('a');
    a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type:'text/csv;charset=utf-8'}));
    a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }};
  DB=webStore(batch=>onSync(batch,people));
  startDb();
}
