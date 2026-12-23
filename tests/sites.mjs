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
  const capture=await dispatch('/api/session','capture',{headers:{'oai-authenticated-user-full-name':encodeURIComponent('Sites Shared Capture')}});
  assert.equal(capture.status,200);
  const captureUser=await capture.json();
  assert.equal(captureUser.role,'viewer');
  assert.equal(await db.prepare('SELECT name FROM members WHERE id=?').bind(captureUser.id).first('name'),'Sites Shared Capture');
  assert.deepEqual((await api('owner','session')).people,o.people);
  assert.deepEqual(await api('owner','directory'),o.people);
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
  const toolsResponse=await dispatch('/mcp',null,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:2,method:'tools/list'})});
  const tools=(await toolsResponse.json()).result.tools;
  assert.equal(tools.length,11);
  assert.ok(tools.find(t=>t.name==='edit_documents').annotations.destructiveHint);
  assert.equal(await tool(null,'get_workspace'),'Sign in with ChatGPT');
  const workspace=await tool('owner','get_workspace');
  assert.equal(workspace.me.role,'owner');
  assert.deepEqual(workspace.people,o.people);
  assert.equal(workspace.bases.length,3);
  assert.ok(workspace.tables.length>0);
  const read=(path,who='owner')=>tool(who,'read_document',{path});
  const edit=(edits,who='owner')=>tool(who,'edit_documents',{edits});
  const role=(role,who='owner')=>tool(who,'set_member_role',{id:v.id,role});
  assert.equal(await role('contributor','guest'),'Owner access required');
  assert.equal(await read('data/users/'+o.id+'/inbox','guest'),'Access denied');
  assert.equal(await read('data/users/'+v.id+'/inbox'),'Access denied');
  const inbox=await read('inbox','guest');
  assert.equal((await edit([{path:'inbox',op:'update',version:inbox.version,body:{read:{abc:'now'}}}],'guest')).length,1);
  const docs={
    'meta/basDemo':{name:'Planning',color:'blue'},
    'tables/tblDemo':{b:'basDemo',name:'Campaign',primaryFieldId:'fldTitle',fields:[{id:'fldTitle',name:'Title',type:'text',options:{}}]},
    'views/viwDemo':{tableId:'tblDemo',name:'Grid',type:'grid'},
    'records/recDemo':{t:'tblDemo',n:1,o:1,c:{fldTitle:'Unassigned item'},cl:[{id:'chk1',t:'Proofread',d:false}]},
    'comments/cmtDemo':{t:'tblDemo',rid:'recDemo',text:'Draft',by:'fake',mentions:[]},
    'jobs/recDemo':{rid:'recDemo',t:'tblDemo',state:'working',ask:{at:workspace.now}},
    'history/recDemo':{rid:'recDemo',t:'tblDemo',at:workspace.now,ev:[]}
  };
  const create=Object.entries(docs).map(([path,body])=>({path,body,op:'set',version:'0'}));
  assert.equal(await edit(create,'guest'),'Read only');
  assert.equal((await role('contributor')).role,'contributor');
  assert.equal(await role('viewer','guest'),'Owner access required');
  const created=await edit(create,'guest');
  assert.equal(created.length,7,JSON.stringify(created));
  assert.equal((await read('comments/cmtDemo')).body.by,'chatgpt');
  assert.equal((await read('comments/cmtDemo')).body.requestedBy,v.id);
  assert.equal((await read('records/recDemo')).body.cb,'chatgpt');
  const search=await tool('guest','list_documents',{collection:'records',tableId:'tblDemo',query:'unassigned'});
  assert.equal(search.rows[0].path,'records/recDemo');
  const page=await tool('guest','list_documents',{collection:'meta',limit:1});
  assert.ok(page.nextAfter);
  assert.notEqual((await tool('guest','list_documents',{collection:'meta',after:page.nextAfter})).rows[0].path,page.rows[0].path);
  const patch=(path,body)=>({path,body,op:'update',version:created.find(r=>r.path===path).version});
  const rename=patch('meta/basDemo',{name:'Renamed'});
  const competing=await Promise.all([edit([rename]),edit([rename])]);
  assert.equal(competing.filter(Array.isArray).length,1);
  assert.match(competing.find(r=>typeof r==='string'),/changed/);
  const record=patch('records/recDemo',{c:{fldTitle:'Approved'}});
  assert.match(await edit([record,rename]),/changed/);
  assert.equal((await read(record.path)).body.c.fldTitle,'Unassigned item');
  const uploaded=await tool('guest','upload_file',{name:'memo.txt',type:'text/plain',encoding:'text',data:'Draft notes'});
  assert.equal(atob((await tool('owner','read_file',{id:uploaded.id})).base64),'Draft notes');
  record.body.c.fldFile=[uploaded];
  const fields=[...docs['tables/tblDemo'].fields,{id:'fldFile',name:'Attachment',type:'attachment',options:{}}];
  const updates=await edit([record,patch('tables/tblDemo',{fields}),patch('views/viwDemo',{name:'Final'}),patch('jobs/recDemo',{state:'done'}),patch('comments/cmtDemo',{text:'Complete'}),patch('history/recDemo',{ev:[{by:'chatgpt',at:workspace.now,f:'fldTitle',to:'Approved'}]})]);
  assert.equal(updates.length,6,JSON.stringify(updates));
  assert.equal((await read(record.path)).body.cl[0].t,'Proofread');
  assert.match(await tool('guest','delete_file',{id:uploaded.id}),/Detach/);
  const remove=await Promise.all(create.map(async({path})=>({path,op:'delete',version:(await read(path)).version})));
  assert.equal((await role('viewer')).role,'viewer');
  assert.equal(await edit(remove,'guest'),'Read only');
  assert.equal((await edit(remove)).length,7);
  for(const {path} of remove)assert.equal((await read(path)).body,null);
  assert.equal(await tool('guest','delete_file',{id:uploaded.id}),'Read only');
  assert.equal((await tool('owner','delete_file',{id:uploaded.id})).deleted,uploaded.id);
  assert.equal(await tool('owner','read_file',{id:uploaded.id}),'File not found');
  console.log('ok   full workspace tool discovery, search, shared CRUD, stale writes, attachments, inbox and role changes');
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
    await owner.addInitScript(()=>{
      Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copiedPrompt=text;}}});
    });
    await owner.goto(origin+'/?test=inbox#inbox');
    await owner.locator('.ib-row.ib-note').first().click();
    await owner.locator('.ibn-card').first().waitFor();
    assert.equal(await owner.locator('.ibn-card').count(),2);
    for(const key of ['auto','ask']){
      const button=owner.locator('[data-iact="copy"][data-k="'+key+'"]');
      const prompt=await button.locator('..').locator('pre').textContent();
      assert.ok(prompt.includes(origin)&&prompt.includes('@ChatGPT')&&prompt.includes('answer_task'));
      assert.equal(/schedul|every hour/i.test(prompt),key==='auto');
      await button.click();
      assert.equal(await owner.evaluate(()=>window.copiedPrompt),prompt);
    }
    console.log('ok   scheduled and one-time Inbox prompts copy the displayed Site link and queue instructions');
    assert.deepEqual(errors,[]);
    console.log('ok   Chrome owner controls, live contributor grant, cross-browser sync and revocation');
  }
}finally{
  await browser?.close();
  await mf.dispose();
}
