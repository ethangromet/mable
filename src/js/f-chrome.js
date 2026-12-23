// ===== App chrome: header, table tabs, views sidebar, view toolbar =====
const VIEWS={};
let RQ=false;
function scheduleRender(){if(RQ)return;RQ=true;requestAnimationFrame(()=>{RQ=false;try{renderAll();}catch(e){console.error(e);}});}
function setHTML(el,html){if(el&&el._h!==html){el._h=html;el.innerHTML=html;}}
// per-device memory: when each base was last opened, and the last view used in each base
function recall(key){try{return JSON.parse(localStorage.getItem(key)||'{}')||{};}catch{return {};}}
function remember(key,id,v){const m=recall(key);m[id]=v;try{localStorage.setItem(key,JSON.stringify(m));}catch{}}
// open a record from a #view/record link, with the view's records for the up/down arrows
function openLinkedRecord(rid){let list=null;try{const v=S.views.get(U.viewId);if(v&&S.records.get(rid)?.t===v.tableId)list=visibleOrder();}catch(e){console.warn(e);}openRecord(rid,{list:list&&list.includes(rid)?list:null});}
function setHash(h){try{if(location.hash.slice(1)!==h)history.replaceState(null,'','#'+h);}catch{}}
let LAST_BASE=null,LAST_PLACE=null;
// where this device left off: 'home', 'inbox', 'mywork' or a view id. A new window with no address opens there,
// and someone new to this copy starts on Home
const placeNow=()=>U.home?'home':U.mw?(U.mw==='tasks'?'mywork':U.mw):U.viewId;
function ensureRoute(){
  routeTo();
  const p=S.loaded&&S.meta.size?placeNow():null;
  if(p&&p!==LAST_PLACE){LAST_PLACE=p;remember('tc-place','at',p);}
}
function routeTo(){
  let [h,hr]=decodeURIComponent(location.hash.slice(1)).split('/');
  if(!h&&!LAST_PLACE&&!U.home&&!U.mw&&!U.viewId&&!U.baseId)h=recall('tc-place').at||(Object.keys(recall('tc-opened')).length?'':'home');
  if(!U.home&&!U.viewId&&h==='home')U.home=true;
  if(!U.home&&!U.viewId&&(h==='mywork'||h==='inbox'))U.mw=h==='mywork'?'tasks':h;
  // a record in the address on first load opens once; later the hash only follows records opened in the app
  if(S.loaded&&!U.recRouted){U.recRouted=true;if(hr&&S.records.has(hr)&&R.rid!==hr)setTimeout(()=>openLinkedRecord(hr),0);}
  if(U.home){U.baseId=null;U.tableId=null;U.viewId=null;return;}
  if(U.viewId&&S.views.has(U.viewId)){const v=S.views.get(U.viewId);U.tableId=v.tableId;U.baseId=baseOf(S.tables.get(v.tableId));}
  else if(h&&S.views.has(h)){U.viewId=h;U.tableId=S.views.get(h).tableId;U.baseId=baseOf(S.tables.get(U.tableId));}
  else{
    if(!U.baseId||!S.meta.has(U.baseId)){
      if(!S.loaded)return;
      // open the base used last on this device, else the first one; with no bases at all, show Home
      const op=recall('tc-opened');const bs=basesSorted();
      U.baseId=(bs.slice().sort((a,b)=>(op[b.id]||0)-(op[a.id]||0))[0]||bs[0])?.id||null;
      if(!U.baseId){U.home=true;return;}
    }
    const lv=S.views.get(recall('tc-lastview')[U.baseId]),here=id=>{const t=S.tables.get(id);return t&&baseOf(t)===U.baseId?t:null;};
    const t=here(U.tableId)||here(lv?.tableId)||tablesSorted()[0];
    if(!t){U.tableId=null;U.viewId=null;}
    else{U.tableId=t.id;U.viewId=(lv?.tableId===t.id?lv.id:null)||viewsOf(t.id)[0]?.id||('_tmp'+t.id);}
    if(U.mw)U.viewId=null;
  }
  if(U.baseId!==LAST_BASE){LAST_BASE=U.baseId;if(U.baseId)remember('tc-opened',U.baseId,Date.now());}
}
function goHome(){U.home=true;U.mw=false;U.viewId=null;U.tableId=null;U.active=null;U.sel.clear();closePop();setHash('home');scheduleRender();}
function openBase(bid){
  if(!S.meta.has(bid))return;U.home=false;U.mw=false;U.baseId=bid;U.tableId=null;U.viewId=null;
  const last=recall('tc-lastview')[bid];const lv=last&&S.views.get(last);
  if(lv&&baseOf(S.tables.get(lv.tableId))===bid){go(last);return;}
  const t=tablesSorted()[0];const v=t&&viewsOf(t.id)[0];
  if(v)go(v.id);else{setHash('');scheduleRender();}
}
function renderAll(){
  ensureRoute();
  const home=U.home;document.body.classList.toggle('at-home',home);document.body.classList.toggle('at-mw',!home&&!!U.mw);
  document.documentElement.style.setProperty('--base',home?BASE_HEX.blue:(BASE_HEX[curBase().color]||BASE_HEX.blue));
  document.title=home?'Home · '+BRAND:U.mw?({inbox:'Inbox',agents:AGENT_NAME}[U.mw]||'My tasks')+' · '+BRAND:(curBase().name||BRAND)+(curTable()?' · '+curTable().name:'');
  renderTop();
  if(home)renderHome();else{renderTabs();renderSide();renderBar();if(U.mw==='inbox')renderInbox();else if(U.mw)renderMyTasks();else renderView();}
  for(const m of MODALS)m.refresh?.();
  POP?.refresh?.();
}
// ----- appearance: system / light / dark, remembered on this device when storage is available -----
const THEME_IC={system:'sun-moon',light:'sun',dark:'moon'};
// light unless this browser picked something else in Appearance
let THEME=(()=>{try{const t=localStorage.getItem('tc-theme');return THEME_IC[t]?t:'light';}catch{return 'light';}})();
function applyTheme(){const r=document.documentElement;if(THEME==='system')delete r.dataset.theme;else r.dataset.theme=THEME;}
function setTheme(t){THEME=t;try{localStorage.setItem('tc-theme',t);}catch{}applyTheme();scheduleRender();VIEWS.grid?.repaint?.();}
function themeMenu(anchor){
  openMenu(anchor,[{head:'Appearance'},...[['system','System'],['light','Light'],['dark','Dark']].map(([k,l])=>({icon:THEME_IC[k],label:l,checked:THEME===k,fn:()=>setTheme(k)}))],{align:'right'});
}
applyTheme();
function sizeRen(inp){inp.style.width=`calc(${Math.max(inp.value.length,4)}ch + 22px)`;}
function renderTop(){
  setHTML($('#top'),`${U.home?`<span class="lockup">${lockupSVG()}</span>`:`<button class="base-ic" data-act="home" aria-label="All bases" title="All bases">${logoSVG()}</button>${U.renamingBase===U.baseId?`<input class="base-ren" value="${esc(curBase().name||'Untitled base')}" aria-label="Base name" maxlength="80" spellcheck="false">`:`<button class="base-name" data-act="base-menu" title="Double-click to rename"><span>${esc(curBase().name||'Untitled base')}</span>${ic('chevron-down')}</button>`}`}
  <div class="top-sp"></div>${U.home?'':`<button class="top-find" data-act="cmd" title="Search and commands (${MOD}K)">${ic('search')}<span>Search</span><span class="top-kbd">${MOD}K</span></button>`}<button class="sync" id="sync" data-act="sync" disabled></button>
  ${HOST==='chatgpt'?memberButton():''}
  <button class="top-btn" data-act="undo" title="Undo (${MOD}Z)" aria-label="Undo">${ic('undo-2')}</button>
  <button class="top-btn" data-act="redo" title="Redo (${MOD}⇧Z)" aria-label="Redo">${ic('redo-2')}</button>
  <button class="top-btn" data-act="theme" title="Appearance" aria-label="Appearance">${ic(THEME_IC[THEME])}</button>
  <button class="top-btn top-keys" data-act="keys" title="Keyboard shortcuts" aria-label="Keyboard shortcuts">${ic('keyboard')}</button>
  <button class="top-btn" data-act="help" title="Help" aria-label="Help">${ic('book-open')}</button>`);
  setSync();
  const ren=$('#top .base-ren');if(ren&&!ren._f){ren._f=true;sizeRen(ren);ren.focus();ren.select();}
}
function renderTabs(){
  setHTML($('#tabs'),`<div class="tabs-in">${tablesSorted().map(t=>U.renamingTable===t.id?`<div class="tab${t.id===U.tableId?' on':''}" data-tid="${esc(t.id)}"><input class="tab-ren" value="${esc(t.name)}" aria-label="Table name" maxlength="80" spellcheck="false"></div>`:`<button class="tab${t.id===U.tableId&&!U.mw?' on':''}" data-tid="${esc(t.id)}"><span>${esc(t.name)}</span>${t.id===U.tableId&&!U.mw?`<span class="tab-caret" data-act="table-menu" role="button" aria-label="Table options">${ic('chevron-down')}</span>`:''}</button>`).join('')}${S.canWrite&&S.loaded?`<button class="tab-add" data-act="add-table">${ic('plus')}<span>Add table</span></button>`:''}</div>`);
  const ren=$('#tabs .tab-ren');if(ren&&!ren._f){ren._f=true;sizeRen(ren);ren.focus();ren.select();}
}
function renderSide(){
  const el=$('#side');document.body.classList.toggle('side-open',!!U.side&&!!curTable());
  if(!el._built){el._built=true;el.innerHTML=`<div class="side-top"></div><div class="side-search">${ic('search')}<input id="viewq" placeholder="Find a view" aria-label="Find a view"></div><div class="side-list"></div>`;}
  const t=curTable();if(!t)return;
  const q=U.viewQ.trim().toLowerCase();
  const vs=viewsOf(t.id).filter(v=>!q||v.name.toLowerCase().includes(q));
  const cur=U.mw?null:curView();
  const list=(cur?.tmp?[cur]:[]).concat(vs);
  setHTML($('.side-list',el),list.map(v=>`<div class="side-v${v.id===U.viewId?' on':''}" data-vid="${esc(v.id)}" role="button" tabindex="0"><span class="vt-ic">${ic(VT[v.type]?.icon||'sheet')}</span>${U.renaming===v.id?`<input class="side-ren" value="${esc(v.name)}" aria-label="View name" data-vid="${esc(v.id)}">`:`<span class="side-vn">${esc(v.name)}</span>`}${S.canWrite&&!v.tmp?`<button class="side-vm" data-act="view-menu" aria-label="View options">${ic('ellipsis')}</button>`:''}${S.canWrite&&!v.tmp&&!q?`<span class="side-drag" title="Drag to reorder" aria-hidden="true">${ic('grip-vertical')}</span>`:''}</div>`).join('')||'<div class="side-empty">No views match</div>');
  setHTML($('.side-top',el),`${inboxSideItem()}${myTasksSideItem()}${S.canWrite?`<button class="side-new" data-act="create-view">${ic('plus')}<span>Create new…</span></button>`:''}`);
  const ren=$('.side-ren',el);if(ren&&!ren._f){ren._f=true;ren.focus();ren.select();}
}
function tbBtn(act,icon,label,cls=''){return `<button class="tb${cls?' on '+cls:''}" data-act="${act}">${ic(icon)}<span class="tb-l">${esc(label)}</span></button>`;}
function hideBtn(v,t){const n=(v.hidden||[]).filter(id=>FIELDS.get(id)&&FTABLE.get(id)===t.id&&id!==t.primaryFieldId).length;return tbBtn('hide','eye-off',n?`${n} hidden field${n>1?'s':''}`:'Hide fields',n?'f-hide':'');}
function filterBtn(v){const its=(v.filters?.items||[]).filter(i=>FIELDS.get(i.fieldId));const names=[...new Set(its.map(i=>FIELDS.get(i.fieldId).name))];return tbBtn('filter','funnel',its.length?(names.length===1?`Filtered by ${names[0]}`:`Filtered by ${names.length} fields`):'Filter',its.length?'f-filter':'');}
function groupBtn(v){const n=(v.groups||[]).filter(g=>FIELDS.get(g.fieldId)).length;return tbBtn('group','rows-3',n?`Grouped by ${n} field${n>1?'s':''}`:'Group',n?'f-group':'');}
// single-field grouping used by Timeline (groupField) and Kanban (kanbanField), shown where Grid shows Group
function oneGroupBtn(act,f,label,on){return tbBtn(act,'rows-3',f?`${on} ${f.name}`:label,f?'f-group':'');}
function sortBtn(v){const n=(v.sorts||[]).filter(g=>FIELDS.get(g.fieldId)).length;return tbBtn('sort','arrow-up-down',n?`Sorted by ${n} field${n>1?'s':''}`:'Sort',n?'f-sort':'');}
function colorBtn(v){const f=FIELDS.get(v.colorField);return tbBtn('color','paint-bucket',f?`Colored by ${f.name}`:'Color',f?'f-color':'');}
function renderBar(){
  if(U.mw){U.mw==='inbox'?renderInboxBar():renderMyTasksBar();return;}
  const v=curView(),t=curTable();
  if(!v||!t){setHTML($('#vbar-l'),'');setHTML($('#selbar'),'');return;}
  const vt=VT[v.type]||VT.grid;const tools=[];
  switch(v.type){
    case 'grid':tools.push(hideBtn(v,t),filterBtn(v),groupBtn(v),sortBtn(v),colorBtn(v),tbBtn('rowheight','unfold-vertical','Row height'));break;
    case 'kanban':tools.push(tbBtn('cards','sliders-horizontal','Customize cards'),filterBtn(v),oneGroupBtn('kbstack',FIELDS.get(v.kanbanField),'Stacked by','Stacked by'),sortBtn(v),colorBtn(v));break;
    case 'gallery':tools.push(tbBtn('cards','sliders-horizontal','Customize cards'),filterBtn(v),sortBtn(v),colorBtn(v));break;
    case 'calendar':tools.push(tbBtn('calset','calendar','Date settings'),filterBtn(v),colorBtn(v));break;
    case 'timeline':tools.push(tbBtn('tlset','sliders-horizontal','Timeline settings'),tbBtn('bars','eye-off','Customize bars'),filterBtn(v),oneGroupBtn('tlgroup',FIELDS.get(v.groupField),'Group','Grouped by'),sortBtn(v),colorBtn(v));break;
  }
  setHTML($('#vbar-l'),`<button class="tb tb-ic${U.side?' on':''}" data-act="toggle-side" aria-label="Views sidebar" title="Views sidebar">${ic('list')}</button><button class="tb tb-view" data-act="view-menu-bar"><span class="vt-ic">${ic(vt.icon)}</span><span class="tb-vn">${esc(v.name)}</span>${ic('chevron-down')}</button><span class="vb-sp"></span>${tools.join('')}`);
  const n=[...U.sel].filter(id=>S.records.has(id)).length;
  setHTML($('#selbar'),n?`<span>${n} selected</span>${S.canWrite?`<button class="danger" data-act="del-sel">Delete</button>`:''}<button data-act="clear-sel">Clear</button>`:'');
}
function ago(ts){if(!ts)return 'Not opened yet';const m=Math.round((Date.now()-ts)/60000);if(m<1)return 'Opened just now';if(m<60)return `Opened ${m} minute${m===1?'':'s'} ago`;const h=Math.round(m/60);if(h<24)return `Opened ${h} hour${h===1?'':'s'} ago`;const d=Math.round(h/24);return d<30?`Opened ${d} day${d===1?'':'s'} ago`:`Opened ${new Date(ts).toLocaleDateString()}`;}
const initials=n=>{const s=(n||'?').trim();return (s[0]||'?').toUpperCase()+(s[1]||'').toLowerCase();};
function renderHome(){
  const el=$('#home');
  if(S.loadFailed){setHTML(el,loadFailedHTML());return;}
  if(!S.loaded){setHTML(el,`<div class="loading"><div class="spin"></div><div>Opening…</div></div>`);return;}
  const op=recall('tc-opened');const bs=basesSorted().sort((a,b)=>(op[b.id]||0)-(op[a.id]||0)||(a.order??0)-(b.order??0));
  const list=recall('tc-home').layout==='list';
  const card=b=>`<div class="bcard" data-bid="${esc(b.id)}" role="button" tabindex="0"><span class="bcard-ic" style="background:${BASE_HEX[b.color]||BASE_HEX.blue}">${esc(initials(b.name))}</span><span class="bcard-t"><span class="bcard-n">${esc(b.name||'Untitled base')}</span><span class="bcard-s">${esc(ago(op[b.id]))}</span></span><button class="bcard-m" data-act="base-card-menu" aria-label="Base options">${ic('ellipsis')}</button></div>`;
  // a base marked template:true is a sample to copy; everything else is the person's own
  const sec=(title,items)=>items.length?`<section class="home-sec"><h2>${title}</h2><div class="${list?'home-list':'home-grid'}">${items.map(card).join('')}</div></section>`:'';
  const layBtn=(k,icon,label)=>`<button class="tb tb-ic${list===(k==='list')?' on':''}" data-act="home-layout" data-k="${k}" aria-label="${label}" title="${label}" aria-pressed="${list===(k==='list')}">${ic(icon)}</button>`;
  setHTML(el,`<div class="home-in"><div class="home-h"><h1>Home</h1>${bs.length?layBtn('list','list','List')+layBtn('grid','layout-grid','Grid'):''}</div>
  ${bs.length?`${sec('Your bases',bs.filter(b=>!b.template))}${sec('Templates',bs.filter(b=>b.template))}`
  :`<div class="empty">${logoSVG('tm-logo big')}<h2>No bases yet</h2><p>A base holds related tables, like a project tracker or a content calendar.${S.canWrite?' Use the + button to create one.':''}</p></div>`}</div>${S.canWrite?`<button class="home-fab" data-act="new-base" title="Create base" aria-label="Create base">${ic('plus')}</button>`:''}`);
}
let VIEW_KEY=null;
const loadFailedHTML=()=>`<div class="empty">${ic('cloud-off','ic-big')}<h2>This base couldn’t load</h2><p>Your data is safe. Reload to try again.</p></div>`;
function renderView(){
  const el=$('#view');
  if(S.loadFailed){VIEW_KEY=null;setHTML(el,loadFailedHTML());return;}
  if(!S.loaded&&!S.tables.size){VIEW_KEY=null;setHTML(el,`<div class="loading"><div class="spin"></div><div>Opening base…</div></div>`);return;}
  const t=curTable(),v=curView();
  if(!t||!v){VIEW_KEY=null;setHTML(el,`<div class="empty">${ic('table','ic-big')}<h2>This base has no tables yet</h2><p>Create a table to start adding records. You can also ask ${AGENT_NAME} to build one for you: it can read and write this base directly.</p>${S.canWrite?'<button class="btn base" data-act="add-table">'+ic('plus')+' Create a table</button>':''}</div>`);return;}
  const key=v.id+':'+v.type;
  if(key!==VIEW_KEY){VIEW_KEY=key;el._h=null;el.innerHTML='';el.className='view v-'+v.type;(VIEWS[v.type]||VIEWS.grid).mount(el,v,t);}
  (VIEWS[v.type]||VIEWS.grid).render(el,v,t);
}

