import {freshenTemplate} from '../server/template.mjs';
// Runs the app's own source against a pretend database and page. Usage: node tests/run.mjs
import fs from 'node:fs';import path from 'node:path';import vm from 'node:vm';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'..');
const files=[
  'hosts/web/y-store.js',
  ...fs.readdirSync(root+'/hosts/grok/js').filter(f=>f.endsWith('.js')&&f!=='z-boot.js').map(f=>'hosts/grok/js/'+f),
  ...fs.readdirSync(root+'/src/js').filter(f=>f.endsWith('.js')).map(f=>'src/js/'+f),
].sort((a,b)=>path.basename(a)==='0-host.js'?-1:path.basename(b)==='0-host.js'?1:a.localeCompare(b));
const src=files.map(f=>fs.readFileSync(root+'/'+f,'utf8')).join('\n');
const template=JSON.parse(fs.readFileSync(root+'/src/template.json','utf8'));
const clone=x=>JSON.parse(JSON.stringify(x)),wait=ms=>new Promise(r=>setTimeout(r,ms));
// anything the page asks the DOM for answers with this: it can be called, read and written, and does nothing
const dom=()=>new Proxy(function(){},{get:(t,k)=>k===Symbol.toPrimitive?()=>'':k===Symbol.iterator?[][Symbol.iterator]:k in t?t[k]:dom(),set:(t,k,v)=>(t[k]=v,true),apply:()=>dom(),construct:()=>dom()});
function makeDb(seed={}){
  const D=new Map(Object.entries(clone(seed))),L=[],db={D,fail:null,listenFail:null,writes:0};
  const dir=p=>p.slice(0,p.lastIndexOf('/')),base=p=>p.slice(p.lastIndexOf('/')+1);
  const merge=(a,b)=>{const o={...a};for(const k in b)o[k]=b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])&&a?.[k]&&typeof a[k]==='object'&&!Array.isArray(a[k])?merge(a[k],b[k]):b[k];return o;};
  const ds=p=>({id:base(p),exists:D.has(p),data:()=>D.has(p)?clone(D.get(p)):undefined});
  const snap=(c,ch)=>{const docs=[...D.keys()].filter(p=>dir(p)===c).map(ds);return{docs,size:docs.length,docChanges:()=>ch||docs.map(doc=>({type:'added',doc})),metadata:{fromCache:false}};};
  const fire=(p,type)=>{const doc=ds(p);for(const l of L)if(l.c===dir(p))setTimeout(()=>l.next(snap(l.c,[{type,doc}])));};
  const write=async(op,p,b,f)=>{await wait(1);db.writes++;const code=db.fail?.(op,p,b);if(code)throw{code,message:code};if(op==='update'&&!D.has(p))throw{code:'invalid_argument',message:'missing'};f();};
  const doc=p=>({get:async()=>ds(p),onSnapshot:n=>(setTimeout(()=>n(ds(p))),()=>{}),set:b=>write('set',p,b,()=>{D.set(p,clone(b));fire(p,'modified');}),update:b=>write('update',p,b,()=>{D.set(p,merge(D.get(p),clone(b)));fire(p,'modified');}),delete:()=>write('delete',p,null,()=>{D.delete(p);fire(p,'removed');})});
  db.api={doc,collection:c=>({doc:i=>doc(c+'/'+i),where(){return this;},onSnapshot(n,err){const code=db.listenFail?.(c);if(code)setTimeout(()=>err({code}));else{L.push({c,next:n});setTimeout(()=>n(snap(c)));}return()=>{};}})};
  return db;
}
const seedOf=t=>Object.fromEntries(['meta','tables','views','records'].flatMap(c=>t[c].map(({id,...d})=>[c+'/'+id,d])));
// a fresh copy of the app; `run` evaluates code inside it. Retry waits are shortened
function app({db,local=true}={}){
  const g={console:{...console,warn(){}},setTimeout:(f,ms,...a)=>setTimeout(f,Math.min(ms||0,5),...a),clearTimeout,setInterval:()=>0,clearInterval(){},queueMicrotask,Promise,URL,URLSearchParams,TextEncoder,TextDecoder,Intl,structuredClone,crypto,
    fetch:async()=>({json:async()=>clone(template)}),addEventListener(){},removeEventListener(){},requestAnimationFrame:()=>0,cancelAnimationFrame(){},matchMedia:()=>({matches:false,addEventListener(){}}),
    document:dom(),navigator:{platform:'Mac',userAgent:''},location:{hash:'',origin:'http://localhost',href:'http://localhost/',search:''},history:dom(),localStorage:{getItem:()=>null,setItem(){},removeItem(){}},sessionStorage:{getItem:()=>null,setItem(){}},getComputedStyle:()=>dom(),ResizeObserver:class{observe(){}disconnect(){}},IntersectionObserver:class{observe(){}disconnect(){}},MutationObserver:class{observe(){}disconnect(){}},CSS:{escape:x=>x},Node:class{},HTMLElement:class{},Element:class{},innerWidth:1200,innerHeight:800,grok:null};
  g.window=g;g.self=g;g.TOASTS=[];
  vm.createContext(g);
  vm.runInContext(`(function(){'use strict';${src}\n;toast=m=>{TOASTS.push(m);};globalThis.run=c=>eval(c);})();`,g);
  if(db)g.run('d=>{DB=d;ME="u1";startDb();}')(db.api);
  else if(local)g.run('t=>{S.mode="local";for(const c of ["meta","tables","views","records"])for(const d of t[c])S[c].set(d.id,d);S.loaded=true;changed("tables");}')(clone(template));
  return g.run;
}
const tests=[];const test=(n,f)=>tests.push([n,f]);
const js=v=>v===undefined?v:clone(v);
const until=async(f,ms=3000)=>{const t=Date.now();while(!f()){if(Date.now()-t>ms)throw new Error('timed out waiting: '+f);await wait(5);}};
const LINK=`const pf=[...FIELDS.values()].find(f=>f.type==='link'&&FIELDS.get(f.options?.inverseFieldId)?.options?.single);const proj=[...S.records.values()].find(r=>r.t===FTABLE.get(pf.id)&&(r.c[pf.id]||[]).length>1);`;

