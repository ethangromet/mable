import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {Pool} from 'pg';
import {initialize} from './store.mjs';
import {handleRequest,readBotKey} from './app.mjs';
import {getIdentity} from '../cursor/identity.js';

const types={html:'text/html',js:'text/javascript',css:'text/css',jpg:'image/jpeg',png:'image/png',json:'application/json'};
const staticFile=/^\/(index\.html|app\.js|app\.css|thumb\.jpg|demo\/[\w-]+\.(jpg|png))?$/;

export {readBotKey};

function toRequest(req){
  const headers=new Headers();
  for(const [key,value] of Object.entries(req.headers)){
    if(value==null)continue;
    headers.set(key,Array.isArray(value)?value.join(', '):value);
  }
  const init={method:req.method,headers};
  if(req.method!=='GET'&&req.method!=='HEAD'){
    init.body=req;
    init.duplex='half';
  }
  return new Request('http://localhost'+req.url,init);
}

async function writeResponse(res,response){
  res.writeHead(response.status,Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}

export async function buildServer(pool,{local=false,botKey='',identify=getIdentity}={}){
  const key=readBotKey(botKey);
  await initialize(pool);

  async function route(req,res){
    const url=new URL(req.url,'http://localhost'),p=url.pathname;
    const post=req.method==='POST';
    if(!post&&(req.method==='GET'||req.method==='HEAD')&&staticFile.test(p)){
      const file=p==='/'?'index.html':p.slice(1);
      const data=await readFile(new URL('../public/'+file,import.meta.url));
      res.writeHead(200,{
        'Content-Type':types[file.split('.').pop()],
        'Cache-Control':'private, no-store',
        'X-Content-Type-Options':'nosniff',
        'Referrer-Policy':'no-referrer',
        'Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://cdn.jsdelivr.net; font-src 'self' https://fonts.gstatic.com https://cdn.jsdelivr.net; img-src 'self' https: data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'"
      });
      res.end(req.method==='HEAD'?undefined:data);
      return;
    }
    await writeResponse(res,await handleRequest(toRequest(req),{pool,botKey:key,identify}));
  }

  return createServer((req,res)=>route(req,res).catch(error=>{
    if(!error.status)console.error('Request failed',error.code||error.name);
    res.writeHead(error.status||500,{'Content-Type':'application/json'});
    res.end(JSON.stringify({message:error.status?error.message:'Mable is unavailable'}));
  }));
}

if(import.meta.main){
  if(!process.env.DATABASE_URL)throw new Error('Set DATABASE_URL. See README.md.');
  const pool=new Pool({connectionString:process.env.DATABASE_URL});
  pool.on('error',e=>console.error('Database connection lost',e.code));
  const local=process.env.MABLE_LOCAL==='1';
  const server=await buildServer(pool,{local,botKey:process.env.MABLE_BOT_KEY});
  server.listen(Number(process.env.PORT||3000),local?'127.0.0.1':'0.0.0.0',()=>console.log('Mable listening on port',server.address().port));
}