// ----- chrome events -----
async function renameBase(bid){const b=S.meta.get(bid);if(!b||!guard())return;if(!U.home&&bid===U.baseId){closePop();U.renamingBase=bid;renderTop();return;}const n=await promptDialog({title:'Rename base',value:b.name});if(n&&n.trim()&&n.trim()!==b.name){txLabel('rename base');patch('meta',bid,{name:n.trim()});}}
function endTableRename(inp,save){const tid=U.renamingTable;if(!tid)return;U.renamingTable=null;const t=S.tables.get(tid);const n=inp.value.trim();if(save&&t&&n&&n!==t.name){txLabel('rename table');patch('tables',tid,{name:n});}renderTabs();}
function endBaseRename(inp,save){const bid=U.renamingBase;if(!bid)return;U.renamingBase=null;const b=S.meta.get(bid);const n=inp.value.trim();if(save&&b&&n&&n!==b.name){txLabel('rename base');patch('meta',bid,{name:n});}renderTop();}
// like a new Google Sheet: create it straight away as "Untitled base"; rename it inline from the top bar
function newBase(){
  if(!guard())return;
  const bs=basesSorted();const used=new Set(bs.map(b=>b.color));
  const bid=uid('bas');txLabel('create base');
  put('meta',bid,{name:'Untitled base',color:COLORS.find(c=>!used.has(c)&&c!=='gray')||'blue',order:Math.max(0,...bs.map(b=>b.order||0))+1});
  U.home=false;U.baseId=bid;U.tableId=null;U.viewId=null;addTable('Table 1');
}
// copy a whole base: its tables, fields, records, views and the links between them, all with new ids.
// The copy is always the person's own base, even when it comes from a template. Work given to the host agent isn't handed over twice
function duplicateBase(bid){
  const b=S.meta.get(bid);if(!b||!guard())return null;
  const bs=basesSorted(),nid=uid('bas'),idm=new Map(),ts=nowIso();
  const tabs=[...S.tables.values()].filter(t=>baseOf(t)===bid),recs=tabs.flatMap(t=>recsOf(t.id)),views=tabs.flatMap(t=>viewsOf(t.id).filter(v=>S.views.has(v.id)));
  for(const t of tabs){idm.set(t.id,uid('tbl'));for(const f of t.fields)idm.set(f.id,uid('fld'));}
  for(const r of recs)idm.set(r.id,uid('rec'));for(const v of views)idm.set(v.id,uid('viw'));
  const re=x=>Array.isArray(x)?x.map(re):x&&typeof x==='object'?Object.fromEntries(Object.entries(x).map(([k,v])=>[idm.get(k)??k,re(v)])):typeof x==='string'?idm.get(x)??x:x;
  const own=({id,...d})=>re(clone(d));
  txLabel('duplicate base');HIST_OFF++;
  try{
    put('meta',nid,{name:uniqueName(bs.map(x=>x.name||''),(b.name||'Untitled base')+' copy'),color:b.color||'blue',order:Math.max(0,...bs.map(x=>x.order||0))+1});
    for(const t of tabs)put('tables',idm.get(t.id),{...own(t),b:nid});
    for(const v of views)put('views',idm.get(v.id),own(v));
    for(const r of recs){
      const c=re(clone(r.c||{}));
      for(const f of fieldsOf(S.tables.get(r.t)))if(f.type==='user'&&Array.isArray(c[idm.get(f.id)]))c[idm.get(f.id)]=c[idm.get(f.id)].filter(x=>x!==AGENT_ID);
      const cl=clCopy(r);put('records',idm.get(r.id),{t:idm.get(r.t),c,ct:ts,mt:ts,n:r.n,o:r.o,...(ME?{cb:ME}:{}),...(cl.length?{cl}:{})});
    }
  }finally{HIST_OFF--;}
  openBase(nid);
  toast(b.template?`Created a base from “${b.name}”`:`Duplicated base “${b.name}”`,{action:'Undo',fn:undo});
  return nid;
}
async function deleteBase(bid){
  const b=S.meta.get(bid);if(!b||!guard())return;
  const ts=[...S.tables.values()].filter(t=>baseOf(t)===bid);const n=ts.reduce((a,t)=>a+recsOf(t.id).length,0);
  if(!await confirmDialog({title:`Delete base “${b.name}”?`,body:`This deletes the base, its ${ts.length} table${ts.length===1?'':'s'} and ${n} record${n===1?'':'s'}. You can undo this.`,ok:'Delete base',danger:true}))return;
  txLabel('delete base');
  for(const t of ts){for(const r of recsOf(t.id).slice())remove('records',r.id);for(const v of viewsOf(t.id))remove('views',v.id);remove('tables',t.id);}
  remove('meta',bid);
  if(U.baseId===bid)goHome();
}
function baseMenu(anchor,bid=U.baseId,{onHome=false}={}){
  openMenu(anchor,[
    onHome&&{icon:'external-link',label:'Open base',fn:()=>openBase(bid)},
    S.canWrite&&{icon:'pencil',label:'Rename base',fn:()=>renameBase(bid)},
    S.canWrite&&{icon:'palette',label:'Change base color',fn:()=>colorPicker(anchor,bid)},
    S.canWrite&&{icon:'copy',label:S.meta.get(bid)?.template?'Use template':'Duplicate base',fn:()=>duplicateBase(bid)},
    !onHome&&{icon:'download',label:'Download this view as CSV',fn:()=>exportCSV()},
    !onHome&&{icon:'copy',label:'Copy this view as CSV',fn:()=>exportCSV(true)},
    !onHome&&{sep:true},
    !onHome&&{icon:'house',label:'All bases',fn:goHome},
    !onHome&&{icon:'keyboard',label:'Keyboard shortcuts',fn:showKeys},
    onHome&&S.canWrite&&{sep:true},
    onHome&&S.canWrite&&{icon:'trash-2',label:'Delete base',danger:true,fn:()=>deleteBase(bid)},
  ].filter(Boolean));
}
function colorPicker(anchor,bid=U.baseId){const cur=S.meta.get(bid)?.color;
  const el=openPop(anchor,`<div class="pop-pad"><div class="pop-t">Base color</div><div class="fe-pal" style="margin:0;background:none">${COLORS.map(c=>`<button class="c-${c}${cur===c?' on':''}" data-c="${c}" aria-label="${c}" style="--ps:${BASE_HEX[c]};width:28px;height:28px"></button>`).join('')}</div></div>`);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(!b)return;if(b.dataset.c!==cur){txLabel('base color');patch('meta',bid,{color:b.dataset.c});}closePop();});
}
function tableMenu(anchor){
  const t=curTable();if(!t)return;
  openMenu(anchor,[
    S.canWrite&&{icon:'pencil',label:'Rename table',fn:()=>renameTable(t.id)},
    S.canWrite&&{icon:'copy',label:'Duplicate table',fn:()=>duplicateTable(t.id)},
    {icon:'download',label:'Download CSV',fn:()=>exportCSV()},
    S.canWrite&&{sep:true},
    S.canWrite&&{icon:'trash-2',label:'Delete table',danger:true,fn:()=>deleteTable(t.id)},
  ].filter(Boolean));
}
function viewMenu(anchor,vid){
  const v=S.views.get(vid)||curView();if(!v)return;
  openMenu(anchor,[
    S.canWrite&&!v.tmp&&{icon:'pencil',label:'Rename view',fn:()=>renameView(v.id)},
    S.canWrite&&!v.tmp&&{icon:'copy',label:'Duplicate view',fn:()=>duplicateView(v.id)},
    {icon:'download',label:'Download CSV',fn:()=>exportCSV()},
    S.canWrite&&!v.tmp&&{sep:true},
    S.canWrite&&!v.tmp&&{icon:'trash-2',label:'Delete view',danger:true,fn:()=>deleteView(v.id)},
  ].filter(Boolean));
}
function csvOf(v,t){
  const fs=visibleFields(v,t);const q=s=>/[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
  // text that a spreadsheet would run as a formula gets a leading '; numbers (even negative ones) stay numbers
  const guard=(s,f)=>/^[=+\-@]/.test(s)&&kindOf(f)!=='number'&&!/^[+\-]?[\d.,]+%?$/.test(s)?"'"+s:s;
  return [fs.map(f=>q(f.name)),...viewRecords(v).map(r=>fs.map(f=>q(guard(f.type==='checkbox'?(val(r,f)?'checked':''):disp(r,f),f))))].map(r=>r.join(',')).join('\r\n');
}
async function exportCSV(copy){
  const v=curView(),t=curTable();if(!v||!t)return;
  const csv=csvOf(v,t);const name=`${t.name} - ${v.name}.csv`.replace(/[\\/:*?"<>|]/g,'_');
  if(!copy&&DL){try{await DL.save({filename:name,data:csv});return;}catch(e){if(e&&e.code==='cancelled')return;}}
  try{await navigator.clipboard.writeText(csv);toast(copy?'Copied CSV to the clipboard':'Downloads aren’t available here, so the CSV was copied to the clipboard');}
  catch{toast('Couldn’t copy the CSV in this browser');}
}
function showKeys(){
  const rows=U.mw==='inbox'?[['Next / previous update','J / K or ↓ / ↑'],['Show the update, then the whole record','Enter or Space'],['Add a comment','R'],['Leave the comment box','Esc'],['Clear','E or Delete'],['Snooze','H'],['Mark as read / unread','U'],['Search and commands',MOD+'K'],['Show shortcuts','?']]:[['Search and commands',MOD+'K'],['Open the record you point at','Space or Enter'],['Act on the record you point at',MOD+'K'],['Move between cells','← → ↑ ↓'],['Select a range of cells','⇧+Click or ⇧+Arrows'],['Edit the selected cell','Enter or start typing'],['Save and stop editing','Enter'],['Cancel editing','Esc'],['Next / previous cell','Tab / ⇧Tab'],['Open the selected row’s record','Space'],['Clear cell','Delete'],['Copy / paste cells',MOD+'C / '+MOD+'V'],['Undo / redo',MOD+'Z / '+MOD+'⇧Z'],['Search this view',MOD+'F'],['Close a dialog','Esc']];
  const m=openModal(`<div class="help"><h3>Keyboard shortcuts</h3><table>${rows.map(r=>`<tr><td>${esc(r[0])}</td><td>${r[1].split(' ').map(k=>/^(or|\/)$/.test(k)?` ${k} `:`<span class="kbd">${esc(k)}</span>`).join('')}</td></tr>`).join('')}</table><div class="dlg-f"><button class="btn" data-a="x">Close</button></div></div>`,{cls:'m-md'});
  m.el.addEventListener('click',e=>{if(e.target.closest('[data-a=x]'))closeModal(m);});
}
function bindChrome(){
  const top=$('#top');
  top.addEventListener('dblclick',e=>{if(e.target.closest('.base-name')&&dblRename())renameBase(U.baseId);});
  top.addEventListener('keydown',e=>{if(!e.target.matches('.base-ren'))return;e.stopPropagation();if(e.key==='Enter')endBaseRename(e.target,true);else if(e.key==='Escape')endBaseRename(e.target,false);});
  top.addEventListener('input',e=>{if(e.target.matches('.base-ren'))sizeRen(e.target);});
  top.addEventListener('focusout',e=>{if(e.target.matches('.base-ren'))endBaseRename(e.target,true);});
  $('#top').addEventListener('click',e=>{
    const a=e.target.closest('[data-act]')?.dataset.act;const b=e.target.closest('[data-act]');
    if(a==='home')goHome();
    else if(a==='base-menu')togglePop(b,()=>baseMenu(b));
    else if(a==='theme')togglePop(b,()=>themeMenu(b));
    else if(a==='sync')retryFailed();
    else if(a==='members'&&HOST==='chatgpt')showMembers();
    else if(a==='cmd')openPalette();
    else if(a==='undo')undo();else if(a==='redo')redo();else if(a==='keys')showKeys();else if(a==='help')showHelp();
  });
  $('#tabs').addEventListener('click',e=>{
    const a=e.target.closest('[data-act]');
    if(a?.dataset.act==='table-menu'){e.stopPropagation();togglePop(a,()=>tableMenu(a));return;}
    if(a?.dataset.act==='add-table'){promptDialog({title:'New table',value:'',placeholder:'Table name',ok:'Create table'}).then(n=>{if(n!=null)addTable(n.trim()||'Table');});return;}
    if(Date.now()-($('#tabs')._dragEnd||0)<300)return;
    const tab=e.target.closest('[data-tid]');if(tab&&(U.mw||tab.dataset.tid!==U.tableId)){const v=viewsOf(tab.dataset.tid)[0];if(v)go(v.id);else{U.mw=false;U.tableId=tab.dataset.tid;U.viewId=null;scheduleRender();}}
  });
  // drag a table tab sideways to reorder; on drop the tables are renumbered to match
  $('#tabs').addEventListener('pointerdown',e=>{
    const row=e.target.closest('button.tab[data-tid]');if(!row||e.button!==0||!S.canWrite||e.target.closest('.tab-caret'))return;
    const box=row.parentNode,tid=row.dataset.tid;
    listDrag(e,row,box,'.tab[data-tid]',to=>{
      if(to==null)return;
      $('#tabs')._dragEnd=Date.now();
      const ids=[...box.querySelectorAll('.tab[data-tid]')].map(t=>t.dataset.tid).filter(id=>S.tables.has(id));
      const old=tablesSorted().map(t=>t.id);
      if(!ids.includes(tid)||ids.join()===old.join()){renderTabs();return;}
      txLabel('reorder tables');ids.forEach((id,k)=>{if(S.tables.get(id).order!==k+1)patch('tables',id,{order:k+1});});
      renderTabs();
    },true);
  });
  $('#tabs').addEventListener('dblclick',e=>{if(e.target.closest('.tab-ren,.tab-caret'))return;const tab=e.target.closest('[data-tid]');if(tab&&dblRename())renameTable(tab.dataset.tid);});
  $('#tabs').addEventListener('keydown',e=>{if(!e.target.matches('.tab-ren'))return;e.stopPropagation();if(e.key==='Enter')endTableRename(e.target,true);else if(e.key==='Escape')endTableRename(e.target,false);});
  $('#tabs').addEventListener('input',e=>{if(e.target.matches('.tab-ren'))sizeRen(e.target);});
  $('#tabs').addEventListener('focusout',e=>{if(e.target.matches('.tab-ren'))endTableRename(e.target,true);});
  const side=$('#side');
  side.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]');
    if(a?.dataset.act==='view-menu'){e.stopPropagation();togglePop(a,()=>viewMenu(a,a.closest('[data-vid]').dataset.vid));return;}
    if(a?.dataset.act==='create-view'){togglePop(a,()=>openMenu(a,Object.entries(VT).map(([k,x])=>({icon:x.icon,label:x.label,fn:()=>addView(U.tableId,k)})),{align:'flyout'}));return;}
    if(e.target.closest('.side-ren,.side-drag'))return;
    const row=e.target.closest('[data-vid]');if(row)go(row.dataset.vid);
  });
  // drag a view by its six-dot handle; rows move live, and on drop the views are renumbered to match
  side.addEventListener('pointerdown',e=>{
    const g=e.target.closest('.side-drag');if(!g||e.button!==0)return;
    const row=g.closest('[data-vid]'),box=row.parentNode,vid=row.dataset.vid;
    listDrag(e,row,box,'.side-v',to=>{
      if(to==null)return;
      const ids=[...box.querySelectorAll('.side-v')].map(r=>r.dataset.vid).filter(id=>S.views.has(id));
      const old=viewsOf(U.tableId).map(v=>v.id);
      if(!ids.includes(vid)||ids.join()===old.join()){box._h=null;renderSide();return;}
      txLabel('reorder views');ids.forEach((id,k)=>{if(S.views.get(id).order!==k+1)updateView(id,{order:k+1});});
    });
  });
  side.addEventListener('dblclick',e=>{const row=e.target.closest('[data-vid]');if(row&&dblRename()&&S.views.has(row.dataset.vid))renameView(row.dataset.vid);});
  const endRename=(inp,save)=>{if(U.renaming!==inp.dataset.vid)return;U.renaming=null;const n=inp.value.trim();if(save&&n&&n!==S.views.get(inp.dataset.vid)?.name)txLabel('rename view'),updateView(inp.dataset.vid,{name:n});renderSide();};
  side.addEventListener('keydown',e=>{
    if(e.target.matches('.side-ren')){e.stopPropagation();if(e.key==='Enter')endRename(e.target,true);else if(e.key==='Escape')endRename(e.target,false);return;}
    if(e.key==='Enter'&&e.target.matches('.side-v'))go(e.target.dataset.vid);});
  side.addEventListener('focusout',e=>{if(e.target.matches('.side-ren'))endRename(e.target,true);});
  side.addEventListener('input',e=>{if(e.target.id==='viewq'){U.viewQ=e.target.value;renderSide();}});
  $('#vbar').addEventListener('click',e=>{
    const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act;const v=curView();
    switch(a){
      case 'toggle-side':U.side=!U.side;renderSide();VIEW_KEY&&renderView();break;
      case 'view-menu-bar':togglePop(b,()=>viewMenu(b,v.id));break;
      case 'hide':togglePop(b,()=>popHide(b));break;
      case 'filter':togglePop(b,()=>popFilter(b));break;
      case 'group':togglePop(b,()=>popGroup(b));break;
      case 'sort':togglePop(b,()=>popSort(b));break;
      case 'color':togglePop(b,()=>popColor(b));break;
      case 'rowheight':togglePop(b,()=>popRowHeight(b));break;
      case 'cards':togglePop(b,()=>popCards(b));break;
      case 'calset':togglePop(b,()=>popCalendar(b));break;
      case 'tlset':togglePop(b,()=>popTimeline(b));break;
      case 'tlgroup':togglePop(b,()=>popOneGroup(b,'groupField'));break;
      case 'kbstack':togglePop(b,()=>popOneGroup(b,'kanbanField'));break;
      case 'bars':togglePop(b,()=>popBars(b));break;
      case 'del-sel':deleteRecords([...U.sel].filter(id=>S.records.has(id)));break;
      case 'clear-sel':U.sel.clear();scheduleRender();VIEWS.grid.repaint?.();break;
      case 'search':{const s=$('.search');s.classList.add('open');$('#search-in').focus();break;}
      case 'search-x':{U.search='';$('#search-in').value='';$('.search').classList.remove('open');scheduleRender();break;}
    }
  });
  const si=$('#search-in');
  const runSearch=debounce(()=>{U.search=si.value;scheduleRender();},150);
  si.addEventListener('input',runSearch);
  si.addEventListener('keydown',e=>{if(e.key==='Escape'){si.value='';U.search='';$('.search').classList.remove('open');si.blur();scheduleRender();}});
  si.addEventListener('blur',()=>{if(!si.value)$('.search').classList.remove('open');});
  $('#view').addEventListener('click',e=>{if(e.target.closest('[data-act=add-table]')&&!e.target.closest('.grid'))promptDialog({title:'New table',placeholder:'Table name',ok:'Create table'}).then(n=>{if(n!=null)addTable(n.trim()||'Table');});});
  addEventListener('hashchange',()=>{const [h,hr]=decodeURIComponent(location.hash.slice(1)).split('/');if(hr&&S.records.has(hr)&&R.rid!==hr)setTimeout(()=>openLinkedRecord(hr),0);if(h==='home'){if(!U.home)goHome();}else if(h==='mywork'){if(U.mw!=='tasks')goMyTasks();}else if(h==='inbox'){if(U.mw!=='inbox')goInbox();}else if(h&&h!==U.viewId&&S.views.has(h))go(h);});
  const home=$('#home');
  home.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]');
    if(a?.dataset.act==='new-base'){newBase();return;}
    if(a?.dataset.act==='home-layout'){remember('tc-home','layout',a.dataset.k);renderHome();return;}
    if(a?.dataset.act==='base-card-menu'){e.stopPropagation();const bid=a.closest('[data-bid]').dataset.bid;togglePop(a,()=>baseMenu(a,bid,{onHome:true}));return;}
    const c=e.target.closest('[data-bid]');if(c)openBase(c.dataset.bid);
  });
  home.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-bid]'))openBase(e.target.dataset.bid);});
}
