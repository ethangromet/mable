// ===== ⌘K: search and commands =====
// One box to jump anywhere and do common things. When a record is in focus (the open record, selected rows, or the
// row or card under the pointer) it leads with actions on that record, built from its table's fields: assign,
// change status, set a field, add a checklist item and so on. An action ending in "…" turns the box into a list of
// choices. Without a record it offers recent records, places to go, things to create and the current view's tools.
const CMD={m:null,ctx:[],page:null,items:[],i:0};
const CMD_RECENT_KEY='tc-recent-recs';
function cmdRecent(){try{return JSON.parse(localStorage.getItem(CMD_RECENT_KEY)||'[]');}catch{return [];}}
function cmdNoteRecent(rid){try{localStorage.setItem(CMD_RECENT_KEY,JSON.stringify([rid,...cmdRecent().filter(x=>x!==rid)].slice(0,20)));}catch{}}
// a record opens over a view of its own table
function cmdOpenRecord(rid,then){
  const r=S.records.get(rid);if(!r)return;
  if(R.m&&R.rid===rid){then?.();return;}
  if(U.mw||curView()?.tableId!==r.t){const v=viewsOf(r.t)[0];if(v)go(v.id);}
  setTimeout(()=>{openRecord(rid);if(then)setTimeout(then,60);},0);
}
// how well a name matches: whole name, then start of the name, then start of a word, then anywhere
function cmdScore(name,q){
  const n=String(name||'').toLowerCase();if(!q)return 1;
  if(n===q)return 4;if(n.startsWith(q))return 3;
  const i=n.indexOf(q);if(i<0)return 0;return /[\s\-_/(]/.test(n[i-1])?2:1;
}
const cmdRank=(list,q,name)=>{q=String(q||'').trim().toLowerCase();return q?list.map(x=>[x,cmdScore(name(x),q)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).map(x=>x[0]):list;};
const cmdLater=fn=>()=>setTimeout(fn,0);

// ----- the record in focus -----
// the open record, else selected rows, else the row or card under the pointer, else the grid's active row
function cmdFocus(){
  if(R.m&&MODALS.at(-1)===R.m&&S.records.has(R.rid))return [R.rid];
  if(!U.mw&&U.sel.size)return [...U.sel].filter(id=>S.records.has(id));
  const hov=[...document.querySelectorAll(':hover')].reverse().find(e=>e.dataset?.r&&S.records.has(e.dataset.r));
  if(hov)return [hov.dataset.r];
  if(!U.mw&&U.active?.rid&&S.records.has(U.active.rid))return [U.active.rid];
  return [];
}
const cmdRecs=()=>CMD.ctx.map(id=>S.records.get(id)).filter(Boolean);
const cmdTable=()=>S.tables.get(cmdRecs()[0]?.t);
function cmdSet(fid,valueOf,label){const l=cmdRecs().map(r=>({rid:r.id,fid,value:valueOf(r)}));if(l.length)setCells(l,label);}
const cmdArr=v=>Array.isArray(v)?v:v?[v]:[];
// add an id to a list field, or take it away when every record already has it
function cmdToggleIn(f,id,label){
  const all=cmdRecs().every(r=>cmdArr(val(r,f)).includes(id)),one=!!f.options?.single;
  cmdSet(f.id,r=>{const a=cmdArr(val(r,f));return all?a.filter(x=>x!==id):one?[id]:[...a.filter(x=>x!==id),id];},label);
}
const cmdAssignee=t=>{const us=fieldsOf(t).filter(f=>f.type==='user');return us.find(f=>/assign|owner/i.test(f.name))||us[0]||null;};
const CMD_SET=new Set(['singleSelect','multipleSelect','date','link','user','checkbox']);
function cmdRecordActions(){
  const t=cmdTable(),recs=cmdRecs();if(!t||!recs.length)return [];
  if(!S.canWrite)return cmdReadOnly(recs);
  const one=recs.length===1?recs[0]:null,info=mwTableInfo(t),asg=cmdAssignee(t),a=[];
  if(asg){
    a.push({id:'assign',icon:'user-plus',label:'Assign to…',page:()=>cmdPeoplePage(asg)});
    if(ME&&!recs.every(r=>cmdArr(val(r,asg)).includes(ME)))a.push({id:'me',icon:'user-check',label:'Assign to me',fn:()=>cmdToggleIn(asg,ME,'Assign')});
    if(!recs.every(r=>cmdArr(val(r,asg)).includes(CLAUDE_ID)))a.push({lead:avatar(CLAUDE_ID,16),label:'Assign to Claude',fn:()=>cmdToggleIn(asg,CLAUDE_ID,'Assign to Claude')});
  }
  if(info.status)a.push({id:'status',icon:'circle-dot',label:`Change ${info.status.name}…`,page:()=>cmdSelectPage(info.status)});
  if(info.complete&&!recs.every(r=>mwIsDone(r,info)))a.push({icon:'circle-check',label:'Mark done',fn:()=>cmdSet(info.complete.f.id,()=>info.complete.v,'Mark done')});
  for(const f of fieldsOf(t)){
    if(f===asg||f===info.status||f.id===t.primaryFieldId||isComputed(f)||!CMD_SET.has(f.type))continue;
    if(f.type==='checkbox'){const on=recs.every(r=>val(r,f));a.push({icon:on?'square':'square-check',label:`${on?'Uncheck':'Check'} ${f.name}`,fn:()=>cmdSet(f.id,()=>!on,'Edit')});continue;}
    if(f.type==='link'&&!S.tables.get(f.options?.tableId))continue;
    a.push({icon:f.type==='date'?'calendar':f.type==='link'?'link':f.type==='user'?'users':'tag',label:f.type==='link'?`Add to ${f.name}…`:`Set ${f.name}…`,
      page:()=>f.type==='date'?cmdDatePage(f):f.type==='link'?cmdLinkPage(f):f.type==='user'?cmdPeoplePage(f):cmdSelectPage(f)});
  }
  a.push({icon:'list-checks',label:'Add checklist item…',page:()=>({title:'Checklist',input:'Type the item and press Enter',run:q=>{const s=q.trim();if(!s)return;for(const r of cmdRecs())clAdd(r.id,s);toast(recs.length>1?`Added to ${recs.length} checklists`:'Added to the checklist');}})});
  if(one){
    a.push({icon:'message-circle',label:'Comment…',fn:()=>cmdOpenRecord(one.id,()=>$('.cm-in',R.m?.el)?.focus())});
    if(!R.m||R.rid!==one.id)a.push({icon:'panel-right-open',label:'Open record',fn:()=>cmdOpenRecord(one.id)});
    a.push({lead:avatar(CLAUDE_ID,16),label:'Work on this in Claude',hint:'New chat',fn:()=>window.open(`https://claude.ai/new?q=${encodeURIComponent(jobPrompt(one))}`,'_blank','noopener')});
    a.push({icon:'link',label:'Copy link',fn:()=>copyRecordLink(one.id)});
    a.push({icon:'copy',label:'Duplicate',fn:()=>duplicateRecord(one.id)});
  }
  a.push({icon:'trash-2',label:recs.length>1?`Delete ${recs.length} records`:'Delete record',danger:1,fn:()=>deleteRecords(recs.map(r=>r.id))});
  return a;
}
function cmdReadOnly(recs){
  const one=recs.length===1?recs[0]:null;if(!one)return [];
  return [{icon:'panel-right-open',label:'Open record',fn:()=>cmdOpenRecord(one.id)},{icon:'link',label:'Copy link',fn:()=>copyRecordLink(one.id)}];
}
// ----- choice lists for "…" actions -----
function cmdSelectPage(f){
  const multi=f.type==='multipleSelect';
  return {title:f.name,build:q=>cmdRank(f.options?.choices||[],q,c=>c.name).map(c=>{
    const on=cmdRecs().every(r=>multi?cmdArr(val(r,f)).includes(c.id):val(r,f)===c.id);
    return {lead:pill(c),label:'',on,fn:()=>multi?cmdToggleIn(f,c.id,'Edit'):cmdSet(f.id,()=>on?null:c.id,'Edit')};
  })};
}
function cmdPeoplePage(f){
  const ids=new Set([...PEOPLE.keys()]);for(const r of recsOf(FTABLE.get(f.id)))for(const id of cmdArr(val(r,f)))ids.add(id);
  const ppl=[...ids].filter(id=>person(id)?.name).sort((a,b)=>(b===ME)-(a===ME)||(b===CLAUDE_ID)-(a===CLAUDE_ID)||cmpText(personName(a),personName(b)));
  return {title:f.name,build:q=>cmdRank(ppl,q,personName).map(id=>({lead:avatar(id,18),label:personName(id)+(id===ME?' (you)':''),on:cmdRecs().every(r=>cmdArr(val(r,f)).includes(id)),fn:()=>cmdToggleIn(f,id,id===CLAUDE_ID?'Assign to Claude':'Assign')}))};
}
function cmdLinkPage(f){
  const lt=S.tables.get(f.options.tableId);
  return {title:f.name,build:q=>cmdRank(recsOf(lt.id),q,r=>primaryText(r)).slice(0,40).map(x=>({icon:'file-text',label:primaryText(x)||'Untitled record',hint:lt.name,on:cmdRecs().every(r=>cmdArr(val(r,f)).includes(x.id)),fn:()=>cmdToggleIn(f,x.id,'Link')}))};
}
function cmdDatePage(f){
  const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return d;};
  const mon=(()=>{const d=new Date();d.setDate(d.getDate()+((8-d.getDay())%7||7));return d;})();
  const set=(d,l)=>({icon:'calendar',label:l,hint:d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'}),fn:()=>{const v=parseInput(ymd(d),f);cmdSet(f.id,()=>v,'Edit');}});
  return {title:f.name,input:'Type a date, or pick one',build:q=>{
    const out=[];const t=q.trim();
    if(t){const v=parseInput(t,f);if(v)out.push({icon:'calendar-check',label:`Set to ${disp({id:'_cmd',t:FTABLE.get(f.id),c:{[f.id]:v}},f)}`,fn:()=>cmdSet(f.id,()=>v,'Edit')});}
    const quick=[set(day(0),'Today'),set(day(1),'Tomorrow'),set(mon,'Next Monday'),set(day(7),'In a week'),{icon:'x',label:'Clear',fn:()=>cmdSet(f.id,()=>null,'Edit')}];
    return out.concat(cmdRank(quick,t,x=>x.label));
  }};
}

// ----- with no record in focus -----
function cmdGeneral(q){
  const out=[],w=S.canWrite,t=U.mw?null:curTable(),v=U.mw?null:curView(),tabs=U.baseId?tablesSorted():[];
  const create=[],goto=[],view=[],claude=[],app=[];
  if(w&&t)create.push({icon:'plus',label:`New record in ${t.name}`,kw:'add create row task',fn:()=>{const r=createRecord(t.id,{});if(r)openRecord(r.id,{focusPrimary:true});}});
  if(w)for(const x of tabs)if(x!==t)create.push({icon:'plus',label:`New record in ${x.name}`,kw:'add create row',more:1,fn:()=>{const v2=viewsOf(x.id)[0];if(v2)go(v2.id);setTimeout(()=>{const r=createRecord(x.id,{});if(r)openRecord(r.id,{focusPrimary:true});},0);}});
  if(w&&t)create.push({icon:'layout-grid',label:'New view…',kw:'add create grid kanban calendar timeline gallery',page:()=>({title:'New view',build:q2=>cmdRank(Object.entries(VT),q2,([,x])=>x.label).map(([k,x])=>({icon:x.icon,label:x.label,fn:()=>addView(t.id,k)}))})});
  if(w&&U.baseId)create.push({icon:'table-2',label:'New table',kw:'add create',fn:()=>promptDialog({title:'New table',value:'',placeholder:'Table name',ok:'Create table'}).then(n=>{if(n!=null)addTable(n.trim()||'Table');})});
  if(w)create.push({icon:'database',label:'New base',kw:'add create workspace',more:1,fn:newBase});
  if(U.baseId)goto.push({icon:'inbox',label:'Inbox',kw:'notifications',fn:goInbox},{icon:'circle-check',label:'My tasks',kw:'assigned me work',fn:goMyTasks});
  for(const x of tabs)goto.push({icon:'table-2',label:x.name,hint:'Table',more:1,fn:()=>{const v2=viewsOf(x.id)[0];if(v2)go(v2.id);}});
  goto.push({icon:'house',label:'All bases',kw:'home',fn:goHome});
  if(v)for(const [act,icon,l] of [['filter','funnel','Filter'],['sort','arrow-up-down','Sort'],['group','rows-3','Group'],['hide','eye-off','Hide fields']])
    if($(`#vbar-l [data-act=${act}]`))view.push({icon,label:`${l} this view`,kw:'view',fn:cmdLater(()=>$(`#vbar-l [data-act=${act}]`)?.click())});
  if(v)view.push({icon:'search',label:'Search this view',kw:'find',hint:MOD+'F',fn:cmdLater(()=>{$('.search')?.classList.add('open');$('#search-in')?.focus();})});
  if(MABLE_URL)claude.push({lead:avatar(CLAUDE_ID,16),label:'Open this base in Claude',kw:'claude chat ask',hint:'New chat',fn:()=>window.open(`https://claude.ai/new?q=${encodeURIComponent(`Open my Mable base at ${MABLE_URL}. First read agents/guide in its database, then help me with it.`)}`,'_blank','noopener')});
  for(const [k,l] of [['light','Light mode'],['dark','Dark mode'],['system','Match system appearance']])if(THEME!==k)app.push({icon:THEME_IC[k],label:l,kw:'theme appearance',fn:()=>setTheme(k)});
  app.push({icon:'keyboard',label:'Keyboard shortcuts',kw:'help keys',hint:'?',fn:showHelp});
  const sec=(head,list,n)=>{if(list.length)out.push({head},...list.slice(0,n));};
  if(!q){
    // nothing typed: recent records, the main places, and the commonest things to create; the rest appear as you type
    const tids=new Set(tabs.map(x=>x.id));const tname=id=>S.tables.get(id)?.name||'';
    sec('Recent',cmdRecent().map(id=>S.records.get(id)).filter(r=>r&&tids.has(r.t)&&!(R.m&&r.id===R.rid)).map(r=>cmdRecItem(r,tname)),4);
    sec('Create',create.filter(x=>!x.more),3);
    sec('Go to',goto.filter(x=>!x.more),3);
    sec('This view',view,5);
    sec('Claude',claude,1);
    return out;
  }
  const by=l=>cmdRank(l,q,x=>x.label+' '+(x.kw||''));
  sec('Create',by(create),4);sec('Go to',by(goto),4);sec('This view',by(view),4);sec('Claude',by(claude),1);sec('Settings',by(app),3);
  return out;
}
const cmdRecItem=(r,tname)=>({icon:'file-text',label:primaryText(r)||'Untitled record',hint:tname(r.t),fn:()=>cmdOpenRecord(r.id)});
// records, views and bases that match what's typed
function cmdSearch(q){
  const out=[],tabs=U.baseId?tablesSorted():[],tname=id=>S.tables.get(id)?.name||'';
  const sec=(head,list,n)=>{if(list.length)out.push({head},...list.slice(0,n));};
  sec('Records',cmdRank(tabs.flatMap(t=>recsOf(t.id)),q,r=>primaryText(r)).map(r=>cmdRecItem(r,tname)),8);
  sec('Views',cmdRank(tabs.flatMap(t=>viewsOf(t.id)),q,v=>v.name+' '+tname(v.tableId)).map(v=>({icon:VT[v.type]?.icon||'sheet',label:v.name,hint:tname(v.tableId),fn:()=>go(v.id)})),5);
  sec('Bases',cmdRank(basesSorted().filter(b=>b.id!==U.baseId),q,b=>b.name||'Untitled base').map(b=>({icon:'database',label:b.name||'Untitled base',hint:'Base',fn:()=>openBase(b.id)})),4);
  return out;
}
function cmdBuild(raw){
  const q=raw.trim().toLowerCase();
  if(CMD.page)return CMD.page.build?CMD.page.build(raw):[];
  const out=[];
  if(CMD.ctx.length){
    const acts=cmdRank(cmdRecordActions(),q,x=>x.label);
    if(acts.length)out.push({head:CMD.ctx.length>1?`${CMD.ctx.length} records`:'This record'},...acts);
    if(!q)return out;
  }
  const gen=cmdGeneral(q);if(!q)return out.concat(gen);
  // typing the start of a command ("new", "dark") puts commands first; otherwise matching records lead
  const cmdFirst=gen.some(x=>!x.head&&String(x.label||'').toLowerCase().startsWith(q));
  return cmdFirst?out.concat(gen,cmdSearch(q)):out.concat(cmdSearch(q),gen);
}

// ----- drawing and keys -----
function cmdChip(){
  if(CMD.page)return `<span class="cmd-chip">${esc(CMD.page.title)}</span>`;
  if(!CMD.ctx.length)return '';
  const l=CMD.ctx.length>1?`${CMD.ctx.length} records`:primaryText(S.records.get(CMD.ctx[0]))||'Untitled record';
  return `<span class="cmd-chip">${ic('file-text')}<span class="cmd-chip-l">${esc(l)}</span><button data-act="cmd-unctx" aria-label="Clear the record" title="Clear">${ic('x')}</button></span>`;
}
function cmdPaint(){
  const m=CMD.m;if(!m)return;const inp=$('.cmd-in',m.el),q=inp.value;
  setHTML($('.cmd-ctx',m.el),cmdChip());
  inp.placeholder=CMD.page?(CMD.page.input||`Find ${CMD.page.title.toLowerCase()}…`):CMD.ctx.length?'Type a command or search…':'Search or jump to…';
  CMD.items=cmdBuild(q);
  // a text entry page (like a checklist item) is one action: Enter adds what's typed
  if(CMD.page?.run){const run=CMD.page.run;CMD.items=q.trim()?[{icon:'plus',label:`Add “${q.trim()}”`,fn:()=>run(q)}]:[];}
  const picks=CMD.items.filter(x=>!x.head);CMD.i=Math.min(CMD.i,Math.max(0,picks.length-1));
  let n=-1;
  setHTML($('.cmd-list',m.el),picks.length?CMD.items.map(x=>{
    if(x.head)return `<div class="cmd-h">${esc(x.head)}</div>`;n++;
    return `<div class="cmd-it${n===CMD.i?' on':''}${x.danger?' danger':''}" data-n="${n}" role="option" aria-selected="${n===CMD.i}">${x.lead?`<span class="cmd-lead">${x.lead}</span>`:ic(x.icon)}<span class="cmd-l">${esc(x.label||'')}</span>${x.hint?`<span class="cmd-hint">${esc(x.hint)}</span>`:''}${x.on?ic('check','cmd-on'):''}${x.page?ic('chevron-right','cmd-more'):''}</div>`;
  }).join(''):`<div class="cmd-none">${CMD.page?.run?'Type the item, then press Enter':q.trim()?`Nothing matches “${esc(q.trim())}”`:'Nothing here yet'}</div>`);
  $('.cmd-it.on',m.el)?.scrollIntoView({block:'nearest'});
}
function cmdRun(n){
  const x=CMD.items.filter(x=>!x.head)[n];if(!x)return;
  if(x.page){CMD.page=x.page();CMD.i=0;const inp=$('.cmd-in',CMD.m.el);inp.value='';cmdPaint();inp.focus();return;}
  closeModal(CMD.m);x.fn();
}
function cmdBack(){
  if(CMD.page){CMD.page=null;CMD.i=0;cmdPaint();return true;}
  if(CMD.ctx.length){CMD.ctx=[];CMD.i=0;cmdPaint();return true;}
  return false;
}
function openPalette(opt){
  if(CMD.m){closeModal(CMD.m);return;}
  CMD.ctx=opt?.ctx||cmdFocus();CMD.page=opt?.page||null;CMD.i=0;
  closePop();
  const m=openModal(`<div class="cmd"><div class="cmd-ctx"></div><div class="cmd-top">${ic('search')}<input class="cmd-in" aria-label="Search records, views and commands" spellcheck="false" autocomplete="off"><span class="kbd">esc</span></div><div class="cmd-list" role="listbox"></div></div>`,{cls:'m-cmd',onClose:()=>{CMD.m=null;CMD.page=null;}});
  m.wrap.classList.add('cmd-wrap');CMD.m=m;cmdPaint();
  const inp=$('.cmd-in',m.el);setTimeout(()=>inp.focus(),0);
  inp.addEventListener('input',()=>{CMD.i=0;cmdPaint();});
  inp.addEventListener('keydown',e=>{
    const n=CMD.items.filter(x=>!x.head).length;
    if(e.key==='ArrowDown'||(e.ctrlKey&&e.key==='n')){e.preventDefault();CMD.i=n?(CMD.i+1)%n:0;cmdPaint();}
    else if(e.key==='ArrowUp'||(e.ctrlKey&&e.key==='p')){e.preventDefault();CMD.i=n?(CMD.i-1+n)%n:0;cmdPaint();}
    else if(e.key==='Enter'&&!e.isComposing){e.preventDefault();cmdRun(CMD.i);}
    // Backspace in an empty box steps back: out of a choice list, then off the record
    else if(e.key==='Backspace'&&!inp.value&&cmdBack())e.preventDefault();
    // Esc in a choice list goes back instead of closing
    else if(e.key==='Escape'&&CMD.page){e.preventDefault();e.stopPropagation();inp.value='';cmdBack();}
  });
  m.el.addEventListener('click',e=>{if(e.target.closest('[data-act=cmd-unctx]')){CMD.ctx=[];CMD.i=0;cmdPaint();inp.focus();}});
  const list=$('.cmd-list',m.el);
  list.addEventListener('pointermove',e=>{const it=e.target.closest('.cmd-it');if(it&&+it.dataset.n!==CMD.i){CMD.i=+it.dataset.n;for(const x of $$('.cmd-it',list))x.classList.toggle('on',x===it);}});
  list.addEventListener('click',e=>{const it=e.target.closest('.cmd-it');if(it)cmdRun(+it.dataset.n);});
}

