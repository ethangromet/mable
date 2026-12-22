// ===== Grid view (virtualized rows, frozen primary column) =====
const RH={short:32,medium:56,tall:88,extra:128};
const CHIP_T=new Set(['multipleSelect','link','lookup','user']);
const ADD_W=96,HEAD_H=33,FOOT_H=34,ADDROW_H=32;
const G={};
// row-number width; gridCompute sets it. On a phone the frozen columns together take half the screen, so the rest can scroll into view
let RN_W=88;
const isPhone=()=>innerWidth<=700,rnW=()=>isPhone()?48:88;
function colW(v,f,t){const prim=f.id===t.primaryFieldId,w=v.widths?.[f.id]||(prim?240:180);return prim&&isPhone()?Math.min(w,Math.max(140,Math.round(innerWidth/2)-rnW())):w;}
// group headers have nothing beside them, so on a phone they use the whole screen
const grpW=()=>isPhone()?Math.min(innerWidth,G.dataW):RN_W+colW(G.v,G.cols[0],G.t);
VIEWS.grid={
  mount(el){
    el.innerHTML=`<div class="grid"><div class="g-sc" tabindex="-1"><div class="g-cv"><div class="g-head"></div><div class="g-spacer"></div><div class="g-foot"></div><div class="g-rows"></div></div></div></div>`;
    G.sc=$('.g-sc',el);G.cv=$('.g-cv',el);G.head=$('.g-head',el);G.rows=$('.g-rows',el);G.foot=$('.g-foot',el);G.spacer=$('.g-spacer',el);G.range=null;G.ed=null;
    bindGrid();
  },
  render(el,v,t){G.v=v;G.t=t;gridCompute();gridHead();gridFoot();gridPaint(true);},
  repaint(){if(G.sc&&document.contains(G.sc)){gridHead();gridPaint(true);}},
};
function gridCompute(){
  const v=G.v,t=G.t;
  G.cols=visibleFields(v,t);RN_W=rnW();G.vw=innerWidth;G.sc.style.setProperty('--rn',RN_W+'px');
  let x=RN_W;G.colX=[];for(const f of G.cols){G.colX.push(x);x+=colW(v,f,t);}G.totalW=x+(S.canWrite?ADD_W:0)+40;G.dataW=x;G.sc.style.setProperty('--fz',(RN_W+(G.cols[0]?colW(v,G.cols[0],t):0))+'px');
  G.recs=viewRecords(v);
  const rh=RH[v.rowHeight||'short'];G.rh=rh;
  const groups=(v.groups||[]).filter(g=>FIELDS.get(g.fieldId));
  const items=[];let y=0;
  const pushRecs=(list,preset)=>{let i=0;for(const r of list){items.push({k:'r',rec:r,y,h:rh,i:++i,preset});y+=rh;}if(S.canWrite){items.push({k:'a',y,h:ADDROW_H,preset});y+=ADDROW_H;}};
  if(!groups.length)pushRecs(G.recs,{});
  else{
    const walk=(list,depth,path,preset)=>{
      const g=groups[depth],f=FIELDS.get(g.fieldId);
      const map=new Map();for(const r of list){const k=groupKey(r,f);if(!map.has(k))map.set(k,{key:k,rep:r,recs:[]});map.get(k).recs.push(r);}
      const arr=[...map.values()].sort((a,b)=>{if(a.key==='')return -1;if(b.key==='')return 1;return cmpRecs(a.rep,b.rep,f,g.dir)||cmpText(a.key,b.key);});
      for(const gr of arr){
        const p=path+'\u0001'+gr.key;const col=U.collapsed.has(v.id+p);const h=depth===0?56:48;
        items.push({k:'g',y,h,depth,f,gr,path:p,col,count:gr.recs.length});y+=h;
        const pr={...preset};if(!isComputed(f)&&f.type!=='attachment')pr[f.id]=gr.key===''?null:clone(raw(gr.rep,f));
        if(!col){if(depth+1<groups.length)walk(gr.recs,depth+1,p,pr);else pushRecs(gr.recs,pr);}
        if(depth===0)y+=12;
      }
    };
    walk(G.recs,0,'',{});
  }
  G.items=items;G.itemsH=y;
  G.recIt=items.filter(it=>it.k==='r');G.ri=new Map(G.recIt.map((it,i)=>[it.rec.id,i]));G.rng=rangeBounds();
  G.cv.style.width=G.totalW+'px';G.spacer.style.height=(y+48)+'px';G.rows.style.width=G.totalW+'px';
  G.sc.classList.toggle('g-tall',rh>32);G.chipWrap=rh>32;G.sc.style.setProperty('--chips-h',Math.max(1,Math.floor((rh-5)/25))*25-3+'px');
  G.sc.style.setProperty('--lc',rh<=32?1:rh<=56?2:rh<=88?4:6);
}
function gridHead(){
  const v=G.v,t=G.t;const allSel=G.recs.length>0&&G.recs.every(r=>U.sel.has(r.id));
  const sorted=new Set((v.sorts||[]).map(s=>s.fieldId)),filtered=new Set((v.filters?.items||[]).map(s=>s.fieldId)),grouped=new Set((v.groups||[]).map(s=>s.fieldId));
  G.tint={};for(const f of G.cols)G.tint[f.id]=grouped.has(f.id)?' t-group':sorted.has(f.id)?' t-sort':filtered.has(f.id)?' t-filter':'';
  let h=`<div class="g-hrow" style="width:${G.totalW}px"><div class="g-hc g-rn sticky0">${S.canWrite?`<input type="checkbox" class="g-all" ${allSel?'checked':''} aria-label="Select all records">`:''}</div>`;
  G.cols.forEach((f,i)=>{const w=colW(v,f,t),prim=i===0;
    h+=`<div class="g-hc${prim?' prim sticky1':''}${G.tint[f.id]}" data-f="${esc(f.id)}" style="width:${w}px${prim?';left:'+RN_W+'px':''}">${ic(FT[f.type]?.icon||'circle-help')}<span class="g-hn">${esc(f.name)}</span>${f.desc?`<span class="g-hi" data-tip="${esc(f.desc)}" tabindex="0" aria-label="Description: ${esc(f.desc)}">${ic('info')}</span>`:''}<button class="g-hm" data-act="field-menu" aria-label="Field options for ${esc(f.name)}">${ic('chevron-down')}</button>${S.canWrite?'<span class="g-rs"></span>':''}</div>`;});
  if(S.canWrite)h+=`<div class="g-hc g-hadd" data-act="add-field" style="width:${ADD_W}px" role="button" aria-label="Add field" title="Add field">${ic('plus')}</div>`;
  setHTML(G.head,h+'</div>');
}
const SUMS={none:'None',filled:'Filled',empty:'Empty',pctFilled:'Percent filled',unique:'Unique',sum:'Sum',avg:'Average',median:'Median',min:'Min',max:'Max',range:'Range',checked:'Checked',unchecked:'Unchecked',pctChecked:'Percent checked',earliest:'Earliest',latest:'Latest'};
function sumsFor(f){const k=kindOf(f);if(k==='number')return ['none','filled','empty','pctFilled','unique','sum','avg','median','min','max','range'];if(k==='bool')return ['none','checked','unchecked','pctChecked'];if(k==='date')return ['none','filled','empty','pctFilled','unique','earliest','latest'];return ['none','filled','empty','pctFilled','unique'];}
function summary(fn,recs,f){
  const vals=recs.map(r=>val(r,f));const n=recs.length;
  const isF=v=>!isEmptyV(v)&&!isErr(v)&&!(f.type==='checkbox'&&!v);
  const filled=vals.filter(isF);
  switch(fn){
    case 'filled':return String(filled.length);case 'empty':return String(n-filled.length);
    case 'pctFilled':return n?Math.round(filled.length/n*100)+'%':'0%';
    case 'unique':return String(new Set(recs.map(r=>disp(r,f)).filter(s=>s!=='')).size);
    case 'checked':return String(vals.filter(Boolean).length);case 'unchecked':return String(vals.filter(x=>!x).length);
    case 'pctChecked':return n?Math.round(vals.filter(Boolean).length/n*100)+'%':'0%';
    case 'earliest':case 'latest':{const ds=vals.map(parseDate).filter(Boolean);if(!ds.length)return '';return fmtDate(new Date(fn==='earliest'?Math.min(...ds):Math.max(...ds)),f.options||{});}
  }
  const ns=filled.map(x=>typeof x==='number'?x:+x).filter(x=>!isNaN(x));if(!ns.length)return '';
  let x;switch(fn){case 'sum':x=ns.reduce((a,b)=>a+b,0);break;case 'avg':x=ns.reduce((a,b)=>a+b,0)/ns.length;break;case 'median':{const s=[...ns].sort((a,b)=>a-b),m=s.length>>1;x=s.length%2?s[m]:(s[m-1]+s[m])/2;break;}case 'min':x=Math.min(...ns);break;case 'max':x=Math.max(...ns);break;case 'range':x=Math.max(...ns)-Math.min(...ns);break;default:return '';}
  if(f.type==='rollup'||f.type==='formula')return fmtComputed(x,fn==='avg'&&f.options?.format!=='percent'?{...f.options,precision:Math.max(1,f.options?.precision??0)}:f.options||{});
  if(['count','autoNumber','rating'].includes(f.type))return fmtNum(x,fn==='avg'?1:0);
  if(fn==='avg'&&f.type==='number')return fmtNum(x,Math.max(1,f.options?.precision??0));
  return dispVal(x,f);
}
function gridFoot(){
  const v=G.v,t=G.t,recs=G.recs;
  let h=`<div class="g-frow" style="width:${G.totalW}px"><div class="g-fc g-fcount sticky0" style="width:${RN_W+colW(v,G.cols[0],t)}px">${S.canWrite?`<button class="g-fab" data-act="add-row-end" title="Add record" aria-label="Add record">${ic('plus')}</button>`:''}<span>${recs.length} record${recs.length===1?'':'s'}</span></div>`;
  G.cols.forEach((f,i)=>{if(!i)return;const fn=v.summaries?.[f.id];h+=`<div class="g-fc" data-f="${esc(f.id)}" style="width:${colW(v,f,t)}px">${fn&&fn!=='none'?`<span>${esc(SUMS[fn]||'')}</span><span class="g-fv">${esc(summary(fn,recs,f))}</span>`:`<span class="g-fh">Summarize ${ic('chevron-down')}</span>`}</div>`;});
  setHTML(G.foot,h+'</div>');
}
function gridPaint(force){
  if(!G.sc||!G.items)return;
  const top=G.sc.scrollTop-HEAD_H-300,bot=G.sc.scrollTop+G.sc.clientHeight+300;
  const it=G.items;let lo=0,hi=it.length;
  while(lo<hi){const m=(lo+hi)>>1;if(it[m].y+it[m].h<top)lo=m+1;else hi=m;}
  let e=lo;while(e<it.length&&it[e].y<bot)e++;
  const key=lo+':'+e;if(!force&&key===G.range)return;G.range=key;
  let h='';for(let i=lo;i<e;i++)h+=itemHTML(it[i],i);
  G.rows.innerHTML=h;
  if(G.ed)positionEditor();
  paintColSel();paintMS();
}
function itemHTML(it,idx){
  const v=G.v,t=G.t,W=G.totalW;
  if(it.k==='r'){
    const r=it.rec,sel=U.sel.has(r.id),act=U.active&&U.active.rid===r.id,ri=G.ri.get(r.id);const color=rowColor(v,r);
    let h=`<div class="g-row${sel?' is-sel':''}${G.dragIds?.has(r.id)?' dragging':''}" data-r="${esc(r.id)}" style="top:${it.y}px;height:${it.h}px;width:${W}px"><div class="g-c g-rn sticky0">${canDragRows()?`<span class="g-drag" title="Drag to reorder" aria-hidden="true">${ic('grip-vertical')}</span>`:''}${color?`<span class="g-color" style="background:var(--s-${color})"></span>`:''}<span class="g-num">${it.i}</span>${S.canWrite?`<input type="checkbox" class="g-chk" ${sel?'checked':''} aria-label="Select record">`:''}<button class="g-exp${cmtCount(r.id)?' has-c':''}" data-act="expand" aria-label="Expand record" title="Expand record">${ic('maximize-2')}</button>${cmtBadge(r.id)}</div>`;
    G.cols.forEach((f,i)=>{const a=act&&U.active.fid===f.id;h+=`<div class="g-c ft-${f.type}${i===0?' prim sticky1':''}${a?' active':''}${isComputed(f)?' ro':''}${G.tint?.[f.id]||''}${inRng(ri,i)?' in-rng':''}" data-f="${esc(f.id)}" style="width:${colW(v,f,t)}px${i===0?';left:'+RN_W+'px':''}">${(h=>i===0?clCell(r,h):h)(G.chipWrap&&CHIP_T.has(f.type)?`<div class="g-chips">${cellHTML(r,f,'grid')}</div>`:cellHTML(r,f,'grid'))}</div>`;});
    return h+'</div>';
  }
  if(it.k==='a')return `<div class="g-add" data-act="add-row" data-i="${idx}" style="top:${it.y}px;height:${it.h}px;width:${W}px" title="Add record"><div class="g-add-in sticky0" style="width:${RN_W+colW(v,G.cols[0],t)}px">${ic('plus')}</div><div class="g-add-rest" style="width:${G.dataW-RN_W-colW(v,G.cols[0],t)}px"></div></div>`;
  return `<div class="g-grp d${it.depth}" data-path="${esc(it.path)}" style="top:${it.y}px;height:${it.h}px;width:${G.dataW}px"><div class="g-grp-in sticky0" style="width:${grpW()}px"><span class="g-grp-t">${ic(it.col?'chevron-right':'chevron-down')}</span><div class="g-grp-lbl"><span class="g-grp-fn">${esc(it.f.name)}</span><span class="g-grp-v">${groupLabel(it.gr.rep,it.f,it.gr.key)}</span></div><span class="g-grp-n" title="${it.count} record${it.count===1?'':'s'}">${it.count}</span></div></div>`;
}
// ----- cell range: U.active is the anchor, U.rangeEnd the far corner (shift-click, shift+arrows, click-drag) -----
function rangeBounds(){
  const a=U.active,b=U.rangeEnd;if(!a||!b||!G.ri||!G.cols)return null;
  const r1=G.ri.get(a.rid),r2=G.ri.get(b.rid),c1=G.cols.findIndex(f=>f.id===a.fid),c2=G.cols.findIndex(f=>f.id===b.fid);
  if(r1==null||r2==null||c1<0||c2<0||(r1===r2&&c1===c2))return null;
  return {r1:Math.min(r1,r2),r2:Math.max(r1,r2),c1:Math.min(c1,c2),c2:Math.max(c1,c2)};
}
const inRng=(ri,ci)=>{const b=G.rng;return !!b&&ri>=b.r1&&ri<=b.r2&&ci>=b.c1&&ci<=b.c2;};
function setRangeEnd(rid,fid){U.rangeEnd={rid,fid};G.rng=rangeBounds();if(!G.rng)U.rangeEnd=null;gridPaint(true);}
// a range covering every record marks its columns' headers as selected
function paintColSel(){
  const b=G.rng,full=!!b&&b.r1===0&&b.r2===G.recIt.length-1;
  G.head?.querySelectorAll('.g-hc[data-f]').forEach(h=>{const ci=G.cols.findIndex(f=>f.id===h.dataset.f);h.classList.toggle('col-sel',full&&ci>=b.c1&&ci<=b.c2);});
}
// clicking a header selects its whole column; shift-click stretches the selection across to it
function selectColumn(fid,extend){
  if(!G.recIt?.length)return;if(G.ed)commitEditor(true);
  const first=G.recIt[0].rec.id,last=G.recIt.at(-1).rec.id;
  const from=extend&&U.active&&G.cols.some(f=>f.id===U.active.fid)?U.active.fid:fid;
  setActive(first,from,false);
  if(G.recIt.length>1||from!==fid)setRangeEnd(last,fid);
  G.sc.focus({preventScroll:true});
}
function clearRange(){if(!U.rangeEnd&&!G.rng)return;U.rangeEnd=null;G.rng=null;gridPaint(true);}
function extendRange(dr,dc){
  const from=U.rangeEnd||U.active;let ri=G.ri.get(from.rid),ci=G.cols.findIndex(f=>f.id===from.fid);if(ri==null||ci<0)return;
  ri=clamp(ri+dr,0,G.recIt.length-1);ci=clamp(ci+dc,0,G.cols.length-1);
  const rid=G.recIt[ri].rec.id,fid=G.cols[ci].id;setRangeEnd(rid,fid);scrollToCell(rid,fid);
}
// rows of {rec,f} covered by the range, or just the active cell
function rangeGrid(){
  const b=G.rng;if(!b){const r=S.records.get(U.active.rid),f=FIELDS.get(U.active.fid);return r&&f?[[{rec:r,f}]]:[];}
  const out=[];for(let r=b.r1;r<=b.r2;r++){const row=[];for(let c=b.c1;c<=b.c2;c++)row.push({rec:G.recIt[r].rec,f:G.cols[c]});out.push(row);}return out;
}
function copyCells(){
  const g=rangeGrid();const n=g.length*(g[0]?.length||0);if(!n)return;
  const s=g.map(row=>row.map(x=>disp(x.rec,x.f).replace(/[\t\n\r]+/g,' ')).join('\t')).join('\n');
  navigator.clipboard?.writeText(s).then(()=>toast(n>1?`Copied ${n} cells`:'Copied cell'),()=>toast('Couldn’t copy in this browser'));
}
function clearCells(){
  if(!S.canWrite||!U.active)return;
  const list=rangeGrid().flat().filter(x=>!isComputed(x.f)).map(x=>({rid:x.rec.id,fid:x.f.id,value:emptyFor(x.f)}));
  if(list.length)setCells(list,list.length>1?'clear cells':'clear cell');
}
const emptyFor=f=>f.type==='checkbox'?false:(f.type==='link'||f.type==='multipleSelect'||f.type==='attachment'||f.type==='user')?[]:null;
function startCellDrag(rid,fid){
  let moved=false;
  const mv=ev=>{
    const el=document.elementFromPoint(ev.clientX,ev.clientY)?.closest?.('.g-row .g-c[data-f]');if(!el)return;
    const r2=el.parentNode.dataset.r,f2=el.dataset.f;if(!moved&&r2===rid&&f2===fid)return;
    if(!moved){moved=true;G.downWasActive=false;document.body.classList.add('g-selecting');}
    const cur=U.rangeEnd;if(r2===rid&&f2===fid){if(cur)clearRange();return;}
    if(!cur||cur.rid!==r2||cur.fid!==f2)setRangeEnd(r2,f2);
  };
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',up);document.body.classList.remove('g-selecting');};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',up);
}
// ----- multiple select: the selected cell shows its chips with ×, a + to add, and expand (grows downward over the rows below) -----
function msTarget(){
  const a=U.active;if(!a||G.rng||G.ed||!S.canWrite||!G.cv)return null;
  const f=FIELDS.get(a.fid),rec=S.records.get(a.rid);if(!f||!rec||!['multipleSelect','attachment'].includes(f.type)||isComputed(f))return null;
  const cell=cellEl(a.rid,a.fid);return cell?{f,rec,cell}:null;
}
function paintMS(){
  const t=msTarget();
  if(!t){if(G.ms){G.ms.remove();G.ms=null;}return;}
  let el=G.ms;
  if(!el||!el.isConnected){el=document.createElement('div');el.className='g-ms';G.cv.appendChild(el);G.ms=el;bindMS(el);}
  el.dataset.r=t.rec.id;el.dataset.f=t.f.id;
  const exp=`<button class="g-ms-exp" data-msexp aria-label="Expand record" title="Expand record">${ic('maximize-2')}</button>`;
  // attachments: thumbnails open the viewer, a tile adds files, and an empty cell says files can be dropped on it
  const atts=t.f.type==='attachment'?(val(t.rec,t.f)||[]):null;
  const ids=atts?[]:(val(t.rec,t.f)||[]);
  el.classList.toggle('g-at',!!atts);
  const html=atts?atts.map((a,i)=>{const u=safeImg(a.url);return `<button class="g-at-th" data-atview="${i}" title="${esc(a.name||'File')}" aria-label="Open ${esc(a.name||'file')}">${/^image\//.test(a.type||'')&&u?`<img src="${esc(u)}" alt="">`:`<span class="af">${esc(attExt(a))}</span>`}</button>`;}).join('')
      +`<button class="g-ms-add" data-atadd aria-label="Add files" title="Add files">${ic('file-plus')}</button>`+(atts.length?'':`<span class="g-at-hint">${ic('circle-arrow-down')}Drop files here</span>`)+exp
    :ids.map(id=>choiceOf(t.f,id)).filter(Boolean).map(c=>`<span class="pill c-${esc(c.color||'gray')}">${esc(c.name)}<button class="pill-x" data-msrm="${esc(c.id)}" aria-label="Remove ${esc(c.name)}">${ic('x')}</button></span>`).join('')
    +`<button class="g-ms-add" data-msadd aria-label="Add option" title="Add option">${ic('plus')}</button>`+exp;
  if(el._h!==html){el._h=html;el.innerHTML=html;}
  const cr=G.cv.getBoundingClientRect(),r=t.cell.getBoundingClientRect(),st=el.style;
  st.left=(r.left-cr.left)+'px';st.top=(r.top-cr.top)+'px';st.width=r.width+'px';st.minHeight=r.height+'px';
  // it sits above the active cell, so trim whatever slides under the frozen columns when scrolled sideways
  const fzEdge=G.sc.getBoundingClientRect().left+RN_W+(G.cols[0]?colW(G.v,G.cols[0],G.t):0),cut=Math.max(0,fzEdge-r.left);
  st.clipPath=cut?`inset(-4px -4px -4px ${cut}px)`:'';
}
// upload into an attachment cell (from the file picker when files is null), appending to what's there
async function addCellFiles(rid,fid,files){
  files=files||await pickFiles();const up=await uploadFiles(files);if(!up.length)return;
  const f=FIELDS.get(fid);setCell(rid,fid,[...(val(S.records.get(rid),f)||[]),...up],'add files');
}
function openMSPicker(init){
  const t=msTarget();if(!t)return;paintMS();
  const rid=t.rec.id,fid=t.f.id;
  openChoicePicker(G.ms||t.cell,fid,()=>val(S.records.get(rid),FIELDS.get(fid)),v=>setCell(rid,fid,v),init,{cellMode:true});
}
function bindMS(el){
  el.addEventListener('pointerdown',e=>{e.stopPropagation();if(e.target.closest('button'))e.preventDefault();});
  el.addEventListener('dblclick',e=>e.stopPropagation());
  el.addEventListener('dragover',e=>{if(el.classList.contains('g-at')&&e.dataTransfer?.types?.includes('Files')){e.preventDefault();el.classList.add('over');}});
  el.addEventListener('dragleave',e=>{if(!el.contains(e.relatedTarget))el.classList.remove('over');});
  el.addEventListener('drop',e=>{if(!el.classList.contains('g-at'))return;e.preventDefault();el.classList.remove('over');addCellFiles(el.dataset.r,el.dataset.f,[...e.dataTransfer.files]);});
  el.addEventListener('click',e=>{
    e.stopPropagation();const rid=el.dataset.r,fid=el.dataset.f;
    const rm=e.target.closest('[data-msrm]');
    if(rm){closePop();setCell(rid,fid,(val(S.records.get(rid),FIELDS.get(fid))||[]).filter(x=>x!==rm.dataset.msrm));return;}
    if(e.target.closest('[data-msexp]')){closePop();openRecord(rid,{list:visibleOrder()});return;}
    if(el.classList.contains('g-at')){
      const f=FIELDS.get(fid);const list=()=>val(S.records.get(rid),f)||[];
      const th=e.target.closest('[data-atview]');
      if(th){openAttViewer(list(),+th.dataset.atview,{remove:i=>setCell(rid,fid,list().filter((_,j)=>j!==i))});return;}
      if(e.target.closest('[data-atadd]'))addCellFiles(rid,fid,null);
      return;
    }
    togglePop(el,()=>openMSPicker());
  });
}
const cellEl=(rid,fid)=>G.rows?.querySelector(`.g-row[data-r="${CSS.escape(rid)}"] .g-c[data-f="${CSS.escape(fid)}"]`);
function setActive(rid,fid,scroll){
  clearRange();const prev=U.active;U.active={rid,fid};
  if(prev)cellEl(prev.rid,prev.fid)?.classList.remove('active');
  cellEl(rid,fid)?.classList.add('active');
  if(scroll)scrollToCell(rid,fid);
  paintMS();
}
function clearActive(){clearRange();if(U.active)cellEl(U.active.rid,U.active.fid)?.classList.remove('active');U.active=null;paintMS();}
function scrollToCell(rid,fid){
  const it=G.items.find(x=>x.k==='r'&&x.rec.id===rid);if(!it)return;
  const sc=G.sc;const top=it.y,bot=it.y+it.h;const vh=sc.clientHeight-HEAD_H-FOOT_H;
  if(top<sc.scrollTop)sc.scrollTop=top;else if(bot>sc.scrollTop+vh)sc.scrollTop=bot-vh;
  const ci=G.cols.findIndex(f=>f.id===fid);
  if(ci>0){const x=G.colX[ci],w=colW(G.v,G.cols[ci],G.t),frozen=RN_W+colW(G.v,G.cols[0],G.t);if(x-sc.scrollLeft<frozen)sc.scrollLeft=x-frozen;else if(x+w-sc.scrollLeft>sc.clientWidth)sc.scrollLeft=x+w-sc.clientWidth;}
  gridPaint(false);
}
function moveActive(dr,dc){
  if(!U.active)return;const recs=G.items.filter(it=>it.k==='r');
  let ri=recs.findIndex(it=>it.rec.id===U.active.rid),ci=G.cols.findIndex(f=>f.id===U.active.fid);if(ri<0||ci<0)return;
  if(dc&&ci+dc>=G.cols.length&&ri<recs.length-1&&dr===0&&dc===1){ri++;ci=0;}
  else if(dc&&ci+dc<0&&ri>0&&dc===-1){ri--;ci=G.cols.length-1;}
  else{ri=clamp(ri+dr,0,recs.length-1);ci=clamp(ci+dc,0,G.cols.length-1);}
  setActive(recs[ri].rec.id,G.cols[ci].id,true);
}
function addRowFromGrid(preset){
  const r=createRecord(G.t.id,preset||{});if(!r)return;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{gridCompute();gridPaint(true);const pf=G.cols[0];setActive(r.id,pf.id,true);if(!isComputed(pf))beginEdit(r.id,pf.id,'');}));
}
function beginEdit(rid,fid,init){
  const f=FIELDS.get(fid),rec=S.records.get(rid);if(!f||!rec||isComputed(f)||!S.canWrite)return;
  const cell=cellEl(rid,fid);if(!cell)return;
  const get=()=>val(S.records.get(rid),FIELDS.get(fid)),set=v=>setCell(rid,fid,v);
  switch(f.type){
    case 'checkbox':setCell(rid,fid,!val(rec,f));return;
    case 'rating':return;
    case 'multipleSelect':if(msTarget()){openMSPicker(init);return;}openChoicePicker(cell,fid,get,set,init);return;
    case 'singleSelect':openChoicePicker(cell,fid,get,set,init);return;
    case 'link':openLinkPicker(fid,get,set);return;
    case 'user':openUserPicker(cell,get,set,FIELDS.get(fid)?.options?.single);return;
    case 'attachment':if(msTarget()){addCellFiles(rid,fid,null);return;}openAttachPicker(cell,get,set);return;
  }
  openInlineEditor(cell,rec,f,init);
}
function openInlineEditor(cell,rec,f,init){
  commitEditor();
  if(isRich(f))return openRichEditor(rec,f,init);
  const long=f.type==='longText';
  const ed=document.createElement(long?'textarea':'input');
  if(f.type==='date')ed.type=f.options?.includeTime?'datetime-local':'date';
  else if(!long){ed.type='text';if(['number','currency','percent'].includes(f.type))ed.inputMode='decimal';}
  ed.className='g-ed'+(long?' long':'');ed.spellcheck=long;
  const orig=editString(rec,f);ed.value=init!=null&&f.type!=='date'?init:orig;
  G.cv.appendChild(ed);G.ed={el:ed,rid:rec.id,fid:f.id,orig};
  positionEditor();ed.focus({preventScroll:true});
  if(init==null){if(f.type!=='date')ed.select();}else{const n=ed.value.length;try{ed.setSelectionRange(n,n);}catch{}}
  ed.addEventListener('keydown',e=>{
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();cancelEditor();}
    else if(e.key==='Enter'&&!(long&&e.shiftKey)&&!e.isComposing){e.preventDefault();commitEditor();}
    else if(e.key==='Tab'){e.preventDefault();commitEditor();moveActive(0,e.shiftKey?-1:1);}
  });
  ed.addEventListener('blur',()=>{if(G.ed&&G.ed.el===ed)commitEditor(true);});
}
// rich long text: a formatting editor over the cell. Enter saves, Shift+Enter starts a new line or list item
function openRichEditor(rec,f,init){
  const w=document.createElement('div');w.className='g-ed long g-rt';
  w.innerHTML=rtEditorHTML(init!=null?rtEsc(init):editString(rec,f),{label:f.name});
  const ed=$('.rt-ed',w);G.cv.appendChild(w);
  G.ed={el:w,rid:rec.id,fid:f.id,orig:rtToMd(ed),val:()=>rtToMd(ed)};
  positionEditor();ed.focus({preventScroll:true});rtCaretEnd(ed);
  rtBind(w,null);
  w.addEventListener('keydown',e=>{
    if(e.target.closest('.rt-linkbar'))return;
    e.stopPropagation();
    if(e.key==='Escape'){e.preventDefault();cancelEditor();}
    else if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(e.shiftKey)document.execCommand('insertParagraph');else commitEditor();}
    else if(e.key==='Tab'){e.preventDefault();commitEditor();moveActive(0,e.shiftKey?-1:1);}
  });
  w.addEventListener('focusout',e=>{if(!w.contains(e.relatedTarget)&&G.ed&&G.ed.el===w)commitEditor(true);});
}
function positionEditor(){
  const ed=G.ed;if(!ed)return;const cell=cellEl(ed.rid,ed.fid);if(!cell){commitEditor(true);return;}
  const cr=G.cv.getBoundingClientRect(),r=cell.getBoundingClientRect();const s=ed.el.style;
  s.left=(r.left-cr.left)+'px';s.top=(r.top-cr.top)+'px';s.width=Math.max(r.width,ed.el.classList.contains('long')?340:140)+'px';s.minHeight=r.height+'px';s.height=ed.el.classList.contains('long')?'':r.height+'px';
}
function commitEditor(noFocus){
  const ed=G.ed;if(!ed)return;G.ed=null;const f=FIELDS.get(ed.fid);const v=ed.val?ed.val():ed.el.value;ed.el.remove();
  if(f&&v!==ed.orig){const pv=parseInput(v,f);if(pv===undefined)toast(`“${v}” isn’t a valid ${FT[f.type].label.toLowerCase()}`);else setCell(ed.rid,ed.fid,pv);}
  if(!noFocus)G.sc?.focus({preventScroll:true});
}
function cancelEditor(){const ed=G.ed;if(!ed)return;G.ed=null;ed.el.remove();G.sc?.focus({preventScroll:true});}
function bindGrid(){
  const sc=G.sc;
  sc.addEventListener('scroll',()=>{if(!G.raf)G.raf=requestAnimationFrame(()=>{G.raf=0;gridPaint(false);if(G.ed)positionEditor();paintMS();});sc.classList.toggle('scrolled-x',sc.scrollLeft>0);},{passive:true});
  const gridRO=new ResizeObserver(()=>{if(G.v&&G.vw!==innerWidth&&(isPhone()||RN_W!==rnW())){gridCompute();gridHead();gridFoot();}gridPaint(true);});gridRO.observe(sc);
  sc.addEventListener('pointerdown',gridDown);
  sc.addEventListener('click',gridClick);
  sc.addEventListener('dblclick',e=>{const c=e.target.closest('.g-c[data-f]');if(c&&!e.target.closest('.chk,[data-star]')&&!(isPhone()&&c.dataset.f===G.t.primaryFieldId))beginEdit(c.parentNode.dataset.r,c.dataset.f);const hc=e.target.closest('.g-hc[data-f]');if(hc&&S.canWrite&&!e.target.closest('button,.g-rs'))openFieldEditor(hc,{tableId:G.t.id,fieldId:hc.dataset.f});});
  sc.addEventListener('contextmenu',e=>{
    const row=e.target.closest('.g-row');if(row){e.preventDefault();const c=e.target.closest('.g-c[data-f]');if(c&&!inRng(G.ri.get(row.dataset.r),G.cols.findIndex(f=>f.id===c.dataset.f)))setActive(row.dataset.r,c.dataset.f);rowMenu({left:e.clientX,right:e.clientX,top:e.clientY,bottom:e.clientY},row.dataset.r);return;}
    const hc=e.target.closest('.g-hc[data-f]');if(hc){e.preventDefault();fieldMenu(hc,hc.dataset.f);}
  });
  sc.addEventListener('change',e=>{
    if(e.target.matches('.g-chk')){const rid=e.target.closest('.g-row').dataset.r;e.target.checked?U.sel.add(rid):U.sel.delete(rid);e.target.closest('.g-row').classList.toggle('is-sel',e.target.checked);gridHead();renderBar();}
    else if(e.target.matches('.g-all')){if(e.target.checked)G.recs.forEach(r=>U.sel.add(r.id));else U.sel.clear();gridPaint(true);renderBar();}
  });
}
function gridDown(e){
  if(e.button!==0)return;const tg=e.target;
  if(tg.closest('.g-drag')){startRowDrag(e,tg.closest('.g-row'));return;}
  if(tg.closest('.g-rs')){startResize(e,tg.closest('.g-hc'));return;}
  const hc=tg.closest('.g-hc[data-f]');if(hc&&!tg.closest('button')){if(S.canWrite&&hc.dataset.f!==G.t.primaryFieldId)startColDrag(e,hc);else selectColumn(hc.dataset.f,e.shiftKey);return;}
  const c=tg.closest('.g-c[data-f]');
  // empty space deselects: the canvas, the blank stretch to the right of a row or add-row (both are wider than their cells), group headers
  const blank=tg.classList.contains('g-row')||tg.classList.contains('g-add');
  if(!c&&(blank||!tg.closest('.g-row,.g-hc,.g-fc,.g-add,.g-ed'))){if(G.ed)commitEditor(true);clearActive();if(blank)e.preventDefault();return;}
  if(c&&e.shiftKey&&U.active&&!G.ed&&S.records.has(U.active.rid)){e.preventDefault();G.downWasActive=false;setRangeEnd(c.parentNode.dataset.r,c.dataset.f);return;}
  if(c){const rid=c.parentNode.dataset.r,fid=c.dataset.f;G.downWasActive=!!U.active&&U.active.rid===rid&&U.active.fid===fid&&!G.ed;if(G.ed&&!(G.ed.rid===rid&&G.ed.fid===fid))commitEditor(true);setActive(rid,fid);if(!G.ed)startCellDrag(rid,fid);if(!G.ed)setTimeout(()=>{if(!G.ed&&!POP&&!MODALS.length)G.sc.focus({preventScroll:true});},0);}
}
function gridClick(e){
  const tg=e.target;const ab=tg.closest('[data-act]');const act=ab?.dataset.act;
  if(act==='expand'){openRecord(tg.closest('.g-row').dataset.r,{list:visibleOrder()});return;}
  if(act==='add-row'&&tg===ab)return; // the blank tail past the last column
  if(act==='add-row'){addRowFromGrid(G.items[+ab.dataset.i]?.preset||{});return;}
  if(act==='add-row-end'){const last=[...G.items].reverse().find(x=>x.k==='a');addRowFromGrid(last?.preset||{});return;}
  if(act==='field-menu'){const hc=tg.closest('.g-hc');togglePop(ab,()=>fieldMenu(ab,hc.dataset.f));return;}
  if(act==='add-field'){openFieldEditor(ab,{tableId:G.t.id,viewId:G.v.id});return;}
  const grp=tg.closest('.g-grp');if(grp){const k=G.v.id+grp.dataset.path;U.collapsed.has(k)?U.collapsed.delete(k):U.collapsed.add(k);gridCompute();gridPaint(true);return;}
  const fc=tg.closest('.g-fc[data-f]');if(fc){togglePop(fc,()=>popSummary(fc,fc.dataset.f));return;}
  if(tg.closest('.g-chk,.g-all'))return;
  // touch has no hover to show the checkbox, so tapping the row number selects the row
  const rn=TOUCH&&S.canWrite&&!ab&&tg.closest('.g-c.g-rn');if(rn){const rid=rn.parentNode.dataset.r;U.sel.has(rid)?U.sel.delete(rid):U.sel.add(rid);gridHead();gridPaint(true);renderBar();return;}
  if(e.shiftKey&&G.rng)return;
  const c=tg.closest('.g-c[data-f]');if(!c)return;
  const rid=c.parentNode.dataset.r,fid=c.dataset.f,f=FIELDS.get(fid);if(!f)return;
  if(isPhone()&&fid===G.t.primaryFieldId){openRecord(rid,{list:visibleOrder()});return;}// no room for the expand button there
  if(f.type==='checkbox'&&S.canWrite&&tg.closest('.chk')){setCell(rid,fid,!val(S.records.get(rid),f));return;}
  if(f.type==='rating'&&S.canWrite){const st=tg.closest('[data-star]');if(st){const n=+st.dataset.star,cur=val(S.records.get(rid),f)||0;setCell(rid,fid,cur===n?null:n);return;}}
  const chip=tg.closest('.lchip');if(chip&&G.downWasActive){openRecord(chip.dataset.rid);return;}
  // a link in an already-selected cell opens it (the cell shows it blue); clicking beside the text still edits
  if(G.downWasActive&&tg.closest('.lnk')&&(f.type==='email'||f.type==='url')){const v=val(S.records.get(rid),f);const u=f.type==='email'?'mailto:'+v:safeUrl(v);if(u){const a=document.createElement('a');a.href=u;if(f.type==='url'){a.target='_blank';a.rel='noopener noreferrer';}a.click();}return;}
  if(G.downWasActive)beginEdit(rid,fid);
}
function gridKey(e){
  if(!U.active||!G.sc||!document.contains(G.sc))return false;
  const {rid,fid}=U.active;const mod=e.metaKey||e.ctrlKey;
  if(!S.records.has(rid)){U.active=null;return false;}
  switch(e.key){
    case 'ArrowUp':e.shiftKey?extendRange(-1,0):moveActive(-1,0);return true;case 'ArrowDown':e.shiftKey?extendRange(1,0):moveActive(1,0);return true;
    case 'ArrowLeft':e.shiftKey?extendRange(0,-1):moveActive(0,-1);return true;case 'ArrowRight':e.shiftKey?extendRange(0,1):moveActive(0,1);return true;
    case 'Tab':moveActive(0,e.shiftKey?-1:1);return true;
    case 'Enter':clearRange();beginEdit(rid,fid);return true;
    case 'Escape':G.rng?clearRange():clearActive();return true;
    case ' ':openRecord(rid,{list:visibleOrder()});return true;
    case 'Backspace':case 'Delete':clearCells();return true;
  }
  if(mod&&(e.key==='c'||e.key==='C')){copyCells();return true;}
  if(!mod&&!e.altKey&&e.key.length===1&&S.canWrite){
    const f=FIELDS.get(fid);if(!f)return false;
    if(['text','longText','number','currency','percent','email','url','phone','singleSelect','multipleSelect'].includes(f.type)){clearRange();beginEdit(rid,fid,e.key);return true;}
  }
  return false;
}
function pasteGrid(text){
  if(!U.active||!guard())return;
  const rows=text.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n').map(l=>l.split('\t'));
  if(rows.length===1&&rows[0].length===1&&G.rng){const list=[];for(const x of rangeGrid().flat()){if(isComputed(x.f))continue;const v=parseInput(rows[0][0],x.f,{create:true});if(v!==undefined)list.push({rid:x.rec.id,fid:x.f.id,value:v});}if(list.length){setCells(list,'paste');toast(`Pasted into ${list.length} cells`);}return;}
  if(rows.length===1&&rows[0].length===1){const f=FIELDS.get(U.active.fid);if(!f||isComputed(f))return;const v=parseInput(rows[0][0],f,{create:true});if(v!==undefined)setCell(U.active.rid,f.id,v,'paste');return;}
  const recIt=G.items.filter(it=>it.k==='r');const ri=G.rng?G.rng.r1:recIt.findIndex(it=>it.rec.id===U.active.rid),ci=G.rng?G.rng.c1:G.cols.findIndex(f=>f.id===U.active.fid);if(ri<0||ci<0)return;
  const list=[],fresh=[];
  rows.forEach((row,i)=>{const rec=recIt[ri+i]?.rec;const vals={};row.forEach((txt,j)=>{const f=G.cols[ci+j];if(!f||isComputed(f))return;const v=parseInput(txt,f,{create:true});if(v===undefined)return;if(rec)list.push({rid:rec.id,fid:f.id,value:v});else vals[f.id]=v;});if(!rec&&Object.keys(vals).length)fresh.push(vals);});
  if(list.length)setCells(list,'paste');
  for(const vals of fresh)createRecord(G.t.id,vals,{label:'paste'});
  toast(`Pasted ${rows.length} row${rows.length>1?'s':''}${fresh.length?`, ${fresh.length} new`:''}`);
}
function startResize(e,hc){
  e.preventDefault();e.stopPropagation();const fid=hc.dataset.f,x0=e.clientX,w0=hc.offsetWidth;let w=w0;
  const mv=ev=>{w=clamp(w0+ev.clientX-x0,70,900);G.v={...G.v,widths:{...(G.v.widths||{}),[fid]:w}};gridCompute();gridHead();gridFoot();gridPaint(true);};
  const up=()=>{removeEventListener('pointermove',mv);removeEventListener('pointerup',up);if(w!==w0)updateView(G.v.id,{widths:{[fid]:w}});};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);
}
function startColDrag(e,hc){
  const fid=hc.dataset.f;if(fid===G.t.primaryFieldId)return;const x0=e.clientX;let d=null;
  const mv=ev=>{
    if(!d){if(Math.abs(ev.clientX-x0)<6)return;const f=FIELDS.get(fid);const gh=document.createElement('div');gh.className='g-ghost';gh.innerHTML=`${ic(FT[f?.type]?.icon||'circle-help')}<span>${esc(f?.name||'')}</span>`;gh.style.width=Math.min(260,Math.max(120,hc.offsetWidth))+'px';hc.classList.add('g-hc-drag');const ind=document.createElement('div');ind.className='g-ind';G.cv.append(gh,ind);d={gh,ind,target:null};document.body.style.cursor='grabbing';}
    const cr=G.cv.getBoundingClientRect();const x=ev.clientX-cr.left;let idx=G.cols.length;
    for(let i=1;i<G.cols.length;i++){if(x<G.colX[i]+colW(G.v,G.cols[i],G.t)/2){idx=i;break;}}
    d.target=G.cols[idx]?.id||null;
    const lx=idx<G.cols.length?G.colX[idx]:G.colX.at(-1)+colW(G.v,G.cols.at(-1),G.t);
    d.ind.style.left=(lx-1)+'px';d.ind.style.top=G.sc.scrollTop+'px';d.ind.style.height=G.sc.clientHeight+'px';d.gh.style.left=(x-Math.min(60,d.gh.offsetWidth/2))+'px';d.gh.style.top=(G.sc.scrollTop+3)+'px';
  };
  const up=()=>{
    removeEventListener('pointermove',mv);removeEventListener('pointerup',up);document.body.style.cursor='';
    if(!d){selectColumn(fid,e.shiftKey);return;}hc.classList.remove('g-hc-drag');d.gh.remove();d.ind.remove();if(d.target===fid)return;
    const ids=orderedFields(G.v,G.t).slice(1).map(f=>f.id).filter(id=>id!==fid);
    const at=d.target?ids.indexOf(d.target):ids.length;ids.splice(at<0?ids.length:at,0,fid);
    updateView(G.v.id,{fieldOrder:ids});
  };
  addEventListener('pointermove',mv);addEventListener('pointerup',up);
}
function fieldMenu(anchor,fid){
  const f=FIELDS.get(fid),t=curTable(),v=curView();if(!f||!t||!v)return;
  const prim=f.id===t.primaryFieldId;const [a,z]=sortLabels(f);
  openMenu(anchor,[
    S.canWrite&&{icon:'pencil',label:'Edit field',fn:()=>openFieldEditor(anchor,{tableId:t.id,fieldId:fid})},
    S.canWrite&&{icon:'copy',label:'Duplicate field',fn:()=>duplicateField(t.id,fid,v.id)},
    S.canWrite&&!prim&&{icon:'arrow-left',label:'Insert left',fn:()=>openFieldEditor(anchor,{tableId:t.id,viewId:v.id,ref:fid,side:'left'})},
    S.canWrite&&{icon:'arrow-right',label:'Insert right',fn:()=>openFieldEditor(anchor,{tableId:t.id,viewId:v.id,ref:fid,side:'right'})},
    S.canWrite&&{sep:true},
    {icon:'arrow-down-a-z',label:`Sort ${a}`,fn:()=>updateView(v.id,{sorts:[{fieldId:fid,dir:'asc'}]})},
    {icon:'arrow-down-z-a',label:`Sort ${z}`,fn:()=>updateView(v.id,{sorts:[{fieldId:fid,dir:'desc'}]})},
    {icon:'funnel',label:'Filter by this field',fn:()=>{const k=kindOf(f);const op=OPS[k][0][0];const items=[...(v.filters?.items||[]),{fieldId:fid,op,value:k==='bool'?true:null}];updateView(v.id,{filters:{conj:v.filters?.conj||'and',items}});setTimeout(()=>{const b=$('[data-act=filter]');if(b)popFilter(b);},30);}},
    v.type==='grid'&&{icon:'rows-3',label:'Group by this field',fn:()=>updateView(v.id,{groups:[{fieldId:fid,dir:'asc'}]})},
    !prim&&{sep:true},
    !prim&&{icon:'eye-off',label:'Hide field',fn:()=>updateView(v.id,{hidden:[...new Set([...(v.hidden||[]),fid])]})},
    S.canWrite&&!prim&&{icon:'trash-2',label:'Delete field',danger:true,fn:()=>deleteField(t.id,fid)},
  ].filter(Boolean));
}
function rowMenu(anchor,rid){
  const v=curView();const sorted=(v?.sorts||[]).length>0;
  const b=G.rng,nCells=b?(b.r2-b.r1+1)*(b.c2-b.c1+1):0;
  const rngRows=b?G.recIt.slice(b.r1,b.r2+1).map(it=>it.rec.id):[];
  // records to delete: checked rows if this row is checked, else the rows the cell range covers
  const delIds=U.sel.size>1&&U.sel.has(rid)?[...U.sel]:rngRows.length>1?rngRows:[rid];
  if(b)return openMenu(anchor,[
    {icon:'copy',label:`Copy ${nCells} cells`,fn:copyCells},
    S.canWrite&&{icon:'eraser',label:`Clear ${nCells} cells`,fn:clearCells},
    {sep:true},
    {icon:'maximize-2',label:'Expand record',fn:()=>openRecord(rid,{list:visibleOrder()})},
    S.canWrite&&{sep:true},
    S.canWrite&&{icon:'trash-2',label:delIds.length>1?`Delete ${delIds.length} records`:'Delete record',danger:true,fn:()=>deleteRecords(delIds)},
  ].filter(Boolean));
  const multi=delIds.length>1;
  // a record inserted in a group belongs to that group
  const preset=G.recIt?.[G.ri.get(rid)]?.preset||{};
  openMenu(anchor,[
    {icon:'maximize-2',label:'Expand record',fn:()=>openRecord(rid,{list:visibleOrder()})},
    S.canWrite&&{icon:'arrow-up-to-line',label:'Insert record above',disabled:sorted,fn:()=>insertNear(rid,-1,preset)},
    S.canWrite&&{icon:'arrow-down-to-line',label:'Insert record below',disabled:sorted,fn:()=>insertNear(rid,1,preset)},
    S.canWrite&&{icon:'copy',label:'Duplicate record',fn:()=>duplicateRecord(rid)},
    {icon:'clipboard-list',label:'Copy record as text',fn:()=>copyRecordText(rid)},
    S.canWrite&&{sep:true},
    S.canWrite&&{icon:'trash-2',label:multi?`Delete ${delIds.length} selected records`:'Delete record',danger:true,fn:()=>deleteRecords(delIds)},
  ].filter(Boolean));
}
function copyRecordText(rid){
  const r=S.records.get(rid);if(!r)return;const t=S.tables.get(r.t);
  const txt=orderedFields(curView()?.tableId===t.id?curView():null,t).map(f=>`${f.name}: ${disp(r,f)}`).join('\n');
  navigator.clipboard?.writeText(txt).then(()=>toast('Copied record'),()=>toast('Couldn’t copy in this browser'));
}