test('dates: day first, month first and impossible ones',()=>{
  const r=app(),p=r('(s,d)=>{const x=parseLooseDate(s,d);return x&&ymd(x);}');
  assert.equal(p('12/5/2026'),'2026-12-05');assert.equal(p('5/12/2026',true),'2026-12-05');
  assert.equal(p('31/12/2026'),'2026-12-31');assert.equal(p('12/31/2026',true),'2026-12-31');
  assert.equal(p('31/31/2026'),null);assert.equal(p('2/30/2026'),null);assert.equal(p('2026-12-05'),'2026-12-05');
});
test('dates: a European field reads back what it shows',()=>{
  const r=app();assert.equal(r(`(()=>{const f={id:'x',type:'date',options:{dateFormat:'european'}};return parseInput(dispVal('2026-12-05',f),f);})()`),'2026-12-05');
  assert.equal(r(`convertValue('2026-12-05',{type:'date',options:{dateFormat:'european'}},{type:'date',options:{dateFormat:'us'}},{})`),'2026-12-05');
});
test('money: the minus sign comes first',()=>{
  const m=app()("v=>dispVal(v,{type:'currency',options:{}})");assert.equal(m(-5),'-$5.00');assert.equal(m(5),'$5.00');assert.equal(m(-0.001),'$0.00');
});
test('formulas: MIN/MAX of dates, IS_SAME units, DATETIME_PARSE',()=>{
  const r=app();
  assert.equal(r(`ymd(FN.MAX([parseDate('2026-01-02'),parseDate('2026-03-04')]))`),'2026-03-04');assert.equal(r('FN.MAX([1,9,3])'),9);
  const same=r('(a,b,u)=>FN.IS_SAME([new Date(a),new Date(b),u])');
  assert.equal(same('2026-12-21T10:05','2026-12-21T10:55','hour'),true);assert.equal(same('2026-12-21T10:05','2026-12-21T11:05','hour'),false);
  assert.equal(same('2026-12-21T10:05','2026-12-25T10:05','week'),true);assert.equal(same('2026-12-21T10:05','2026-12-28T10:05','week'),false);
  assert.equal(r(`ymd(FN.DATETIME_PARSE(['5/12/2026','DD/MM/YYYY']))`),'2026-12-05');
});
test('names with commas match what exists',()=>{
  const s=app()("(t,k)=>splitNames(t,nameSet(k))");
  assert.deepEqual(js(s('Smith, John, Acme',['Smith, John','Acme'])),['Smith, John','Acme']);assert.deepEqual(js(s('a, b',[])),['a','b']);
});
test('wrongly shaped values never stop drawing or sorting',()=>{
  const r=app();
  r(`(()=>{for(const f of [...FIELDS.values()]){if(isComputed(f))continue;for(const bad of ['hello',5,['x'],{a:1},true,null]){const rec={id:'bad',t:FTABLE.get(f.id),c:{[f.id]:bad}};for(const m of ['grid','card','expanded']){const h=cellHTML(rec,f,m);if(String(h).includes('#ERROR'))throw new Error(f.type+' '+JSON.stringify(bad));}sortKey(rec,f);}}})()`);
});
test('duplicating a project leaves its tasks with it',()=>{
  const o=js(app()(`(()=>{${LINK}const before=proj.c[pf.id].length;const n=duplicateRecord(proj.id);return {before,after:S.records.get(proj.id).c[pf.id].length,copy:(S.records.get(n.id).c[pf.id]||[]).length};})()`));
  assert.ok(o.before>1);assert.equal(o.after,o.before);assert.equal(o.copy,0);
});
test('a duplicate keeps the checklist, with its own item ids',()=>{
  const o=js(app()(`(()=>{const r=[...S.records.values()].find(r=>clOf(r).length);const n=S.records.get(duplicateRecord(r.id).id);return {a:clOf(r),b:clOf(n)};})()`));
  assert.ok(o.a.length);assert.equal(o.a.length,o.b.length);assert.ok(o.b.every((x,i)=>x.id!==o.a[i].id));
});
test('a duplicated base stands on its own, with every link inside it',()=>{
  const o=js(app()(`(()=>{const has=r=>JSON.stringify(r.c).includes('"grok"'),x0=S.records.get('recT23');S.records.set('recT23',{...x0,c:{...x0.c,fldTaskAssignee:['grok']}});
    const inB=t=>baseOf(S.tables.get(t))==='base',P=[...S.records.values()].filter(r=>inB(r.t)),size=S.records.size;patch('meta','base',{template:true});
    const before=JSON.stringify([[...S.tables.values()],P]);const n=duplicateBase('base');
    const ts=[...S.tables.values()].filter(t=>t.b===n),rs=ts.flatMap(t=>recsOf(t.id)),ids=new Set(rs.map(r=>r.id)),bad=[];
    for(const r of rs)for(const f of fieldsOf(S.tables.get(r.t)))if(f.type==='link')for(const x of r.c[f.id]||[])if(!ids.has(x)||!(S.records.get(x).c[f.options.inverseFieldId]||[]).includes(r.id))bad.push(x);
    const vs=ts.flatMap(t=>viewsOf(t.id)),old=[...S.views.values()].filter(v=>inB(v.tableId));
    const leaks=old.flatMap(v=>[v.id,v.tableId,...S.tables.get(v.tableId).fields.map(f=>f.id)]).filter(i=>JSON.stringify([ts,rs,vs]).includes('"'+i+'"'));
    const m=S.meta.get(n);const out={n:rs.length,all:P.length,vs:vs.length,old:old.length,links:rs.filter(r=>JSON.stringify(r.c).includes('"rec')).length,bad,leaks,same:before===JSON.stringify([[...S.tables.values()].filter(t=>t.b!==n),P.map(r=>S.records.get(r.id))]),tpl:!!m.template,had:P.some(has),grok:rs.some(has),jobs:JOBS.size};
    undo();out.undone=!S.meta.has(n)&&S.records.size===size;return out;})()`));
  assert.ok(o.had);assert.equal(o.n,o.all);assert.equal(o.vs,o.old);assert.ok(o.links>5);assert.deepEqual(o.bad,[]);assert.deepEqual(o.leaks,[]);assert.ok(o.same);assert.equal(o.tpl,false);assert.equal(o.grok,false);assert.ok(o.undone);
});
test('Home lists your bases and templates apart',()=>{
  const o=js(app()(`(()=>{let html='';const was=setHTML;setHTML=(el,h)=>{html=h;};put('meta','mine',{name:'Mine',color:'red'});for(const id of S.meta.keys())patch('meta',id,{template:false});renderHome();const one=html;patch('meta','base',{template:true});renderHome();setHTML=was;return {one,html};})()`));
  assert.ok(!o.one.includes('Templates'));const i=o.html.indexOf('Your bases'),j=o.html.indexOf('Templates');assert.ok(i>0&&j>i);
  assert.ok(o.html.slice(i,j).includes('data-bid="mine"')&&o.html.slice(j).includes('data-bid="base"'));
});
test('a new window opens where this device left off',()=>{
  const open=(mem,hash='')=>{const r=app();r('([m,h])=>{localStorage.getItem=k=>m[k]??null;localStorage.setItem=(k,v)=>{m[k]=v;};location.hash=h;}')([mem,hash]);
    return {go:c=>{r(c);r('ensureRoute()');},at:()=>{r('ensureRoute()');return r(`U.home?'home':U.mw||U.viewId`);}};};
  const m={};let w=open(m);assert.equal(w.at(),'home');
  for(const [act,at] of [["go('viwProjRoadmap')",'viwProjRoadmap'],['goHome()','home'],['goInbox()','inbox'],['goMyTasks()','tasks'],["go('viwGoalScore')",'viwGoalScore']]){w.go(act);w=open(m);assert.equal(w.at(),at);}
  assert.equal(open(m,'#viwConCal').at(),'viwConCal');
  // a deleted view falls back to a base, and a base remembers its last view in any table
  m['tc-place']='{"at":"viwGone"}';m['tc-opened']='{"base":9}';m['tc-lastview']='{"base":"viwTeamDir"}';assert.equal(open(m).at(),'viwTeamDir');
});
test('Work with Grok: prompts target this app and can be partly selected',()=>{
  const html=app()('noteHTML(IB_NOTES[0])');assert.ok(html.includes('http://localhost/api/')&&!html.includes('Optional'));assert.match(html,/c-blue">Preferred</);assert.match(html,/x-mable-key/);
  const at=x=>html.indexOf(x);assert.ok(at('data-k="auto"')>0&&at('data-k="auto"')<at('assign Grok a task')&&at('assign Grok a task')<at('data-k="ask"'));assert.equal(html.split('ibn-card').length,3);
  const auto=app()('IB_PROMPTS.auto');assert.ok(auto.includes('every hour')&&auto.indexOf('check jobs')>0&&auto.indexOf('check jobs')<auto.indexOf('agents/guide'));
  assert.ok(!/\.ibn-code pre\{[^}]*user-select:all/.test(fs.readFileSync(root+'/src/app.css','utf8')));
});
test('insert above, insert below and duplicate land next to the record',()=>{
  const o=js(app()(`(()=>{const t=[...S.tables.values()].find(t=>recsOf(t.id).length>5);const id=recsOf(t.id)[2].id,at=x=>recsOf(t.id).findIndex(r=>r.id===x)-recsOf(t.id).findIndex(r=>r.id===id);return [at(insertNear(id,1).id),at(insertNear(id,-1).id),at(duplicateRecord(id).id)];})()`));
  assert.deepEqual(o,[1,-1,1]);
});
test('converting a field clears what does not fit',()=>{
  for(const type of ['attachment','number','date','rating']){
    const o=js(app()(`(()=>{const t=[...S.tables.values()].find(t=>recsOf(t.id).length>3);const f={id:'fldTest',name:'Test',type:'text',options:{}};setFields(t.id,[...t.fields,f]);
      const id=recsOf(t.id)[0].id;patch('records',id,{c:{fldTest:'hello'}});saveFieldEdit(t.id,'fldTest',{name:'Test',type:'${type}',options:{}});return {type:FIELDS.get('fldTest').type,v:S.records.get(id).c.fldTest??null};})()`));
    assert.deepEqual(o,{type,v:null});
  }
});
test('CSV keeps negative numbers and defuses formulas',()=>{
  const csv=app()(`(()=>{const t=[...S.tables.values()][0];const a={id:'fldA',name:'A',type:'number',options:{}},b={id:'fldB',name:'B',type:'text',options:{}};setFields(t.id,[...t.fields,a,b]);
    const v=[...S.views.values()].find(v=>v.tableId===t.id);recsOf(t.id).forEach(r=>patch('records',r.id,{c:{fldA:-5,fldB:'=1+1'}}));return csvOf({...S.views.get(v.id),hidden:[],filters:null},S.tables.get(t.id));})()`);
  const line=csv.split('\r\n').at(-1);assert.match(line,/,-5(\.\d+)?,'=1/);assert.ok(line.includes("'=1+1"),line);
});
test('a new record leaves a filtered view once it no longer fits',()=>{
  const o=js(app()(`(()=>{const v=[...S.views.values()].find(v=>v.name==='Backlog'),t=v.tableId;const sel=n=>S.tables.get(t).fields.find(f=>f.name===n),opt=(f,n)=>f.options.choices.find(c=>c.name===n).id;
    const h=sel('Horizon'),p=sel('Priority');U.viewId=v.id;const show=(id,items,conj)=>viewRecords({...v,filters:{conj:conj||'and',items}}).some(r=>r.id===id);
    const isB={fieldId:h.id,op:'is',value:opt(h,'Backlog')},isLow={fieldId:p.id,op:'is',value:opt(p,'Low')};const set=(id,f,n)=>patch('records',id,{c:{[f.id]:n&&opt(f,n)}});const out={};
    const a=createRecord(t,{[h.id]:opt(h,'Backlog')}).id;out.fits=show(a,[isB]);set(a,h,'Now');out.moved=show(a,[isB]);
    const b=createRecord(t,{}).id;out.blank=show(b,[isB,isLow]);set(b,h,'Backlog');out.half=show(b,[isB,isLow]);set(b,p,'Low');out.full=show(b,[isB,isLow]);set(b,p,null);out.cleared=show(b,[isB,isLow]);
    const c=createRecord(t,{}).id;set(c,h,'Now');out.wrong=show(c,[isB]);out.or=show(c,[isB,isLow],'or');return out;})()`));
  assert.deepEqual(o,{fits:true,moved:false,blank:true,half:true,full:true,cleared:false,wrong:false,or:true});
});
test('a failed load never writes the Template over the base',async()=>{
  const db=makeDb({'meta/base':{name:'Mine',color:'red'},'tables/tblTasks':{b:'base',name:'MY TASKS',order:1,primaryFieldId:'x',fields:[{id:'x',name:'X',type:'text',options:{}}]}});
  db.listenFail=c=>['meta','tables'].includes(c)?'unavailable':null;
  const r=app({db});await until(()=>r('S.loadFailed'));await wait(50);
  assert.equal(db.D.get('tables/tblTasks').name,'MY TASKS');assert.equal(r('S.canWrite'),false);assert.equal(db.writes,0);
});
test('a load that fails for a moment recovers',async()=>{
  const db=makeDb(seedOf(template));let n=0;db.listenFail=c=>c==='tables'&&n++<2?'unavailable':null;
  const r=app({db});await until(()=>r('S.loaded'));assert.equal(r('S.canWrite'),true);assert.equal(r('S.tables.size'),template.tables.length);
});
test('writes refused for going too fast all arrive',async()=>{
  const db=makeDb(seedOf(template));const r=app({db});await until(()=>r('S.loaded'));
  let n=0;db.fail=(op,p)=>p.startsWith('records/')&&++n>20&&n<50?'resource_exhausted':null;
  const ids=r(`(()=>{const t=[...S.tables.keys()][0];return Array.from({length:50},()=>createRecord(t,{}).id);})()`);
  await until(()=>r('PENDING')===0,10000);assert.equal([...ids].filter(i=>db.D.has('records/'+i)).length,50);assert.equal(r('FAILED.size'),0);
});
test('a failed edit is remembered, joined by the next one, and retried',async()=>{
  const db=makeDb(seedOf(template));const r=app({db});await until(()=>r('S.loaded'));await until(()=>r('PENDING')===0);
  const id=template.records[0].id,p='records/'+id;db.fail=(o,q)=>q===p?'unavailable':null;
  r(`patch('records','${id}',{zA:1})`);await until(()=>r('PENDING')===0);assert.equal(r('FAILED.size'),1);assert.equal(db.D.get(p).zA,undefined);
  r(`patch('records','${id}',{zB:2})`);await until(()=>r('PENDING')===0);assert.equal(r('FAILED.size'),1);
  db.fail=null;r('retryFailed()');await until(()=>r('PENDING')===0);
  assert.equal(r('FAILED.size'),0);assert.equal(db.D.get(p).zA,1);assert.equal(db.D.get(p).zB,2);
});
test('one rejected record does not lock the base',async()=>{
  const db=makeDb(seedOf(template));const r=app({db});await until(()=>r('S.loaded'));await until(()=>r('PENDING')===0);
  const id=template.records[0].id;r(`patch('records','${id}',{zA:1})`);await until(()=>r('PENDING')===0);
  db.fail=op=>op==='set'?'invalid_argument':null;const nid=r(`createRecord([...S.tables.keys()][0],{}).id`);await until(()=>r('PENDING')===0);
  assert.equal(r('S.canWrite'),true);assert.equal(r('FAILED.size'),1);
  r(`remove('records','${nid}')`);await until(()=>r('PENDING')===0);assert.equal(r('FAILED.size'),0);
});
test('sample dates move with the day a copy is first opened',()=>{
  const f=(t,d)=>freshenTemplate(t,new Date(d+"Z")),day=864e5;
  const dates=new Set(template.tables.flatMap(t=>t.fields).filter(x=>x.type==='date').map(x=>x.id));assert.ok(dates.size>=6);
  const pairs=t=>t.records.flatMap(x=>Object.keys(x.c).filter(k=>dates.has(k)).map(k=>x.c[k]));
  const was=pairs(template);
  assert.deepEqual(pairs(js(f(clone(template),template.today+'T12:00'))),was);
  for(const now of ['2027-03-10T12:00','2027-08-01T12:00','2029-02-28T23:30','2026-12-25T00:10']){
    const t=js(f(clone(template),now)),is=pairs(t),by=(Date.parse(is[0])-Date.parse(was[0]))/day;
    assert.equal(by%7,0);assert.ok(Math.abs((Date.parse(now.slice(0,10))-Date.parse(template.today))/day-by)<=3);
    is.forEach((d,i)=>assert.equal((Date.parse(d)-Date.parse(was[i]))/day,by));
    // published pieces and finished deals never sit in the future, and nothing was made after today
    for(const x of t.records){if(x.c.fldConStatus==='selCPub')assert.ok(x.c.fldConDate<=now.slice(0,10),x.id);if(['selDWon','selDLost'].includes(x.c.fldDealStage))assert.ok(x.c.fldDealClose<=now.slice(0,10),x.id);assert.ok(Date.parse(x.mt)<=Date.parse(now+"Z"));}
  }
});
test('the template bases are whole: links go both ways, photos exist, nobody real is assigned',()=>{
  assert.deepEqual(template.meta.map(m=>[m.name,m.template]).sort(),[['Marketing',true],['Product',true],['Sales',true]]);
  const recs=new Map(template.records.map(x=>[x.id,x])),tabs=new Map(template.tables.map(t=>[t.id,t])),views=template.views;
  assert.equal(new Set([...template.records,...views,...template.tables].map(d=>d.id)).size,recs.size+views.length+tabs.size);
  for(const v of views)assert.ok(tabs.has(v.tableId),v.id);
  for(const x of template.records){
    const fields=new Map(tabs.get(x.t).fields.map(f=>[f.id,f]));
    for(const [k,v] of Object.entries(x.c)){
      const f=fields.get(k);assert.ok(f,x.id+' '+k);
      if(f.type==='link')for(const id of v)assert.ok(recs.get(id)?.c[f.options.inverseFieldId]?.includes(x.id),x.id+' > '+id);
      if(f.type==='user')assert.equal(v.length,0,x.id);
      if(f.type==='attachment')for(const a of v)assert.ok(fs.existsSync(root+'/src/'+a.url),a.url);
      if(f.type==='singleSelect'&&v)assert.ok(f.options.choices.some(c=>c.id===v),x.id+' '+k);
    }
  }
});
test('the Marketing sample reads right in any month',()=>{
  const words=JSON.stringify(template.records.filter(x=>/^tbl(Content|Campaigns)$/.test(x.t)).map(x=>Object.values(x.c))).replace(/\d{4}-\d\d-\d\d/g,'');
  assert.ok(words.length>5000);
  assert.equal(words.match(/\b(20\d\d|january|february|april|june|july|august|september|october|november|december|spring|summer|autumn|winter|christmas|new year|this year|year in review)\b/i),null);
});
test('after a comment from Grok, the page points to Grok Bot',()=>{
  const run=app(),say=(id,by,at)=>run(`put('comments','${id}',{rid:'r1',by:'${by}',text:'Hi',mentions:[],ct:'2026-01-01T${at}:00.000Z'})`);
  assert.equal(run("grokLast('r1')"),false);
  say('a','grok','10:00');assert.equal(run("grokLast('r1')"),true);assert.equal(run("grokLast('r2')"),false);
  say('b','u1','11:00');assert.equal(run("grokLast('r1')"),false);
});
test('on a phone, the frozen grid columns leave half the screen to scroll in',()=>{
  const r=app(),at=(w,own)=>r('(w,own)=>{innerWidth=w;const v={widths:own?{a:own}:{}},t={primaryFieldId:"a"};return [rnW(),colW(v,{id:"a"},t),colW({widths:{b:300}},{id:"b"},t)];}')(w,own);
  for(const w of [360,375,430,600])for(const own of [0,280,900]){const [n,c,other]=at(w,own);assert.ok(n+c<=Math.max(188,w/2+1),w+': '+(n+c));assert.equal(other,300);}
  assert.equal(at(375,100)[1],100);
  assert.deepEqual(js(at(1200,306)),[88,306,300]);
});
test('quick taps never rename, and touch never needs a hover to reveal a control',()=>{
  const r=app();r('S.canWrite=true');assert.equal(r('dblRename()'),true);assert.equal(r('TOUCH=true,dblRename()'),false);
  const css=fs.readFileSync(root+'/src/app.css','utf8').replace(/@media \(hover:hover\)\{(?:[^{}]*\{[^}]*\})*\}/g,'');
  assert.equal(css.match(/\.(side-v|g-row):hover [^{]*\{[^}]*display:/),null);
  for(const l of src.split('\n'))if(/addEventListener\('dblclick'.*rename/.test(l))assert.ok(l.includes('dblRename()'),l.slice(0,120));
});
test('Help: the page and the Markdown copy say the same things',()=>{
  const run=app();let html='';
  run('f=>{const o=openModal;openModal=(h,x)=>{f(h);return o(h,x);};}')(h=>{html=h;});run('innerWidth=1200;showHelp()');
  const md=run('helpMd()'),heads=[...md.matchAll(/^## (.+)$/gm)].map(m=>m[1]),got=re=>[...html.matchAll(re)].map(m=>m[1]);
  assert.ok(heads.length>=8);assert.deepEqual(got(/<h2>(.+?)<\/h2>/g),heads);assert.deepEqual(got(/<button data-go="\w+">(.+?)<\/button>/g),heads);
  assert.deepEqual(got(/<h3>(.+?)<\/h3>/g),[...md.matchAll(/^### (.+)$/gm)].map(m=>m[1]));
  for(const p of ['auto','ask'])assert.ok(md.includes(run('k=>IB_PROMPTS[k]')(p)));
  assert.ok(!/undefined|github|airtable|\*\*/i.test(html));assert.ok(!/undefined|github|airtable/i.test(md));
  run('showKeys()');assert.match(html,/Keyboard shortcuts/);assert.ok(!html.includes('m-doc')&&!md.includes('shortcuts'));
});
test('on a phone, the message from Mable opens in a window',()=>{
  const run=app();const n=run('w=>{let c=0;const o=openModal;openModal=(h,x)=>{c+=h.includes("Work with Grok")?1:0;return o(h,x);};innerWidth=w;ibSelect("note:grok-setup");openModal=o;return c;}');
  assert.equal(n(375),1);assert.equal(n(1200),0);
});
test('no two functions share a name',()=>{
  const seen=new Map(),twice=[];for(const f of files)for(const m of fs.readFileSync(root+'/'+f,'utf8').matchAll(/^(?:async )?function (\w+)/gm)){if(seen.has(m[1]))twice.push(m[1]);seen.set(m[1],f);}
  assert.deepEqual(twice,[]);
});
test('every icon used exists in the icon set',()=>{
  const names=new Set([...src.matchAll(/setupHTML\('([\w-]+)'/g)].map(m=>m[1]));for(const n of names)assert.ok(!['calendar-blank','chart-bar-horizontal'].includes(n),n);
  assert.ok(!/class="ph /.test(fs.readFileSync(root+'/hosts/grok/index.html','utf8')));
});

test('the workspace opens without a personal key screen',()=>{
  const html=fs.readFileSync(root+'/hosts/grok/index.html','utf8');
  assert.ok(!html.includes('id="access"')&&!html.includes('Access key')&&!html.includes('Sign in to Mable'));
  assert.ok(!/\blogin\b/.test(src)&&!fs.readFileSync(root+'/hosts/grok/js/z-boot.js','utf8').includes('#access'));
});
test('Grok bot has full access, including delete, across workspace collections',async()=>{
  const {write}=await import('../server/store.mjs');
  const bot={id:'grok',role:'bot'};
  const pool={connect:async()=>{throw Object.assign(new Error('reached database'),{reached:true});}};
  for(const path of ['meta/basBot','tables/tblBot','views/viwBot','records/recBot','comments/cmtBot','history/recBot','jobs/recBot']){
    await assert.rejects(async()=>write(pool,bot,{path,op:'delete',ifVersion:'1'}),e=>e.reached);
    await assert.rejects(async()=>write(pool,bot,{path,op:'set',ifVersion:'0',body:{name:'Bot'}}),e=>e.reached);
    await assert.rejects(async()=>write(pool,bot,{path,op:'update',ifVersion:'1',body:{name:'Bot updated'}}),e=>e.reached);
  }
  await assert.rejects(async()=>write(pool,bot,{path:'data/users/grok/inbox',op:'set',ifVersion:'0',body:{read:{}}}),e=>e.reached);
  const {AGENT_GUIDE:guide}=await import('../server/guide.mjs');
  assert.match(guide,/full read, create, update, and delete access/);
  assert.match(guide,/You may create, update, and delete bases/);
  assert.match(guide,/You may create, update, and delete tables/);
  assert.match(guide,/You may create, update, and delete views/);
  assert.match(guide,/You may create, update, and delete records/);
  assert.match(guide,/"delete" to remove a document/);
  assert.doesNotMatch(guide,/does not grant the bot deletion/);
  assert.doesNotMatch(guide,/schema or view editing/);
});
test('the Grok avatar uses the geometric mark',()=>{
  const mark=fs.readFileSync(root+'/hosts/grok/js/0-host.js','utf8');
  assert.match(mark,/const AGENT_MARK='<svg viewBox="0 0 1024 1024"/);
  assert.ok(mark.includes('fill="#fff"')&&!mark.includes('stroke-width="2"'));
  const help=fs.readFileSync(root+'/hosts/grok/js/0-host.js','utf8')+fs.readFileSync(root+'/src/js/q-jobs.js','utf8');
  assert.ok(!/MABLE_MEMBERS|personal Mable key|personal access key|Sign in to Mable/.test(help));
});
test('identity subjects become stable path-safe Mable ids',async()=>{
  const {mableIdFor,displayName}=await import('../server/people.mjs');
  assert.equal(mableIdFor('alice'),'alice');
  const hashed=mableIdFor('user:dev');
  assert.match(hashed,/^u[a-f0-9]{32}$/);
  assert.equal(mableIdFor('user:dev'),hashed);
  assert.equal(displayName({name:'  Ada  '}),'Ada');
  assert.equal(displayName({name:''}),'Member');
});
test('published hosting serves the built page without a root server file',()=>{
  assert.equal(fs.existsSync(root+'/server.mjs'),false);
  const host=JSON.parse(fs.readFileSync(root+'/vercel.json','utf8'));
  assert.equal(host.framework,null);
  assert.equal(host.outputDirectory,'public');
  assert.ok(fs.existsSync(root+'/api/session.js')&&fs.existsSync(root+'/server/http.mjs'));
});
let bad=0;
for(const [n,f] of tests){try{await f();console.log('ok   '+n);}catch(e){bad++;console.log('FAIL '+n+'\n     '+String(e.stack||e).split('\n').slice(0,4).join('\n     '));}}
console.log(`${tests.length-bad} of ${tests.length} passed`);process.exit(bad?1:0);
