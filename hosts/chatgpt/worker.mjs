function send(body,status=200,type='application/json',extra={}){
  return new Response(type==='application/json'?JSON.stringify(body):body,{status,headers:{
    'Content-Type':type,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'no-referrer',...extra
  }});
}
async function limited(request,limit){
  const parts=[];
  let size=0;
  if(request.body)for await(const chunk of request.body){
    size+=chunk.byteLength;
    check(size<=limit,413,'Request too large');
    parts.push(chunk);
  }
  return new Blob(parts);
}
async function json(request){
  check(request.headers.get('content-type')?.split(';')[0]==='application/json',415);
  const raw=await (await limited(request,300000)).text();
  check(raw.length<=300000,413);
  try{
    const data=JSON.parse(raw,(key,value)=>{
      check(!['__proto__','prototype','constructor'].includes(key));
      return value;
    });
    check(object(data));
    return data;
  }catch{check(false);}
}
async function route(request,env){
  const url=new URL(request.url),p=url.pathname,post=request.method==='POST',db=env.DB;
  check(post||['GET','HEAD'].includes(request.method),405);
  if(!post&&Object.hasOwn(assets,p==='/'?'/index.html':p)){
    const [type,data]=assets[p==='/'?'/index.html':p];
    return send(type==='image/jpeg'?Uint8Array.from(atob(data),c=>c.charCodeAt(0)):data,200,type);
  }
  if(post&&p==='/mcp')return rpc(request,env);
  if(post&&request.headers.has('origin'))check(request.headers.get('origin')===url.origin,403);
  const user=await identity(request,env);
  if(!post&&p==='/api/session'){
    await seed(db);
    return send({...user,people:await members(db,user)});
  }
  if(!post&&p==='/api/directory')return send(await members(db,user));
  if(post&&p==='/api/role'){
    check(user.role==='owner',403,'Owner access required');
    const {id,role}=await json(request);
    check(typeof id==='string'&&id!==user.id&&['viewer','contributor'].includes(role));
    check(await first(db,'UPDATE members SET role=? WHERE id=? RETURNING id',role,id),404);
    return send({ok:true});
  }
  if(!post&&p==='/api/sync')return send(await changes(db,user,url.searchParams.get('after')||'0'));
  if(p==='/api/doc')return send(post?await write(db,user,await json(request)):await get(db,user,url.searchParams.get('path')));
  if(post&&p==='/api/files'){
    check(user.role!=='viewer'&&request.headers.get('x-mable-upload')==='1',403);
    const file=await limited(request,10485760);
    const id=crypto.randomUUID(),contentType=request.headers.get('content-type')||'application/octet-stream';
    await env.BUCKET.put(id,await file.arrayBuffer(),{httpMetadata:{contentType}});
    return send({id,url:'/_blob/'+id,contentType,sizeBytes:file.size});
  }
  if(!post&&/^\/_blob\/[a-f0-9-]{36}$/.test(p)){
    const file=await env.BUCKET.get(p.slice(7));
    check(file,404);
    const type=file.httpMetadata?.contentType;
    const inline=/^(image\/(png|jpeg|gif|webp)|video\/(mp4|webm)|audio\/(mpeg|ogg|wav)|application\/pdf)$/.test(type);
    return send(file.body,200,inline?type:'application/octet-stream',{'Content-Security-Policy':"sandbox; default-src 'none'",'Content-Disposition':inline?'inline':'attachment'});
  }
  check(false,404,'Not found');
}
export default {
  async fetch(request,env){
    try{return await route(request,env);}
    catch(e){
      if(!e.status)console.error('Mable request failed',e.message);
      return send({message:e.status?e.message:'Mable unavailable'},e.status||500);
    }
  }
};
