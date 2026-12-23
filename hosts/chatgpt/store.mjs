function check(ok,status=400,message='Invalid request'){
  if(!ok)throw Object.assign(new Error(message),{status});
}
const stmt=(db,sql,...params)=>db.prepare(sql).bind(...params);
const first=(db,sql,...params)=>stmt(db,sql,...params).first();
const all=async(db,sql,...params)=>(await stmt(db,sql,...params).all()).results;
const inbox=user=>'data/users/'+user.id+'/inbox';
const ownerSQL="(SELECT value FROM configuration WHERE key='owner')";
async function identity(request,env){
  const h=request.headers,sub=h.get('oai-authenticated-user-id');
  check(sub,401,'Sign in with ChatGPT');
  const id='u'+Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(sub))),x=>x.toString(16).padStart(2,'0')).join('');
  check(!h.has('x-mable-user')||h.get('x-mable-user')===id,401,'Account changed');
  const db=env.DB;
  const email=h.get('oai-authenticated-user-email')?.trim().toLowerCase();
  let name=h.get('oai-authenticated-user-full-name');
  if(name&&h.get('oai-authenticated-user-full-name-encoding')==='percent-encoded-utf-8'){
    try{name=decodeURIComponent(name);}catch{name=null;}
  }
  const display=(name?.trim()||email?.split('@')[0]||'Member').slice(0,80);
  const lookup=()=>first(db,`SELECT id,name,CASE WHEN id=${ownerSQL} THEN 'owner' ELSE role END AS role FROM members WHERE id=?`,id);
  let user=await lookup();
  // Bind the verified owner email once, then use the stable Site-scoped ID.
  const owner=email&&email===env.MABLE_OWNER_EMAIL?.trim().toLowerCase();
  if(!user||user.name!==display||(owner&&user.role!=='owner')){
    const ops=[stmt(db,'INSERT INTO members(id,name) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name',id,display)];
    if(owner)ops.push(stmt(db,"INSERT OR IGNORE INTO configuration VALUES('owner',?)",id));
    await db.batch(ops);
    user=await lookup();
  }
  return user;
}
async function seed(db){
  if(await first(db,"SELECT 1 FROM configuration WHERE key='seeded'"))return;
  const data=freshenTemplate(structuredClone(template));
  const rows=['meta','tables','views','records'].flatMap(c=>data[c].map(({id,...body})=>[c+'/'+id,JSON.stringify(body)]));
  // Batch is atomic. The guard also covers a second concurrent first visit.
  const ops=[];
  for(let i=0;i<rows.length;i+=20)ops.push(stmt(db,`INSERT OR IGNORE INTO documents(path,body)
    SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?)
    WHERE NOT EXISTS (SELECT 1 FROM configuration WHERE key='seeded')`,JSON.stringify(rows.slice(i,i+20))));
  ops.push(stmt(db,"INSERT OR IGNORE INTO configuration VALUES('seeded','1')"));
  await db.batch(ops);
}
async function members(db,user){
  return (await all(db,`SELECT id,name,CASE WHEN id=${ownerSQL} THEN 'owner' ELSE role END AS role FROM members ORDER BY name,id`))
    // Sites provides a display name but no capture flag. Only filter the directory, never access.
    .filter(p=>p.role!=='viewer'||p.name!=='Sites Shared Capture')
    .map(p=>({...p,isMe:p.id===user.id}));
}
function validate(path,user){
  check(typeof path==='string'&&(/^(meta|tables|views|records|comments|jobs|history)\/[a-zA-Z0-9_-]{1,150}$/.test(path)||path===inbox(user)),403,'Access denied');
}
const unpack=r=>({...r,version:String(r.version),body:JSON.parse(r.body)});
async function changes(db,user,after){
  check(/^\d{1,15}$/.test(after));
  const rows=(await all(db,`SELECT * FROM documents WHERE version>? AND (path NOT LIKE 'data/%' OR path=?) ORDER BY version`,Number(after),inbox(user))).map(unpack);
  return {rows,cursor:rows.at(-1)?.version??after,role:user.role};
}
async function get(db,user,path){
  validate(path,user);
  const row=await first(db,'SELECT * FROM documents WHERE path=?',path);
  return row?unpack(row):{path,version:'0',body:null};
}
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function merge(a,b){
  const out={...a};
  for(const [k,v] of Object.entries(b))out[k]=object(v)&&object(a[k])?merge(a[k],v):v;
  return out;
}
async function write(db,user,{path,op,body,ifVersion}){
  validate(path,user);
  check(user.role!=='viewer'||path===inbox(user),403,'Read only');
  check(['set','update','delete'].includes(op));
  check(op==='delete'||(object(body)&&!Object.hasOwn(body,'id')));
  // Every replacement receives a fresh, globally increasing version. Retry nested
  // patches if another writer changed the row between our read and compare-and-swap.
  for(let attempt=0;attempt<5;attempt++){
    const old=await get(db,user,path);
    if(ifVersion!==undefined)check(ifVersion===old.version,409,'Document changed');
    if(op==='update')check(old.body,404,'Document was removed');
    const value=op==='delete'?null:op==='set'?body:merge(old.body,body);
    attribute(user,path,value,old.body,false);
    const text=value?JSON.stringify(value):null;
    check(!text||new TextEncoder().encode(text).length<=262144,413,'Document exceeds 256 KiB');
    const row=await first(db,`INSERT OR REPLACE INTO documents(path,body)
      SELECT ?,? WHERE COALESCE((SELECT version FROM documents WHERE path=?),0)=? RETURNING *`,
      path,text,path,Number(old.version));
    if(row)return unpack(row);
  }
  check(false,409,'Document changed');
}

