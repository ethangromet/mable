// ===== App chrome: header, table tabs, views sidebar, view toolbar =====
const VIEWS={};
let RQ=false;
function scheduleRender(){if(RQ)return;RQ=true;requestAnimationFrame(()=>{RQ=false;try{renderAll();}catch(e){console.error(e);}});}
function setHTML(el,html){if(el&&el._h!==html){el._h=html;el.innerHTML=html;}}
function ensureRoute(){
  if(U.viewId&&S.views.has(U.viewId)){U.tableId=S.views.get(U.viewId).tableId;return;}
  const h=decodeURIComponent(location.hash.slice(1));
  if(h&&S.views.has(h)){U.viewId=h;U.tableId=S.views.get(h).tableId;return;}
  const t=(U.tableId&&S.tables.get(U.tableId))||tablesSorted()[0];
  if(!t){U.tableId=null;U.viewId=null;return;}
  U.tableId=t.id;U.viewId=viewsOf(t.id)[0]?.id||('_tmp'+t.id);
}
function renderAll(){
  ensureRoute();
  document.documentElement.style.setProperty('--base',BASE_HEX[S.meta.color]||BASE_HEX.blue);
  document.title=(S.meta.name||'Tablecraft')+(curTable()?' · '+curTable().name:'');
  renderTop();renderTabs();renderSide();renderBar();renderView();
  for(const m of MODALS)m.refresh?.();
  POP?.refresh?.();
}
// ----- appearance: system / light / dark, remembered on this device when storage is available -----
const THEME_IC={system:'circle-half',light:'sun',dark:'moon'};
let THEME=(()=>{try{const t=localStorage.getItem('tc-theme');return THEME_IC[t]?t:'system';}catch{return 'system';}})();
function applyTheme(){const r=document.documentElement;if(THEME==='system')delete r.dataset.theme;else r.dataset.theme=THEME;}
function setTheme(t){THEME=t;try{localStorage.setItem('tc-theme',t);}catch{}applyTheme();scheduleRender();VIEWS.grid?.repaint?.();}
function themeMenu(anchor){
  openMenu(anchor,[{head:'Appearance'},...[['system','System'],['light','Light'],['dark','Dark']].map(([k,l])=>({icon:THEME_IC[k],label:l,checked:THEME===k,fn:()=>setTheme(k)}))],{align:'right'});
}
applyTheme();
function renderTop(){
  setHTML($('#top'),`<button class="base-ic" data-act="base-menu" aria-label="Base options">${ic('squares-four')}</button>
  <button class="base-name" data-act="base-menu"><span>${esc(S.meta.name||'Untitled base')}</span>${ic('caret-down')}</button>
  <div class="top-sp"></div><span class="sync" id="sync"></span>
  <button class="top-btn" data-act="undo" title="Undo (${MOD}Z)" aria-label="Undo">${ic('arrow-counter-clockwise')}</button>
  <button class="top-btn" data-act="redo" title="Redo (${MOD}⇧Z)" aria-label="Redo">${ic('arrow-clockwise')}</button>
  <button class="top-btn" data-act="theme" title="Appearance" aria-label="Appearance">${ic(THEME_IC[THEME])}</button>
  <button class="top-btn" data-act="help" title="Keyboard shortcuts" aria-label="Keyboard shortcuts">${ic('keyboard')}</button>`);
  setSync();
}
function renderTabs(){
  setHTML($('#tabs'),`<div class="tabs-in">${tablesSorted().map(t=>`<button class="tab${t.id===U.tableId?' on':''}" data-tid="${esc(t.id)}"><span>${esc(t.name)}</span>${t.id===U.tableId?`<span class="tab-caret" data-act="table-menu" role="button" aria-label="Table options">${ic('caret-down')}</span>`:''}</button>`).join('')}${S.canWrite&&S.loaded?`<button class="tab-add" data-act="add-table">${ic('plus')}<span>Add table</span></button>`:''}</div>`);
}
function renderSide(){
  const el=$('#side');document.body.classList.toggle('side-open',!!U.side&&!!curTable());
  if(!el._built){el._built=true;el.innerHTML=`<div class="side-top"></div><div class="side-search">${ic('magnifying-glass')}<input id="viewq" placeholder="Find a view" aria-label="Find a view"></div><div class="side-list"></div>`;}
  const t=curTable();if(!t)return;
  const q=U.viewQ.trim().toLowerCase();
  const vs=viewsOf(t.id).filter(v=>!q||v.name.toLowerCase().includes(q));
  const cur=curView();
  const list=(cur?.tmp?[cur]:[]).concat(vs);
  setHTML($('.side-list',el),list.map(v=>`<div class="side-v${v.id===U.viewId?' on':''}" data-vid="${esc(v.id)}" role="button" tabindex="0"><span class="vt-ic" style="color:${VT[v.type]?.color}">${ic(VT[v.type]?.icon||'table')}</span>${U.renaming===v.id?`<input class="side-ren" value="${esc(v.name)}" aria-label="View name" data-vid="${esc(v.id)}">`:`<span class="side-vn">${esc(v.name)}</span>`}${S.canWrite&&!v.tmp?`<button class="side-vm" data-act="view-menu" aria-label="View options">${ic('dots-three')}</button>`:''}${S.canWrite&&!v.tmp&&!q?`<span class="side-drag" title="Drag to reorder" aria-hidden="true">${ic('dots-six-vertical')}</span>`:''}</div>`).join('')||'<div class="side-empty">No views match</div>');
  setHTML($('.side-top',el),S.canWrite?`<button class="side-new" data-act="create-view">${ic('plus')}<span>Create new…</span></button>`:'');
  const ren=$('.side-ren',el);if(ren&&!ren._f){ren._f=true;ren.focus();ren.select();}
}
function tbBtn(act,icon,label,cls=''){return `<button class="tb${cls?' on '+cls:''}" data-act="${act}">${ic(icon)}<span class="tb-l">${esc(label)}</span></button>`;}
function hideBtn(v,t){const n=(v.hidden||[]).filter(id=>FIELDS.get(id)&&FTABLE.get(id)===t.id&&id!==t.primaryFieldId).length;return tbBtn('hide','eye-slash',n?`${n} hidden field${n>1?'s':''}`:'Hide fields',n?'f-hide':'');}
function filterBtn(v){const its=(v.filters?.items||[]).filter(i=>FIELDS.get(i.fieldId));const names=[...new Set(its.map(i=>FIELDS.get(i.fieldId).name))];return tbBtn('filter','funnel',its.length?(names.length===1?`Filtered by ${names[0]}`:`Filtered by ${names.length} fields`):'Filter',its.length?'f-filter':'');}
function groupBtn(v){const n=(v.groups||[]).filter(g=>FIELDS.get(g.fieldId)).length;return tbBtn('group','rows',n?`Grouped by ${n} field${n>1?'s':''}`:'Group',n?'f-group':'');}
function sortBtn(v){const n=(v.sorts||[]).filter(g=>FIELDS.get(g.fieldId)).length;return tbBtn('sort','arrows-down-up',n?`Sorted by ${n} field${n>1?'s':''}`:'Sort',n?'f-sort':'');}
function colorBtn(v){const f=FIELDS.get(v.colorField);return tbBtn('color','paint-bucket',f?`Colored by ${f.name}`:'Color',f?'f-color':'');}
function renderBar(){
  const v=curView(),t=curTable();
  if(!v||!t){setHTML($('#vbar-l'),'');setHTML($('#selbar'),'');return;}
  const vt=VT[v.type]||VT.grid;const tools=[];
  switch(v.type){
    case 'grid':tools.push(hideBtn(v,t),filterBtn(v),groupBtn(v),sortBtn(v),colorBtn(v),`<button class="tb tb-ic" data-act="rowheight" title="Row height" aria-label="Row height">${ic('arrows-out-line-vertical')}</button>`);break;
    case 'kanban':tools.push(tbBtn('cards','sliders-horizontal','Customize cards'),filterBtn(v),sortBtn(v),colorBtn(v));break;
    case 'gallery':tools.push(tbBtn('cards','sliders-horizontal','Customize cards'),filterBtn(v),sortBtn(v),colorBtn(v));break;
    case 'calendar':tools.push(tbBtn('calset','calendar-blank','Date settings'),filterBtn(v),colorBtn(v));break;
    case 'timeline':tools.push(tbBtn('tlset','sliders-horizontal','Timeline settings'),filterBtn(v),sortBtn(v),colorBtn(v));break;
    case 'form':tools.push(`<span class="muted" style="padding:0 8px;white-space:nowrap">Submissions become records in ${esc(t.name)}</span>`);break;
  }
  setHTML($('#vbar-l'),`<button class="tb tb-ic${U.side?' on':''}" data-act="toggle-side" aria-label="Views sidebar" title="Views sidebar">${ic('list')}</button><button class="tb tb-view" data-act="view-menu-bar"><span class="vt-ic" style="color:${vt.color}">${ic(vt.icon)}</span><span class="tb-vn">${esc(v.name)}</span>${ic('caret-down')}</button><span class="vb-sp"></span>${tools.join('')}`);
  const n=[...U.sel].filter(id=>S.records.has(id)).length;
  setHTML($('#selbar'),n?`<span>${n} selected</span>${S.canWrite?`<button class="danger" data-act="del-sel">Delete</button>`:''}<button data-act="clear-sel">Clear</button>`:'');
  $('.search')?.classList.toggle('hidden-s',v.type==='form');
}
let VIEW_KEY=null;
function renderView(){
  const el=$('#view');
  if(!S.loaded&&!S.tables.size){VIEW_KEY=null;setHTML(el,`<div class="loading"><div class="spin"></div><div>Opening base…</div></div>`);return;}
  const t=curTable(),v=curView();
  if(!t||!v){VIEW_KEY=null;setHTML(el,`<div class="empty">${ic('table','ph-big')}<h2>This base has no tables yet</h2><p>Create a table to start adding records. You can also ask Claude to build one for you: it can read and write this base directly.</p>${S.canWrite?'<button class="btn base" data-act="add-table">'+ic('plus')+' Create a table</button>':''}</div>`);return;}
  const key=v.id+':'+v.type;
  if(key!==VIEW_KEY){VIEW_KEY=key;el._h=null;el.innerHTML='';el.className='view v-'+v.type;(VIEWS[v.type]||VIEWS.grid).mount(el,v,t);}
  (VIEWS[v.type]||VIEWS.grid).render(el,v,t);
}

