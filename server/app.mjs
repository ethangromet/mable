import {randomUUID,timingSafeEqual} from 'node:crypto';
import {Pool} from 'pg';
import {initialize,changes,get,write,check} from './store.mjs';
import {upsertPerson,listPeople} from './people.mjs';
import {AGENT_GUIDE} from './guide.mjs';
import {getIdentity} from '../cursor/identity.js';

const same=(a,b)=>Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const BOT_KEY=/^[-_a-zA-Z0-9]{32,128}$/;
const headers={
  'Cache-Control':'private, no-store',
  'X-Content-Type-Options':'nosniff',
  'Referrer-Policy':'no-referrer',
  'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' https: data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'"
};

export function readBotKey(value=process.env.MABLE_BOT_KEY){
  const key=typeof value==='string'?value.trim():'';
  if(!key)return '';
  if(!BOT_KEY.test(key))throw new Error('Invalid MABLE_BOT_KEY');
  return key;
}

const runtime=globalThis;
function poolFromEnv(){
  const url=process.env.DATABASE_URL?.trim();
  check(url,500,'Mable is unavailable');
  runtime.mablePool??=new Pool({connectionString:url});
  runtime.mablePool.on('error',e=>console.error('Database connection lost',e.code));
  return runtime.mablePool;
}

async function ready(pool){
  runtime.mableReady??=initialize(pool).catch(error=>{runtime.mableReady=undefined;throw error;});
  await runtime.mableReady;
}

async function readBody(request,limit=300000){
  const data=Buffer.from(await request.arrayBuffer());
  check(data.length<=limit,413,'Upload too large');
  return data;
}
async function json(request){
  const raw=await readBody(request);
  try{
    const data=JSON.parse(raw.toString(),(key,v)=>{
      check(!['__proto__','prototype','constructor'].includes(key));
      return v;
    });
    check(data&&typeof data==='object'&&!Array.isArray(data));
    return data;
  }catch{check(false);}
}

function send(data,status=200,type='application/json',extra={}){
  const body=Buffer.isBuffer(data)?data:typeof data==='string'||data instanceof Uint8Array?data:JSON.stringify(data);
  return new Response(status===204?null:body,{status,headers:{...headers,'Content-Type':type,...extra}});
}

function blobPath(pathname){
  const match=pathname.match(/^\/(?:_blob|api\/blob)\/([a-f0-9-]{36})$/);
  return match?.[1]||'';
}

export async function handleRequest(request,{pool,botKey,identify=getIdentity}={}){
  try{
    const url=new URL(request.url),p=url.pathname;
    const post=request.method==='POST';
    check(post||request.method==='GET'||request.method==='HEAD',405);
    if(!post&&(p==='/health'||p==='/api/health'))return send({ok:true});
    if(post)check(p==='/api/files'?request.headers.get('x-mable-upload')==='1':request.headers.get('content-type')?.split(';')[0]==='application/json',415);
    const db=pool||poolFromEnv();
    await ready(db);
    const key=readBotKey(botKey??process.env.MABLE_BOT_KEY);
    const token=request.headers.get('x-mable-key');
    let user;
    if(token){
      check(key&&same(token,key),401,'Sign in to Mable');
      user={id:'grok',name:'Grok',role:'bot'};
    }else{
      const identity=await identify(request);
      check(identity?.verified&&identity.kind!=='key'&&typeof identity.sub==='string'&&identity.sub,401,'Sign in to Mable');
      user=await upsertPerson(db,identity);
    }
    check(!request.headers.get('x-mable-user')||request.headers.get('x-mable-user')===user.id,401,'Account changed');
    if(!post&&p==='/api/session'){
      const people=await listPeople(db);
      return send({id:user.id,role:user.role,bot:!!key,
        people:people.map(({id,name})=>({id,name,isMe:id===user.id}))});
    }
    if(!post&&p==='/api/sync')return send(await changes(db,user,url.searchParams.get('after')||'0'));
    if(!post&&(p==='/api/agents/guide'||p==='/api/agents/guide/'))return send({guide:AGENT_GUIDE});
    if(!post&&p==='/api/jobs'){
      const {rows}=await db.query("SELECT * FROM mable_docs WHERE path LIKE 'jobs/%' AND body->>'state' IN ('queued','working')");
      return send(rows);
    }
    if(p==='/api/doc')return send(post?await write(db,user,await json(request)):await get(db,user,url.searchParams.get('path')));
    if(post&&p==='/api/files'){
      check(user.role==='contributor'||user.role==='bot',403);
      const data=await readBody(request,10*1024*1024),id=randomUUID();
      const mime=request.headers.get('content-type')||'application/octet-stream';
      await db.query('INSERT INTO mable_files(id,mime,content) VALUES ($1,$2,$3)',[id,mime,data]);
      return send({id,url:'/_blob/'+id,contentType:mime,sizeBytes:data.length});
    }
    const blob=blobPath(p);
    if(!post&&blob){
      const {rows:[file]}=await db.query('SELECT mime,content FROM mable_files WHERE id=$1',[blob]);
      check(file,404);
      const inline=/^(image\/(png|jpeg|gif|webp)|video\/(mp4|webm)|audio\/(mpeg|ogg|wav)|application\/pdf)$/.test(file.mime);
      return send(file.content,200,inline?file.mime:'application/octet-stream',{
        'Content-Security-Policy':"sandbox; default-src 'none'",
        ...(inline?{}:{'Content-Disposition':'attachment'})
      });
    }
    check(false,404,'Not found');
  }catch(error){
    if(!error.status)console.error('Request failed',error.code||error.name);
    return send({message:error.status?error.message:'Mable is unavailable'},error.status||500);
  }
}