async function changeRole(db,user,{id,role}){
  check(user.role==='owner',403,'Owner access required');
  check(typeof id==='string'&&id!==user.id&&['viewer','contributor'].includes(role));
  check(await first(db,'UPDATE members SET role=? WHERE id=? RETURNING id',role,id),404,'Member not found');
  return {id,role};
}
async function saveFile(env,user,bytes,mime){
  check(user.role!=='viewer',403,'Read only');
  check(bytes.byteLength<=10485760,413,'Upload limit is 10 MiB');
  const id=crypto.randomUUID(),contentType=mime||'application/octet-stream';
  check(typeof contentType==='string'&&!/[\r\n]/.test(contentType)&&contentType.length<=255);
  await env.BUCKET.put(id,bytes,{httpMetadata:{contentType}});
  return {id,url:'/_blob/'+id,contentType,sizeBytes:bytes.byteLength};
}
// Preserve human authorship on edits. Plugin posts and new records identify both
// ChatGPT and the account that authorized the action.
function attribute(user,path,value,previous,agent){
  if(path.startsWith('comments/')){
    const mine=previous?.by===user.id||agent&&previous?.by==='chatgpt'&&previous.requestedBy===user.id;
    check(!previous||mine||agent&&user.role==='owner',403,'Cannot change another author’s comment');
    if(value){
      value.by=previous?.by??(agent?'chatgpt':user.id);
      if(agent){
        value.requestedBy=previous?.requestedBy??user.id;
        value.ct=previous?.ct??new Date().toISOString();
        if(previous)value.et=new Date().toISOString();
      }
    }
  }
  if(value&&path.startsWith('records/')){
    value.cb=previous?.cb??(agent?'chatgpt':user.id);
    if(agent){
      value.requestedBy=previous?.requestedBy??user.id;
      value.mt=new Date().toISOString();
      value.ct=previous?.ct??value.mt;
    }
  }
  if(value&&path.startsWith('jobs/')){
    check(object(value.ask)&&(agent?['queued','working','done','failed']:['queued']).includes(value.state));
    const sameRequest=agent&&previous?.ask?.at===value.ask.at;
    value.ask.by=sameRequest?(previous?.ask?.by??user.id):user.id;
  }
}