// ----- chrome events -----
function baseMenu(anchor){
  openMenu(anchor,[
    S.canWrite&&{icon:'pencil-simple',label:'Rename base',fn:async()=>{const n=await promptDialog({title:'Rename base',value:S.meta.name});if(n&&n.trim())put('meta','base',{...S.meta,name:n.trim()});}},
    S.canWrite&&{icon:'palette',label:'Change base color',fn:()=>colorPicker(anchor)},
    {icon:'download-simple',label:'Download this view as CSV',fn:()=>exportCSV()},
    {icon:'copy',label:'Copy this view as CSV',fn:()=>exportCSV(true)},
    {sep:true},
    {icon:'keyboard',label:'Keyboard shortcuts',fn:showHelp},
  ].filter(Boolean));
}
function colorPicker(anchor){
  const el=openPop(anchor,`<div class="pop-pad"><div class="pop-t">Base color</div><div class="fe-pal" style="margin:0;background:none">${COLORS.map(c=>`<button class="c-${c}${S.meta.color===c?' on':''}" data-c="${c}" aria-label="${c}" style="--ps:${BASE_HEX[c]};width:28px;height:28px"></button>`).join('')}</div></div>`);
  el.addEventListener('click',e=>{const b=e.target.closest('[data-c]');if(!b)return;put('meta','base',{...S.meta,color:b.dataset.c});closePop();});
}
function tableMenu(anchor){
  const t=curTable();if(!t)return;
  openMenu(anchor,[
    S.canWrite&&{icon:'pencil-simple',label:'Rename table',fn:()=>renameTable(t.id)},
    {icon:'download-simple',label:'Download CSV',fn:()=>exportCSV()},
    S.canWrite&&{sep:true},
    S.canWrite&&{icon:'trash',label:'Delete table',danger:true,fn:()=>deleteTable(t.id)},
  ].filter(Boolean));
}
function viewMenu(anchor,vid){
  const v=S.views.get(vid)||curView();if(!v)return;
  openMenu(anchor,[
    S.canWrite&&!v.tmp&&{icon:'pencil-simple',label:'Rename view',fn:()=>renameView(v.id)},
    S.canWrite&&!v.tmp&&{icon:'copy',label:'Duplicate view',fn:()=>duplicateView(v.id)},
    v.type!=='form'&&{icon:'download-simple',label:'Download CSV',fn:()=>exportCSV()},
    S.canWrite&&!v.tmp&&{sep:true},
    S.canWrite&&!v.tmp&&{icon:'trash',label:'Delete view',danger:true,fn:()=>deleteView(v.id)},
  ].filter(Boolean));
}
function csvOf(v,t){
  const fs=visibleFields(v,t);const q=s=>/[",\n\r]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
  const guard=s=>/^[=+\-@]/.test(s)?"'"+s:s;
  return [fs.map(f=>q(f.name)),...viewRecords(v).map(r=>fs.map(f=>q(guard(f.type==='checkbox'?(val(r,f)?'checked':''):disp(r,f)))))].map(r=>r.join(',')).join('\r\n');
}
async function exportCSV(copy){
  const v=curView(),t=curTable();if(!v||!t)return;
  const csv=csvOf(v,t);const name=`${t.name} - ${v.name}.csv`.replace(/[\\/:*?"<>|]/g,'_');
  if(!copy&&DL){try{await DL.save({filename:name,data:csv});return;}catch(e){if(e&&e.code==='cancelled')return;}}
  try{await navigator.clipboard.writeText(csv);toast(copy?'Copied CSV to the clipboard':'Downloads aren’t available here, so the CSV was copied to the clipboard');}
  catch{toast('Couldn’t copy the CSV in this browser');}
}
function showHelp(){
  const rows=[['Move between cells','← → ↑ ↓'],['Select a range of cells','⇧+Click or ⇧+Arrows'],['Edit the selected cell','Enter or start typing'],['Save and stop editing','Enter'],['Cancel editing','Esc'],['Next / previous cell','Tab / ⇧Tab'],['Expand record','Space'],['Clear cell','Delete'],['Copy / paste cells',MOD+'C / '+MOD+'V'],['Undo / redo',MOD+'Z / '+MOD+'⇧Z'],['Search this view',MOD+'F'],['Close a dialog','Esc']];
  const m=openModal(`<div class="help"><h3>Keyboard shortcuts</h3><table>${rows.map(r=>`<tr><td>${esc(r[0])}</td><td>${r[1].split(' ').map(k=>/^(or|\/)$/.test(k)?` ${k} `:`<span class="kbd">${esc(k)}</span>`).join('')}</td></tr>`).join('')}</table><div class="dlg-f"><button class="btn" data-a="x">Close</button></div></div>`);
  m.el.addEventListener('click',e=>{if(e.target.closest('[data-a=x]'))closeModal(m);});
}
function bindChrome(){
  $('#top').addEventListener('click',e=>{
    const a=e.target.closest('[data-act]')?.dataset.act;const b=e.target.closest('[data-act]');
    if(a==='base-menu')togglePop(b,()=>baseMenu(b));
    else if(a==='theme')togglePop(b,()=>themeMenu(b));
    else if(a==='undo')undo();else if(a==='redo')redo();else if(a==='help')showHelp();
  });
  $('#tabs').addEventListener('click',e=>{
    const a=e.target.closest('[data-act]');
    if(a?.dataset.act==='table-menu'){e.stopPropagation();togglePop(a,()=>tableMenu(a));return;}
    if(a?.dataset.act==='add-table'){promptDialog({title:'New table',value:'',placeholder:'Table name',ok:'Create table'}).then(n=>{if(n!=null)addTable(n.trim()||'Table');});return;}
    const tab=e.target.closest('[data-tid]');if(tab&&tab.dataset.tid!==U.tableId){const v=viewsOf(tab.dataset.tid)[0];if(v)go(v.id);else{U.tableId=tab.dataset.tid;U.viewId=null;scheduleRender();}}
  });
  $('#tabs').addEventListener('dblclick',e=>{const tab=e.target.closest('[data-tid]');if(tab&&S.canWrite)renameTable(tab.dataset.tid);});
  const side=$('#side');
  side.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]');
    if(a?.dataset.act==='view-menu'){e.stopPropagation();togglePop(a,()=>viewMenu(a,a.closest('[data-vid]').dataset.vid));return;}
    if(a?.dataset.act==='create-view'){togglePop(a,()=>openMenu(a,Object.entries(VT).map(([k,x])=>(k==='form'?[{sep:true}]:[]).concat({icon:x.icon,color:x.color,label:x.label,fn:()=>addView(U.tableId,k)})).flat()));return;}
    if(e.target.closest('.side-ren,.side-drag'))return;
    const row=e.target.closest('[data-vid]');if(row)go(row.dataset.vid);
  });
  // drag a view by its six-dot handle; rows move live, and on drop the views are renumbered to match
  side.addEventListener('pointerdown',e=>{
    const g=e.target.closest('.side-drag');if(!g||e.button!==0)return;e.preventDefault();
    const row=g.closest('[data-vid]'),box=row.parentNode,vid=row.dataset.vid;
    row.classList.add('dragging');document.body.classList.add('is-dragging');
    const move=ev=>{
      const rows=[...box.querySelectorAll('.side-v')].filter(r=>r!==row);
      const before=rows.find(r=>{const b=r.getBoundingClientRect();return ev.clientY<b.top+b.height/2;});
      if(before){if(before.previousElementSibling!==row)box.insertBefore(row,before);}else if(box.lastElementChild!==row)box.appendChild(row);
    };
    const up=()=>{
      removeEventListener('pointermove',move);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);
      row.classList.remove('dragging');document.body.classList.remove('is-dragging');
      const ids=[...box.querySelectorAll('.side-v')].map(r=>r.dataset.vid).filter(id=>S.views.has(id));
      const old=viewsOf(U.tableId).map(v=>v.id);const i=ids.indexOf(vid);
      if(i<0||ids.join()===old.join()){box._h=null;renderSide();return;}
      txLabel('reorder views');ids.forEach((id,k)=>{if(S.views.get(id).order!==k+1)updateView(id,{order:k+1});});
    };
    addEventListener('pointermove',move);addEventListener('pointerup',up);addEventListener('pointercancel',up);
  });
  side.addEventListener('dblclick',e=>{const row=e.target.closest('[data-vid]');if(row&&S.canWrite&&S.views.has(row.dataset.vid))renameView(row.dataset.vid);});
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
  addEventListener('hashchange',()=>{const h=decodeURIComponent(location.hash.slice(1));if(h&&h!==U.viewId&&S.views.has(h))go(h);});
}