// ===== Manual row order (drag handle). A sort decides the order, so dragging is off while one is set.
function canDragRows(){const v=G.v;return S.canWrite&&!(v.sorts||[]).some(x=>FIELDS.get(x.fieldId))&&!U.search;}
function startRowDrag(e,row){
  if(!row||!canDragRows())return;e.preventDefault();
  const rid=row.dataset.r;const sc=G.sc;const y0=e.clientY;let moved=false,drop=null,raf=0,lastY=y0;
  // grabbing a selected row drags every selected row, in this view's order
  const vis=G.items.filter(it=>it.k==='r').map(it=>it.rec.id);
  const ids=U.sel.size>1&&U.sel.has(rid)?vis.filter(id=>U.sel.has(id)):[rid];
  const line=document.createElement('div');line.className='g-dropline';
  const ghost=document.createElement('div');ghost.className='g-rowghost';ghost.textContent=ids.length>1?`${ids.length} records`:primaryText(S.records.get(rid));
  const contentY=cy=>cy-sc.getBoundingClientRect().top+sc.scrollTop-HEAD_H;
  const locate=cy=>{
    const y=contentY(cy);const recs=G.items.filter(it=>it.k==='r');if(!recs.length)return null;
    let best=null;
    for(const it of recs){const mid=it.y+it.h/2;if(y<mid){best={it,before:true};break;}best={it,before:false};}
    // in a grouped view, stay within the group under the pointer
    return best;
  };
  const paint=()=>{
    raf=0;drop=locate(lastY);if(!drop){line.style.display='none';return;}
    const ly=drop.before?drop.it.y:drop.it.y+drop.it.h;line.style.display='';line.style.top=(HEAD_H+ly-1)+'px';line.style.width=G.totalW+'px';
    ghost.style.top=(lastY-14)+'px';ghost.style.left=(sc.getBoundingClientRect().left+RN_W)+'px';
  };
  const scrollTick=()=>{if(!moved)return;const b=sc.getBoundingClientRect();let d=0;if(lastY<b.top+HEAD_H+30)d=-12;else if(lastY>b.bottom-FOOT_H-30)d=12;if(d){sc.scrollTop+=d;paint();}G.dragScroll=requestAnimationFrame(scrollTick);};
  const mv=ev=>{lastY=ev.clientY;if(!moved){if(Math.abs(lastY-y0)<4)return;moved=true;G.cv.appendChild(line);document.body.appendChild(ghost);G.dragIds=new Set(ids);ids.forEach(id=>$(`.g-row[data-r="${CSS.escape(id)}"]`,G.cv)?.classList.add('dragging'));document.body.classList.add('is-dragging');scrollTick();}if(!raf)raf=requestAnimationFrame(paint);};
  const up=()=>{
    removeEventListener('pointermove',mv);removeEventListener('pointerup',up);removeEventListener('pointercancel',cancel);
    cancelAnimationFrame(G.dragScroll);line.remove();ghost.remove();document.body.classList.remove('is-dragging');G.dragIds=null;
    if(!moved)return;paint();line.remove();
    const d=drop;if(!d||ids.includes(d.it.rec.id))return gridPaint(true);
    if(ids.length>1)moveRecords(ids,d.it,d.before);else moveRecord(rid,d.it,d.before);
  };
  const cancel=()=>{moved=false;up();gridPaint(true);};
  addEventListener('pointermove',mv);addEventListener('pointerup',up);addEventListener('pointercancel',cancel);
}
// a record order value that lands between two neighbours (either may be missing); null if there's nothing to place against
function orderBetween(tid,rid,prev,next){
  let o;
  if(prev&&next)o=((prev.o??0)+(next.o??0))/2;else if(prev)o=(prev.o??0)+1;else if(next)o=(next.o??0)-1;else return null;
  // the table order is shared by every view: keep it strictly between the neighbors there too
  if(prev&&next&&!((prev.o??0)<o&&o<(next.o??0))){const all=recsOf(tid).filter(r=>r.id!==rid);const j=all.indexOf(next);const p2=all[j-1];o=p2?((p2.o??0)+(next.o??0))/2:(next.o??0)-1;}
  return o;
}
// move several records as a block, keeping their order, to just before/after the target
function moveRecords(ids,target,before){
  if(!guard())return;const v=G.v;const set=new Set(ids);
  const order=G.items.filter(it=>it.k==='r').map(it=>it.rec).filter(r=>!set.has(r.id));
  const ti=order.findIndex(r=>r.id===target.rec.id);const at=before?ti:ti+1;
  let prev=order[at-1];const next=order[at];
  txLabel('move records');const cells=[];
  for(const id of ids){
    const o=orderBetween(v.tableId,id,prev,next);if(o==null)return;
    patch('records',id,{o});prev={o};
    const rec=S.records.get(id);
    for(const [fid,val0] of Object.entries(target.preset||{})){const f=FIELDS.get(fid);if(!f||isComputed(f))continue;if(!sameVal(raw(rec,f)??null,val0??null))cells.push({rid:id,fid,value:val0});}
  }
  if(cells.length)setCells(cells,'move records');
  toast(`Moved ${ids.length} records`,{action:'Undo',fn:undo});
}
function moveRecord(rid,target,before){
  if(!guard())return;const v=G.v;
  // neighbors in this view's visible order (records only, across groups)
  const order=G.items.filter(it=>it.k==='r').map(it=>it.rec).filter(r=>r.id!==rid);
  const ti=order.findIndex(r=>r.id===target.rec.id);const at=before?ti:ti+1;
  const prev=order[at-1],next=order[at];
  const o=orderBetween(v.tableId,rid,prev,next);if(o==null)return;
  const rec=S.records.get(rid);
  txLabel('move record');patch('records',rid,{o});
  // dropped into another group: take that group's values
  const cells=[];for(const [fid,val0] of Object.entries(target.preset||{})){const f=FIELDS.get(fid);if(!f||isComputed(f))continue;if(!sameVal(raw(rec,f)??null,val0??null))cells.push({rid,fid,value:val0});}
  if(cells.length)setCells(cells,'move record');
  toast('Moved record',{action:'Undo',fn:undo});
}
