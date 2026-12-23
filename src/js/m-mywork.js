// ===== My tasks: everything assigned to you, across every base =====
// Pinned at the top of the sidebar in every base and opened in the main panel (U.mw).
// Mable doesn't know which table holds tasks, so it reads the shape of each table:
// a record is yours when any User field includes you; its due date is a date field named like "Due"
// (or the table's only date field); it's done when a select option is named like "Done" or a "Done" checkbox is ticked.
const DONE_RE=/^(done|complete|completed|closed|shipped|resolved|finished|cancell?ed|won.?t do)$/i;
const DUE_RE=/due|deadline|end|finish/i;
const MW={tab:'todo',collapsed:new Set(),list:[]};
const MW_SECTIONS=[['today','Today'],['overdue','Overdue'],['next','Next'],['none','Unscheduled']];
// ----- who and what -----
const isDoneName=n=>DONE_RE.test(String(n||'').trim());
// an option marked "Counts as done" (or unmarked, with a name like Done) means the task is done
const isDoneChoice=c=>!!c&&(c.done!=null?!!c.done:isDoneName(c.name));
function mwTableInfo(t){
  const fs=fieldsOf(t),dates=fs.filter(f=>f.type==='date'),selects=fs.filter(f=>f.type==='singleSelect');
  const status=selects.find(f=>/status|stage|state/i.test(f.name))||selects[0]||null;
  const doneBox=fs.find(f=>f.type==='checkbox'&&/done|complete/i.test(f.name))||null;
  // how to mark a task done (and undo it): the status's "Done" option, else a Done checkbox
  const sel=[status,...selects].find(f=>f&&(f.options?.choices||[]).some(isDoneChoice));
  let complete=null,reopen=null;
  if(sel){const ch=sel.options.choices;const d=ch.find(c=>c.done===true)||ch.find(c=>isDoneChoice(c)&&/^done$/i.test(c.name.trim()))||ch.find(isDoneChoice);complete={f:sel,v:d.id};const o=ch.find(c=>!isDoneChoice(c));reopen=o?{f:sel,v:o.id}:{f:sel,v:null};}
  else if(doneBox){complete={f:doneBox,v:true};reopen={f:doneBox,v:false};}
  return {users:fs.filter(f=>f.type==='user'),selects,status,doneBox,complete,reopen,due:dates.find(f=>DUE_RE.test(f.name))||(dates.length===1?dates[0]:null)};
}
function mwIsDone(r,info){
  if(info.doneBox&&val(r,info.doneBox))return true;
  return info.selects.some(f=>isDoneChoice(choiceOf(f,val(r,f))));
}
function myAssigned(){
  const out=[];if(!ME)return out;
  for(const t of S.tables.values()){
    if(!S.meta.has(baseOf(t)))continue;
    const info=mwTableInfo(t);if(!info.users.length)continue;
    for(const r of recsOf(t.id)){
      if(!info.users.some(f=>{const v=val(r,f);return Array.isArray(v)?v.includes(ME):v===ME;}))continue;
      out.push({r,t,info,d:info.due?parseDate(val(r,info.due)):null,done:mwIsDone(r,info)});
    }
  }
  return out;
}
function mwSection(it){
  if(!it.d)return 'none';const t=today(),day=sod(it.d);
  return day<t?'overdue':+day===+t?'today':'next';
}
// short dates: "Today", "Tomorrow", "Dec 15", with the year only when it isn't this year
function mwDate(d){
  const t=today(),day=sod(d);if(+day===+t)return 'Today';if(+day===+addDays(t,1))return 'Tomorrow';if(+day===+addDays(t,-1))return 'Yesterday';
  return d.toLocaleDateString('en-US',{month:'short',day:'numeric',...(d.getFullYear()!==t.getFullYear()?{year:'numeric'}:{})});
}
// ----- drawing -----
const mwWhere=t=>{const b=S.meta.get(baseOf(t));return `<span class="mt-where"><span class="mt-dot" style="background:${BASE_HEX[b?.color]||BASE_HEX.blue}"></span><span>${esc(b?.name||'Untitled base')}</span><span class="mt-sep">/</span><span>${esc(t.name)}</span></span>`;};
function mtRow(it,sec){
  const {r,t,info}=it;const can=S.canWrite&&(it.done?info.reopen:info.complete);
  const st=info.status?cellHTML(r,info.status,'card'):'';
  const f=info.due;const late=sec==='overdue';
  const due=f?`<span class="mt-due${late?' late':''}${it.d?'':' empty'}" data-mact="date" role="button" tabindex="-1" title="${it.d?'Change date':'Set date'}">${it.d?esc(mwDate(it.d)):ic('calendar-plus')}${S.canWrite?`<input class="mt-date-in" type="${f.options?.includeTime?'datetime-local':'date'}" value="${esc(editString(r,f))}" tabindex="-1" aria-label="${esc(f.name)}">`:''}</span>`:'<span class="mt-due"></span>';
  return `<div class="mt-row${it.done?' is-done':''}" data-r="${esc(r.id)}" role="button" tabindex="0"><button class="mt-ck" data-mact="done" ${can?'':'disabled'} aria-label="${it.done?'Mark not done':'Mark done'}" title="${can?(it.done?'Mark not done':'Mark done'):'This table has no Done status'}">${ic('check')}</button><span class="mt-name">${esc(primaryText(r))}</span>${st?`<span class="mt-st">${st}</span>`:''}<span class="mt-sp"></span>${mwWhere(t)}${due}</div>`;
}
function renderMyTasks(){
  const el=$('#view');VIEW_KEY=null;el.className='view v-mytasks';
  if(!S.loaded){setHTML(el,`<div class="loading"><div class="spin"></div><div>Opening…</div></div>`);return;}
  if(!ME){MW.list=[];setHTML(el,`<div class="empty">${ic('circle-check','ic-big')}<h2>My tasks</h2><p>Open this base in ${AGENT_PLACE} to see everything assigned to you.</p></div>`);return;}
  const all=myAssigned(),todo=all.filter(i=>!i.done),done=all.filter(i=>i.done);
  const tabs=`<div class="mt-tabs" role="tablist"><button class="mt-tab${MW.tab==='todo'?' on':''}" data-mact="tab" data-tab="todo" role="tab">To do<span class="mt-n">${todo.length}</span></button><button class="mt-tab${MW.tab==='done'?' on':''}" data-mact="tab" data-tab="done" role="tab">Done<span class="mt-n">${done.length}</span></button></div>`;
  const byDate=(a,b)=>((a.d?.getTime()??Infinity)-(b.d?.getTime()??Infinity))||cmpText(primaryText(a.r),primaryText(b.r));
  let body='';MW.list=[];
  if(MW.tab==='todo'){
    if(!all.length)body=`<div class="mt-blank">${ic('circle-check')}<div><b>Nothing assigned to you</b><span>Records show up here when you’re added to a User field in any base.</span></div></div>`;
    else body=MW_SECTIONS.map(([k,l])=>{
      const its=todo.filter(i=>mwSection(i)===k).sort(byDate);const shut=MW.collapsed.has(k);
      if(!shut)for(const it of its)MW.list.push(it.r.id);
      return `<section class="mt-sec mt-sec-${k}"><button class="mt-sh" data-mact="toggle" data-sec="${k}" aria-expanded="${!shut}">${ic(shut?'chevron-right':'chevron-down')}<span class="mt-sl">${l}</span><span class="mt-n">${its.length}</span></button>${shut?'':its.length?`<div class="mt-list">${its.map(it=>mtRow(it,k)).join('')}</div>`:''}</section>`;
    }).join('');
  }else{
    const its=done.slice().sort((a,b)=>-byDate(a,b));MW.list=its.map(i=>i.r.id);
    body=its.length?`<div class="mt-list">${its.map(it=>mtRow(it,'done')).join('')}</div>`:`<div class="mt-blank">${ic('circle-check')}<div><b>Nothing done yet</b><span>Tasks you finish show up here.</span></div></div>`;
  }
  setHTML(el,`<div class="mt"><div class="mt-in">${tabs}${body}</div></div>`);
}
function renderMyTasksBar(){
  setHTML($('#vbar-l'),`<button class="tb tb-ic${U.side?' on':''}" data-act="toggle-side" aria-label="Views sidebar" title="Views sidebar">${ic('list')}</button><span class="tb tb-view mt-title"><span class="vt-ic">${ic('circle-check')}</span><span class="tb-vn">My tasks</span></span>`);
  setHTML($('#selbar'),'');
}
function myTasksSideItem(){
  return `<button class="side-v side-mt${U.mw==='tasks'?' on':''}" data-act="mytasks"><span class="vt-ic">${ic('circle-check')}</span><span class="side-vn">My tasks</span></button>`;
}
function goMyTasks(){
  if(!U.baseId&&!basesSorted().length)return;
  U.home=false;U.mw='tasks';U.viewId=null;U.active=null;U.sel.clear();U.search='';closePop();setHash('mywork');
  if(innerWidth<=900)U.side=false;scheduleRender();
}
// ----- actions -----
function mtToggleDone(row){
  const rid=row.dataset.r,r=S.records.get(rid);if(!r||!S.canWrite)return;
  const info=mwTableInfo(S.tables.get(r.t));const done=mwIsDone(r,info);const to=done?info.reopen:info.complete;if(!to)return;
  const write=()=>{txLabel(done?'reopen task':'complete task');setCell(rid,to.f.id,to.v);};
  // a finished task ticks and fades out before it leaves the list
  if(done)write();else{row.classList.add('completing');setTimeout(write,420);}
}
{
  $('#side').addEventListener('click',e=>{if(e.target.closest('[data-act=mytasks]'))goMyTasks();});
  const view=$('#view');
  view.addEventListener('click',e=>{
    if(U.mw!=='tasks')return;
    const a=e.target.closest('[data-mact]');
    switch(a?.dataset.mact){
      case 'tab':MW.tab=a.dataset.tab;scheduleRender();return;
      case 'toggle':{const k=a.dataset.sec;MW.collapsed.has(k)?MW.collapsed.delete(k):MW.collapsed.add(k);scheduleRender();return;}
      case 'done':e.stopPropagation();mtToggleDone(a.closest('.mt-row'));return;
      case 'date':{e.stopPropagation();if(e.target.matches('.mt-date-in'))return;const inp=$('.mt-date-in',a);if(!inp)return;try{inp.showPicker();}catch{inp.focus();}return;}
    }
    if(e.target.closest('.mt-date-in'))return;
    const row=e.target.closest('.mt-row');if(row)openRecord(row.dataset.r,{list:MW.list});
  });
  view.addEventListener('change',e=>{
    if(U.mw!=='tasks'||!e.target.matches('.mt-date-in'))return;
    const rid=e.target.closest('.mt-row')?.dataset.r,r=S.records.get(rid);if(!r)return;
    const f=mwTableInfo(S.tables.get(r.t)).due;if(!f)return;
    const nv=e.target.value?parseInput(e.target.value,f):null;if(nv!==undefined)setCell(rid,f.id,nv);
  });
  view.addEventListener('keydown',e=>{if(U.mw==='tasks'&&e.key==='Enter'&&e.target.matches('.mt-row')){e.preventDefault();openRecord(e.target.dataset.r,{list:MW.list});}});
}
