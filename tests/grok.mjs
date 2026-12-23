import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {Pool} from 'pg';
import {buildServer} from '../server/http.mjs';
import {handleRequest} from '../server/app.mjs';
import {mableIdFor} from '../server/people.mjs';
import {write,get} from '../server/store.mjs';
import {getIdentity} from '../cursor/identity.js';

const connectionString=process.env.TEST_DATABASE_URL;
assert(connectionString,'Set TEST_DATABASE_URL to a disposable PostgreSQL database');
const schema='mable_test_'+randomBytes(8).toString('hex');
const admin=new Pool({connectionString});
await admin.query('CREATE SCHEMA '+schema);
const pool=new Pool({connectionString,options:'-c search_path='+schema});
const botKey=randomBytes(32).toString('hex');
const viewer={sub:'user:dev',name:'Dev Viewer',kind:'person'};
let server,origin,browser,identify=async()=>({verified:true,...viewer});
async function open(options={}){
  server=await buildServer(pool,{local:true,botKey,identify:(...args)=>identify(...args),...options});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  origin='http://127.0.0.1:'+server.address().port;
}
const close=()=>new Promise(resolve=>server.close(resolve));
async function api(path,headers={},body,status=200){
  const response=await fetch(origin+'/api/'+path,{headers:{...headers,'Content-Type':'application/json'},
    method:body?'POST':'GET',body:body?JSON.stringify(body):undefined});
  const result=await response.json();
  assert.equal(response.status,status,path+' '+result.message);
  return result;
}
try{
  await open();
  const session=await api('session');
  const me=mableIdFor(viewer.sub);
  assert.equal(session.id,me);
  assert.equal(session.role,'contributor');
  assert.equal(session.bot,true);
  assert.equal(session.people.length,1);
  assert.equal(session.people[0].name,'Dev Viewer');
  assert.equal(session.people[0].isMe,true);
  assert(!JSON.stringify(session).includes(botKey));
  const stored=await pool.query('SELECT id,name,role FROM mable_people WHERE identity_sub=$1',[viewer.sub]);
  assert.deepEqual(stored.rows[0],{id:me,name:'Dev Viewer',role:'contributor'});

  identify=async()=>({verified:false,reason:'missing_header'});
  const signedOut=await fetch(origin+'/');
  assert.equal(signedOut.status,200);
  assert.match(await signedOut.text(),/<title>Mable<\/title>/);
  await api('session',{},null,401);
  const published=await handleRequest(new Request(origin+'/api/session'),{pool,botKey,identify});
  assert.equal(published.status,401);
  identify=async()=>({verified:true,sub:'key:bot',name:'Key',kind:'key'});
  await api('session',{},null,401);
  identify=async()=>({verified:true,...viewer});

  const seed=await api('sync');
  assert.equal(seed.rows.filter(r=>r.path.startsWith('meta/')).length,3);
  const path='records/test';
  await api('doc',{}, {path,op:'set',body:{t:'tblTasks',c:{}}});
  await api('doc',{}, {path:'data/users/'+me+'/inbox',op:'set',body:{read:{}}});
  const other={id:'ualice',role:'contributor'};
  await write(pool,other,{path:'data/users/ualice/inbox',op:'set',body:{read:{mine:true}}});
  await assert.rejects(()=>get(pool,{id:me,role:'contributor'},'data/users/ualice/inbox'),/Access denied/);
  await Promise.all(['a','b'].map(k=>api('doc',{}, {path,op:'update',body:{c:{[k]:1}}})));
  const change=await api('sync?after='+seed.cursor);
  assert.deepEqual(change.rows.at(-1).body.c,{a:1,b:1});
  console.log('ok   native identity, people upsert, private inbox and nested concurrent changes');

  const upload=await fetch(origin+'/api/files',{method:'POST',headers:{'x-mable-upload':'1'},body:'sample'});
  const file=await upload.json();
  identify=async()=>({verified:false,reason:'missing_header'});
  assert.equal((await fetch(origin+file.url)).status,401);
  identify=async()=>({verified:true,...viewer});
  assert.equal(await (await fetch(origin+file.url)).text(),'sample');
  const bot={'x-mable-key':botKey};
  await api('doc',{}, {path:'jobs/test',op:'set',body:{rid:'test',state:'queued',ask:{by:'fake'}}});
  const [job]=await api('jobs',bot);
  assert.equal(job.body.ask.by,me);
  assert.match((await api('agents/guide',bot)).guide,/ifVersion/);
  const claim={path:job.path,op:'update',ifVersion:job.version,body:{state:'working'}};
  const claims=await Promise.all([1,2].map(()=>fetch(origin+'/api/doc',{method:'POST',headers:{...bot,'Content-Type':'application/json'},body:JSON.stringify(claim)})));
  assert.deepEqual(claims.map(r=>r.status).sort(),[200,409]);
  await api('doc',bot,{path:'comments/cmt1',op:'set',body:{by:me,rid:'test',text:'Done'},ifVersion:'0'});
  assert.equal((await api('doc?path=comments/cmt1')).body.by,'grok');
  await api('doc',bot,{...claim,ifVersion:(await api('jobs',bot))[0].version,body:{state:'done'}});
  assert.equal((await api('jobs',bot)).length,0);
  await api('doc',{}, {path:'comments/cmt1',op:'delete'},403);
  await api('sync',{'x-mable-user':'someone-else'},null,401);
  await api('jobs',{'x-mable-key':'not-the-bot-key-value-xxxxxxxxxxxx'},null,401);
  await close();
  await open({botKey:''});
  assert.equal((await api('session')).bot,false);
  await api('jobs',{'x-mable-key':botKey},null,401);
  await close();
  await open();
  assert.equal((await api('doc?path='+path)).body.c.b,1);
  await api('doc',{}, {path,op:'delete'});
  assert.equal((await api('sync?after='+change.cursor)).rows.at(-1).body,null);
  const again=await api('session');
  assert.equal(again.id,me);
  console.log('ok   private uploads, optional bot key, comments, restart persistence and deletion');
  if(process.env.BROWSER_TEST){
    const {chromium}=await import('playwright-core');
    browser=await chromium.launch({channel:'chrome'});
    const errors=[];
    const page=await browser.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror',e=>{errors.push(e);console.error(e.message);});
    page.on('console',m=>{if(m.type()==='warning')console.warn(m.text());});
    await close();
    await open({identify:getIdentity});
    await page.route(/^https:/,route=>route.abort());
    await page.goto(origin);
    assert.equal(await page.locator('#access').count(),0);
    await page.locator('#home [data-bid="base"]').waitFor();
    await page.locator('[data-act="new-base"]').click();
    await page.getByText('Untitled base',{exact:true}).first().waitFor();
    await page.reload();
    await page.getByText('Untitled base',{exact:true}).first().waitFor();
    await page.goto(origin+'/#viwCamTime/recCam1');
    const comment=page.locator('.cm-in:visible').first();
    await comment.fill('@Gro');
    await page.locator('.cm-ml [data-uid="grok"]').click();
    await comment.pressSequentially('Summarize the campaign');
    const saved=page.waitForResponse(r=>r.url().endsWith('/api/doc')&&r.request().postData()?.includes('jobs/recCam1'));
    await page.locator('.cm-send:visible').first().click();
    assert.equal((await saved).status(),200);
    const [queued]=await api('jobs',bot);
    assert.equal(queued.body.ask.by,me);
    const mention=await api('doc?path=comments/'+queued.body.ask.cid,bot);
    assert.deepEqual(mention.body.mentions,['grok']);
    await api('doc',bot,{path:'comments/cmtBot',op:'set',ifVersion:'0',body:{
      rid:'recCam1',t:'tblCampaigns',ct:new Date().toISOString(),text:'Campaign summary ready',mentions:[]}});
    await page.getByText('Campaign summary ready',{exact:true}).first().waitFor();
    console.log('ok   @Grok mention from a live record, bot queue and reply');
    assert.equal(await page.locator('[data-act="logout"]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('ok   Chrome opens the workspace with native identity and no key screen');
  }
}finally{
  await browser?.close();
  if(server?.listening)await close();
  await pool.end();
  await admin.query('DROP SCHEMA '+schema+' CASCADE');
  await admin.end();
}
