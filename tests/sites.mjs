import {Miniflare} from 'miniflare';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const mf=new Miniflare({workers:[{name:'mable',modules:true,scriptPath:'dist/server/index.js',compatibilityDate:'2026-04-01',
  d1Databases:['DB'],r2Buckets:['BUCKET'],bindings:{MABLE_OWNER_EMAIL:'owner@example.test'}}]});
const headers=name=>name?{'oai-authenticated-user-id':'sub:'+name,'oai-authenticated-user-email':name+'@example.test',
  'oai-authenticated-user-full-name':encodeURIComponent(name+' User'),'oai-authenticated-user-full-name-encoding':'percent-encoded-utf-8'}:{};
const dispatch=(path,name,opts={})=>mf.dispatchFetch('http://localhost'+path,{...opts,headers:{...headers(name),...opts.headers}});
async function api(name,path,body,status=200){
  const res=await dispatch('/api/'+path,name,body?{method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json'}}:{});
  const data=await res.json();
  assert.equal(res.status,status,path+' '+data.message);
  return data;
}
async function tool(name,toolName,args={}){
  const res=await dispatch('/mcp',name,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:toolName,arguments:args}})});
  const {result}=await res.json();
  if(result.isError)return result.content[0].text;
  return JSON.parse(result.content[0].text);
}
let browser;
try{
  const db=await mf.getD1Database('DB');
  for(const sql of readFileSync('drizzle/0000_mable.sql','utf8').split('--> statement-breakpoint'))await db.prepare(sql).run();
  await api(null,'session',null,401);
  const v=await api('guest','session'),o=await api('owner','session');
  assert.equal(v.role,'viewer');assert.equal(o.role,'owner');
  assert.equal(v.name,'guest User');
  assert.equal(o.people.length,2);
  const initial=await api('owner','sync');
  assert.equal(initial.rows.filter(r=>r.path.startsWith('meta/')).length,3);
  const path='records/test',body={t:'tblTasks',c:{}};
  await api('guest','doc',{path,op:'set',body},403);
  await api('guest','role',{id:v.id,role:'contributor'},403);
  await api('guest','doc',{path:'data/users/'+v.id+'/inbox',op:'set',body:{read:{}}});
  await api('owner','doc?path=data/users/'+v.id+'/inbox',null,403);
  assert.equal((await api('owner','sync?after='+initial.cursor)).rows.length,0);
  await api('owner','role',{id:v.id,role:'contributor'});
  await api('guest','doc',{path,op:'set',body});
  await Promise.all(['owner','guest'].map(name=>api(name,'doc',{path,op:'update',body:{c:{[name]:1}}})));
  assert.deepEqual((await api('guest','doc?path='+path)).body.c,{owner:1,guest:1});
  await api('guest','doc',{path,op:'delete',ifVersion:'0'},409);
  console.log('ok   ChatGPT identity, viewer defaults, owner roles, private inbox, concurrent changes');
  const upload=await dispatch('/api/files','guest',{method:'POST',body:'Example',headers:{'x-mable-upload':'1'}});
  const file=await upload.json();
  assert.equal(upload.status,200,file.message);
  assert.equal((await dispatch(file.url,null)).status,401);
  assert.equal(await (await dispatch(file.url,'owner')).text(),'Example');
  await api('owner','role',{id:v.id,role:'viewer'});
  await api('guest','doc',{path,op:'delete'},403);
  assert.equal((await dispatch('/api/files','guest',{method:'POST',body:'x',headers:{'x-mable-upload':'1'}})).status,403);
  await api('owner','doc',{path,op:'delete'});
  assert.equal((await api('owner','doc?path='+path)).body,null);
  console.log('ok   R2 uploads, downloads, revocation and deletion');
  await api('owner','doc',{path:'jobs/recCam1',op:'set',body:{state:'queued',ask:{},rid:'recCam1'}});
  const [job]=await tool('owner','list_tasks');
  assert.equal(job.rid,'recCam1');
  const task=await tool('owner','read_task',{rid:job.rid});
  assert.equal(task.version,job.version);
  const answer={rid:job.rid,version:job.version,text:'Reviewed'};
  assert.equal(await tool('guest','answer_task',answer),'Read only');
  const result=await tool('owner','answer_task',answer);
  assert.equal((await api('owner','doc?path=comments/'+result.commentId)).body.by,'chatgpt');
  assert.deepEqual(await tool('owner','list_tasks'),[]);
  assert.match(await tool('owner','answer_task',answer),/No queued/);
  console.log('ok   Site plugin task queue, role enforcement and replies');
  if(process.env.BROWSER_TEST){
    const {chromium}=await import('playwright-core');
    browser=await chromium.launch({channel:'chrome'});
    const origin=(await mf.ready).origin,errors=[];
    async function visit(name){
      const page=await browser.newPage({extraHTTPHeaders:headers(name)});
      page.on('pageerror',err=>{errors.push(err.message);console.error(err.message);});
      page.setDefaultTimeout(8000);
      await page.route(/^https:/,route=>route.abort());
      await page.goto(origin);
      await page.locator('#home [data-bid="base"]').waitFor();
      return page;
    }
    const owner=await visit('owner'),guest=await visit('guest');
    assert.equal(await guest.locator('[data-act="new-base"]').count(),0);
    await owner.locator('[data-act="members"]').click();
    await owner.getByLabel('Role for guest User').selectOption('contributor');
    await guest.locator('[data-act="new-base"]').click();
    await owner.getByText('Untitled base',{exact:true}).first().waitFor();
    await owner.getByLabel('Role for guest User').selectOption('viewer');
    await guest.locator('#sync').filter({hasText:'Read only'}).waitFor({state:'attached'});
    await owner.goto(origin+'/?test=avatar#viwCamTime/recCam1');
    const mark=owner.locator('.cm .uav-ai svg').first();
    await mark.waitFor();
    assert.equal(await mark.getAttribute('viewBox'),'0 0 716 716');
    assert.equal(await mark.locator('path').getAttribute('fill'),'white');
    await owner.locator('.cm-in:visible').first().fill('@Chat');
    await owner.locator('.cm-ml [data-uid="chatgpt"] .uav-ai svg').waitFor();
    assert.deepEqual(errors,[]);
    console.log('ok   Chrome owner controls, live contributor grant, cross-browser sync and revocation');
  }
}finally{
  await browser?.close();
  await mf.dispose();
}
