// ===== Shared card markup (kanban + gallery) =====
function coverHTML(r,v,big){
  // the cover field's own toggle in Customize cards shows or hides the cover; it never shows as a field below
  const cf=FIELDS.get(v.coverField);if(!cf||(v.hidden||[]).includes(cf.id))return '';
  const a=(val(r,cf)||[]).find(x=>/^image\//.test(x?.type||'')&&safeImg(x.url));
  if(a)return `<div class="card-cover"><img src="${esc(safeImg(a.url))}" alt="" loading="lazy"></div>`;
  if(!big)return '';
  const color=rowColor(v,r)||'gray';const name=primaryText(r);
  const ini=name.split(/\s+/).filter(Boolean).slice(0,2).map(w=>w[0]).join('').toUpperCase()||'·';
  return `<div class="card-ph c-${color}" aria-hidden="true">${esc(ini)}</div>`;
}
function cardHTML(r,v,t,fs,{big=false}={}){
  const color=rowColor(v,r);
  const rows=fs.map(f=>{const h=cellHTML(r,f,'card');if(!h&&v.hideEmpty!==false)return '';return `<div class="card-f"><div class="card-fl">${esc(f.name)}</div><div class="card-fv">${h||'<span class="muted">—</span>'}</div></div>`;}).join('');
  return `<div class="card" data-r="${esc(r.id)}" tabindex="0">${color?`<span class="card-color" style="background:var(--s-${color})"></span>`:''}${coverHTML(r,v,big)}<div class="card-b"><div class="card-t">${esc(primaryText(r))}</div>${rows}</div></div>`;
}
function setupHTML(icon,title,body,btn){return `<div class="setup">${ic(icon,'ic-big')}<h3>${esc(title)}</h3><p>${esc(body)}</p>${btn||''}</div>`;}

// ===== Kanban =====
const KB={};
VIEWS.kanban={
  mount(el){el.innerHTML='<div class="kb"></div>';KB.root=el.firstChild;bindKanban(KB.root);},
  render(el,v,t){
    const f=FIELDS.get(v.kanbanField);
    if(!f||f.type!=='singleSelect'||FTABLE.get(f.id)!==t.id){
      const opts=fieldsOf(t).filter(x=>x.type==='singleSelect');
      KB.root.innerHTML=setupHTML('kanban','Pick a field to stack records by','Kanban stacks records by a single select field, one column per option.',opts.length?`<select class="sel" data-kbpick><option value="">Choose a field…</option>${opts.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select>`:(S.canWrite?`<button class="btn base" data-act="kb-newfield">${ic('plus')} Create a single select field</button>`:''));
      return;
    }
    const recs=viewRecords(v);
    const stacks=[{id:'',name:'Uncategorized'},...(f.options.choices||[])];
    const by=new Map(stacks.map(s=>[s.id,[]]));
    for(const r of recs){const k=val(r,f)||'';(by.get(k)||by.get('')).push(r);}
    const fs=visibleFields(v,t).slice(1).filter(x=>x.id!==f.id&&x.id!==v.coverField);
    const scrolls={};$$('.kb-col',KB.root).forEach(c=>{scrolls[c.dataset.stack]=$('.kb-cards',c).scrollTop;});
    KB.root.innerHTML=stacks.map(s=>{
      const list=by.get(s.id);if(s.id===''&&!list.length)return '';
      return `<div class="kb-col" data-stack="${esc(s.id)}"><div class="kb-h">${s.id?pill(s):'<span class="kb-unc">Uncategorized</span>'}<span class="kb-n">${list.length}</span>${S.canWrite&&s.id?`<button class="ibtn kb-hm" data-act="stack-menu" aria-label="Stack options">${ic('ellipsis')}</button>`:''}</div><div class="kb-cards">${list.map(r=>cardHTML(r,v,t,fs)).join('')}${S.canWrite?`<button class="kb-add" data-act="add-card" aria-label="Add a card">${ic('plus')}</button>`:''}</div></div>`;
    }).join('')+(S.canWrite?`<button class="kb-addstack" data-act="add-stack">${ic('plus')} Add stack</button>`:'');
    $$('.kb-col',KB.root).forEach(c=>{const s=scrolls[c.dataset.stack];if(s)$('.kb-cards',c).scrollTop=s;});
  }
};
function bindKanban(root){
  // where a dragged card would land in a stack: before the first card whose middle is below the pointer
  // measured from resting layout (offsetTop ignores the slide animations, and the open gap is taken back out),
  // so the answer doesn't flip-flop as the gap itself pushes cards around
  const slot=(col,y,rid)=>{
    const box=$('.kb-cards',col);const cards=$$('.card',box).filter(c=>c.dataset.r!==rid);
    const gh=gap&&gap.parentNode===box?gap.offsetHeight+8:0;const gTop=gh?gap.offsetTop:Infinity;
    const yb=y-box.getBoundingClientRect().top+box.scrollTop;
    let i=cards.findIndex(c=>{const top=c.offsetTop-(c.offsetTop>gTop?gh:0);return top+c.offsetHeight/2>yb;});
    if(i<0)i=cards.length;return {cards,i};
  };
  const manual=()=>!(curView()?.sorts||[]).some(s=>FIELDS.get(s.fieldId)); // a sorted view decides its own order
  // live placement: the dragged card leaves its spot and a gap its size opens where it would land; neighbours slide (FLIP)
  let gap=null,last=null;
  const slide=(boxes,move)=>{
    const cards=boxes.flatMap(b=>$$('.card',b));const before=new Map(cards.map(c=>[c,c.getBoundingClientRect().top]));
    move();
    for(const c of cards){const dy=before.get(c)-c.getBoundingClientRect().top;if(dy)c.animate([{transform:`translateY(${dy}px)`},{transform:'none'}],{duration:140,easing:'cubic-bezier(.2,.7,.3,1)'});}
  };
  pointerDrag(root,{item:'.card',target:'.kb-col',scroller:root,
    onMove:(col,x,y)=>{
      if(!col){if(gap){gap.remove();gap=null;}return;}
      const rid=DRAG?.it?.dataset.r;const box=$('.kb-cards',col);
      // near a stack's top or bottom edge, scroll it
      const br=box.getBoundingClientRect();if(y>br.bottom-40)box.scrollTop+=12;else if(y<br.top+40)box.scrollTop-=12;
      const {cards,i}=slot(col,y,rid);
      // a sorted view only changes stacks: open the gap at the end of the stack
      const at=manual()?i:cards.length;
      if(last&&last.col===col&&last.i===at&&gap?.parentNode===box)return;
      if(!gap){gap=document.createElement('div');gap.className='kb-gap';gap.style.height=(DRAG?.ghost?.offsetHeight||60)+'px';}
      let ref=cards[at]||null;if(ref&&ref.parentNode!==box)ref=null;
      if(!ref){const add=box.querySelector('.kb-add');if(add&&add.parentNode===box)ref=add;}
      const old=gap.parentNode;slide([box,...(old&&old!==box?[old]:[])],()=>box.insertBefore(gap,ref));
      last={col,i:at};
    },
    onDrop:(card,col,x,y)=>{
      const v=curView();const rid=card.dataset.r,sid=col.dataset.stack||null;
      if(manual()){
        const cards=$$('.card',col).filter(c=>c.dataset.r!==rid);
        const i=last&&last.col===col?last.i:slot(col,y,rid).i;
        const prev=S.records.get(cards[i-1]?.dataset.r),next=S.records.get(cards[i]?.dataset.r);
        const o=orderBetween(v.tableId,rid,prev,next);if(o!=null&&o!==S.records.get(rid)?.o){txLabel('move card');patch('records',rid,{o});}
      }
      last=null;
      setCell(rid,v.kanbanField,sid,'move card');
    }});
  root.addEventListener('change',e=>{if(e.target.matches('[data-kbpick]')&&e.target.value)updateView(curView().id,{kanbanField:e.target.value});});
  root.addEventListener('click',async e=>{
    const v=curView(),t=curTable();const b=e.target.closest('[data-act]');const a=b?.dataset.act;
    if(a==='kb-newfield'){openFieldEditor(b,{tableId:t.id,preset:{type:'singleSelect',name:'Stage',options:{choices:[{id:uid('sel'),name:'To do',color:'red'},{id:uid('sel'),name:'Doing',color:'yellow'},{id:uid('sel'),name:'Done',color:'green'}]}},onCreate:f=>updateView(v.id,{kanbanField:f.id})});return;}
    if(a==='add-card'){const sid=b.closest('.kb-col').dataset.stack||null;const r=createRecord(t.id,sid?{[v.kanbanField]:sid}:{});if(r)openRecord(r.id,{focusPrimary:true});return;}
    if(a==='add-stack'){const n=await promptDialog({title:'New stack',placeholder:'Option name',ok:'Add stack'});if(n&&n.trim())ensureChoices(v.kanbanField,[n.trim()]);return;}
    if(a==='stack-menu'){const sid=b.closest('.kb-col').dataset.stack;togglePop(b,()=>choiceMenu(b,v.kanbanField,sid));return;}
    const card=e.target.closest('.card');if(card)openRecord(card.dataset.r,{list:$$('.card',root).map(c=>c.dataset.r)});
  });
  root.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.card'))openRecord(e.target.dataset.r);});
}
function choiceMenu(anchor,fid,cid){
  const f=FIELDS.get(fid),c=choiceOf(f,cid);if(!c)return;const tid=FTABLE.get(fid);
  openMenu(anchor,[
    {icon:'pencil',label:'Rename option',fn:async()=>{const n=await promptDialog({title:'Rename option',value:c.name});if(n&&n.trim())updateField(tid,fid,{options:{...f.options,choices:f.options.choices.map(x=>x.id===cid?{...x,name:n.trim()}:x)}});}},
    {icon:'palette',label:'Change color',fn:()=>{const el=openPop(anchor,`<div class="pop-pad"><div class="fe-pal" style="margin:0;background:none">${COLORS.map(k=>`<button class="c-${k}${c.color===k?' on':''}" data-c="${k}" aria-label="${k}"></button>`).join('')}</div></div>`);el.addEventListener('click',ev=>{const b=ev.target.closest('[data-c]');if(!b)return;const ff=FIELDS.get(fid);updateField(tid,fid,{options:{...ff.options,choices:ff.options.choices.map(x=>x.id===cid?{...x,color:b.dataset.c}:x)}});closePop();});}},
    {sep:true},
    {icon:'trash-2',label:'Delete option',danger:true,fn:async()=>{if(await confirmDialog({title:`Delete option “${c.name}”?`,body:'Records with this option move to Uncategorized. You can undo this.',ok:'Delete option',danger:true}))updateField(tid,fid,{options:{...f.options,choices:f.options.choices.filter(x=>x.id!==cid)}});}},
  ]);
}

// ===== Gallery =====
const GA={};
VIEWS.gallery={
  mount(el){el.innerHTML='<div class="gal"><div class="gal-grid"></div></div>';GA.root=el.firstChild;GA.grid=$('.gal-grid',el);
    GA.root.addEventListener('click',e=>{const t=curTable();if(e.target.closest('[data-act=add-rec]')){const r=createRecord(t.id);if(r)openRecord(r.id,{focusPrimary:true});return;}const c=e.target.closest('.card');if(c)openRecord(c.dataset.r,{list:$$('.card',GA.root).map(x=>x.dataset.r)});});
    GA.root.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('.card'))openRecord(e.target.dataset.r);});},
  render(el,v,t){
    const recs=viewRecords(v);const fs=visibleFields(v,t).slice(1).filter(x=>x.id!==v.coverField);
    GA.grid.style.setProperty('--gw',({small:210,medium:260,large:340})[v.cardSize||'medium']+'px');
    GA.grid.innerHTML=recs.map(r=>cardHTML(r,v,t,fs,{big:true})).join('')+(S.canWrite?`<button class="gal-add" data-act="add-rec">${ic('plus')}<span>Add record</span></button>`:'')+(!recs.length&&!S.canWrite?'<div class="muted">No records</div>':'');
  }
};

// ===== Calendar =====
const CA={};
VIEWS.calendar={
  mount(el){el.innerHTML='<div class="cal"><div class="cal-bar"></div><div class="cal-body"><div class="cal-main"><div class="cal-dow"></div><div class="cal-grid"></div></div></div></div>';CA.root=el.firstChild;bindCalendar(CA.root);const calRO=new ResizeObserver(()=>{const v=curView();if(v?.type==='calendar'&&CA.lastH!==$('.cal-grid',CA.root)?.clientHeight)VIEWS.calendar.render(el,v,curTable());});calRO.observe(CA.root);},
  render(el,v,t){
    const f=FIELDS.get(v.dateField);const st=U.cal[v.id]||(U.cal[v.id]={anchor:today(),mode:'month',side:false});
    const bar=$('.cal-bar',CA.root),grid=$('.cal-grid',CA.root),dow=$('.cal-dow',CA.root),body=$('.cal-body',CA.root);
    if(!f||FTABLE.get(f.id)!==t.id){
      const opts=fieldsOf(t).filter(isDateType);bar.innerHTML='';dow.innerHTML='';
      grid.style.display='block';grid.innerHTML=setupHTML('calendar-blank','Pick a date field','The calendar places each record on the date in this field.',opts.length?`<select class="sel" data-calpick><option value="">Choose a field…</option>${opts.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select>`:(S.canWrite?`<button class="btn base" data-act="cal-newfield">${ic('plus')} Create a date field</button>`:''));
      $('.cal-side',body)?.remove();return;
    }
    grid.style.display='';
    const ef=FIELDS.get(v.endField);const a=st.anchor;let start,days;
    if(st.mode==='week'){start=addDays(sod(a),-a.getDay());days=7;}
    else{const first=new Date(a.getFullYear(),a.getMonth(),1);start=addDays(first,-first.getDay());days=42;}
    const end=addDays(start,days-1);
    const recs=viewRecords(v);const map=new Map();const unsched=[];const segs=[];
    recs.forEach((r,idx)=>{
      const s=parseDate(val(r,f));if(!s){unsched.push(r);return;}
      let e=ef?parseDate(val(r,ef)):null;if(!e||e<s)e=s;
      const s0=sod(s),e0=sod(e);if(e0<start||s0>end)return;
      segs.push({r,s0,e0,idx,time:hasTime(s)?fmtTime(s):''});
      for(let d=s0<start?start:s0;d<=e0&&d<=end;d=addDays(d,1)){const k=ymd(d);if(!map.has(k))map.set(k,[]);map.get(k).push({r,time:hasTime(s)&&ymd(d)===ymd(s0)?fmtTime(s):''});}
    });
    const title=st.mode==='week'?`${MON[start.getMonth()]} ${start.getDate()} – ${start.getMonth()!==end.getMonth()?MON[end.getMonth()]+' ':''}${end.getDate()}, ${end.getFullYear()}`:`${MONTHS[a.getMonth()]} ${a.getFullYear()}`;
    bar.innerHTML=`<button class="ibtn" data-act="prev" aria-label="Previous">${ic('chevron-left')}</button><button class="btn ghost" data-act="today" style="height:30px">Today</button><button class="ibtn" data-act="next" aria-label="Next">${ic('chevron-right')}</button><h2>${esc(title)}</h2><span class="muted">${esc(f.name)}</span><span class="sp"></span><div class="seg"><button class="${st.mode==='month'?'on':''}" data-act="mode" data-m="month">Month</button><button class="${st.mode==='week'?'on':''}" data-act="mode" data-m="week">Week</button></div><button class="btn ghost" data-act="side" style="height:30px">${ic('inbox')} ${unsched.length} without date</button>`;
    dow.innerHTML=DOW3.map(d=>`<div>${d}</div>`).join('');
    grid.classList.toggle('week',st.mode==='week');
    const gh=grid.clientHeight;CA.lastH=gh;
    const rowH=st.mode==='week'?gh:gh/6;const maxEv=st.mode==='week'?99:Math.max(1,Math.floor((rowH-30)/25));
    // lay each week out in lanes: a record keeps one lane across the days it covers, so its pieces join into one bar
    const dayItems=new Map(),dayMore=new Map();
    for(let w=0;w<days;w+=7){
      const ws=addDays(start,w),we=addDays(ws,6);
      const inW=segs.filter(x=>x.e0>=ws&&x.s0<=we).map(x=>({...x,a:dayDiff(ws,x.s0<ws?ws:x.s0),b:dayDiff(ws,x.e0>we?we:x.e0)}));
      inW.sort((p,q)=>p.a-q.a||(q.b-q.a)-(p.b-p.a)||p.idx-q.idx);
      const occ=[];
      for(const x of inW){let L=0;while(occ[L]&&occ[L].slice(x.a,x.b+1).some(Boolean))L++;occ[L]=occ[L]||Array(7).fill(null);for(let i=x.a;i<=x.b;i++)occ[L][i]=x;}
      const show=occ.length>maxEv?Math.max(0,maxEv-1):occ.length;
      for(let i=0;i<7;i++){
        const d=addDays(ws,i),k=ymd(d);const items=[];let more=0;
        occ.forEach((lane,L)=>{const x=lane[i];if(L<show)items.push(x?{r:x.r,cl:+d>+x.s0,bl:+d>+x.s0&&i>0,cr:+d<+x.e0,br:+d<+x.e0&&i<6,n:x.b-i+1,time:+d===+x.s0&&x.b===x.a?x.time:''}:null);else if(x)more++;});
        while(items.length&&!items[items.length-1])items.pop();
        dayItems.set(k,items);dayMore.set(k,more);
      }
    }
    const td=ymd(today());let h='';
    for(let i=0;i<days;i++){
      const d=addDays(start,i),k=ymd(d),items=dayItems.get(k)||[],more=dayMore.get(k)||0;
      const out=st.mode==='month'&&d.getMonth()!==a.getMonth();
      h+=`<div class="cal-d${out?' out':''}${k===td?' today':''}" data-day="${k}"><div class="cal-dn">${d.getDate()===1?MON[d.getMonth()]+' ':''}<b>${d.getDate()}</b></div>${items.map(x=>x?calEv(x,v):'<div class="cal-sp"></div>').join('')}${more?`<button class="cal-more" data-act="more">+${more} more</button>`:''}${S.canWrite?`<button class="cal-addd" data-act="add-day" aria-label="Add record on ${k}">${ic('plus')}</button>`:''}</div>`;
    }
    grid.innerHTML=h;
    let side=$('.cal-side',body);
    if(st.side){if(!side){side=document.createElement('aside');side.className='cal-side';body.appendChild(side);}side.innerHTML=`<h3>Without a date</h3><p>${S.canWrite?'Drag a record onto a day to schedule it.':'These records have no date.'}</p><div class="cal-side-l">${unsched.map(r=>calEv({r},v)).join('')||'<div class="muted" style="padding:4px">Every record has a date.</div>'}</div>`;}
    else side?.remove();
    CA.map=map;
  }
};
function calEv(x,v){const color=rowColor(v,x.r);const name=primaryText(x.r);const lead=!x.bl&&x.n>1;const cls=[x.cl&&'cl',x.bl&&'bl',x.cr&&'cr',x.br&&'br',lead&&'lead',x.bl&&'seg'].filter(Boolean).join(' ');return `<div class="cal-ev${color?' c-'+color:''}${cls?' '+cls:''}" data-r="${esc(x.r.id)}" title="${esc(name)}"${lead?` style="--n:${x.n}"`:''}>${x.bl?'<span></span>':`<span>${esc(name)}</span>${x.time?`<span class="cal-tm">${esc(x.time)}</span>`:''}`}</div>`;}
function dateValue(f,d,keepFrom){const inc=f.options?.includeTime;if(!inc)return ymd(d);const k=parseDate(keepFrom);const r=new Date(d);if(k)r.setHours(k.getHours(),k.getMinutes());else r.setHours(9,0);return ymdhm(r);}
function calDrop(rid,day,from){
  const v=curView(),f=FIELDS.get(v.dateField),ef=FIELDS.get(v.endField),r=S.records.get(rid);if(!r||!f)return;
  if(isComputed(f)){toast('This date field is computed and can’t be changed by dragging.');return;}
  const target=parseDate(day);const old=parseDate(val(r,f));
  // a bar grabbed on a later day moves by the days dragged, not to its start
  const delta=old?(from?dayDiff(parseDate(from),target):dayDiff(sod(old),target)):0;
  const list=[{rid:r.id,fid:f.id,value:dateValue(f,old?addDays(sod(old),delta):target,val(r,f))}];
  if(ef&&!isComputed(ef)){const oe=parseDate(val(r,ef));if(oe)list.push({rid:r.id,fid:ef.id,value:dateValue(ef,addDays(oe,delta),val(r,ef))});}
  setCells(list,'reschedule');
}
function bindCalendar(root){
  root.addEventListener('click',e=>{
    const v=curView(),t=curTable();const st=U.cal[v.id];const b=e.target.closest('[data-act]');const a=b?.dataset.act;
    if(a==='cal-newfield'){openFieldEditor(b,{tableId:t.id,preset:{type:'date',name:'Date'},onCreate:f=>updateView(v.id,{dateField:f.id})});return;}
    if(a==='prev'||a==='next'){const n=a==='prev'?-1:1;st.anchor=st.mode==='week'?addDays(st.anchor,7*n):addMonths(new Date(st.anchor.getFullYear(),st.anchor.getMonth(),1),n);scheduleRender();return;}
    if(a==='today'){st.anchor=today();scheduleRender();return;}
    if(a==='mode'){st.mode=b.dataset.m;scheduleRender();return;}
    if(a==='side'){st.side=!st.side;scheduleRender();return;}
    if(a==='add-day'){const k=b.closest('[data-day]').dataset.day;const f=FIELDS.get(v.dateField);if(isComputed(f)){toast('This date field is computed, so new records can’t be placed on a day.');return;}const cells={[f.id]:dateValue(f,parseDate(k))};const ef=FIELDS.get(v.endField);if(ef&&!isComputed(ef))cells[ef.id]=dateValue(ef,parseDate(k));const r=createRecord(t.id,cells);if(r)openRecord(r.id,{focusPrimary:true});return;}
    if(a==='more'){const k=b.closest('[data-day]').dataset.day;const evs=CA.map.get(k)||[];const el=openPop(b,`<div class="pop-pad" style="width:260px"><div class="pop-t">${esc(fmtDate(k,{dateFormat:'friendly'}))}</div><div style="display:flex;flex-direction:column;gap:4px">${evs.map(x=>calEv(x,v)).join('')}</div></div>`);el.addEventListener('click',ev=>{const c=ev.target.closest('.cal-ev');if(c){closePop();openRecord(c.dataset.r);}});return;}
    const ev=e.target.closest('.cal-ev');if(ev)openRecord(ev.dataset.r,{list:[...new Set($$('.cal-grid .cal-ev',root).map(x=>x.dataset.r))]});
  });
  root.addEventListener('change',e=>{if(e.target.matches('[data-calpick]')&&e.target.value)updateView(curView().id,{dateField:e.target.value});});
  pointerDrag(root,{item:'.cal-ev',target:'.cal-d',onDrop:(ev,d)=>calDrop(ev.dataset.r,d.dataset.day,ev.closest('.cal-grid .cal-d')?.dataset.day)});
  // hovering one piece of a multi-day bar lights up all of it
  root.addEventListener('mouseover',e=>{const ev=e.target.closest('.cal-grid .cal-ev');const rid=ev?.dataset.r||null;if(rid===root._hl)return;$$('.cal-ev.hl',root).forEach(x=>x.classList.remove('hl'));root._hl=rid;if(rid)$$(`.cal-grid .cal-ev[data-r="${CSS.escape(rid)}"]`,root).forEach(x=>x.classList.add('hl'));});
}

// ===== Timeline (Gantt) =====
const TL={};
const TL_SCALES={day:{px:44,label:'Day',pad:21},week:{px:18,label:'Week',pad:42},month:{px:6,label:'Month',pad:120},quarter:{px:2.4,label:'Quarter',pad:240},year:{px:1,label:'Year',pad:420}};
const LBL_W=260,TROW=40,THEAD=52;
function unitStart(d,u){const r=sod(d);if(u==='week')return addDays(r,-r.getDay());if(u==='month')return new Date(r.getFullYear(),r.getMonth(),1);if(u==='quarter')return new Date(r.getFullYear(),Math.floor(r.getMonth()/3)*3,1);if(u==='year')return new Date(r.getFullYear(),0,1);return r;}
function unitNext(d,u){if(u==='week')return addDays(d,7);if(u==='month')return addMonths(d,1);if(u==='quarter')return addMonths(d,3);if(u==='year')return addMonths(d,12);return addDays(d,1);}
function unitLabel(d,u,top){if(u==='day')return `${DOW3[d.getDay()][0]} ${d.getDate()}`;if(u==='week')return `${MON[d.getMonth()]} ${d.getDate()}`;if(u==='month')return top?`${MONTHS[d.getMonth()]} ${d.getFullYear()}`:MON[d.getMonth()];if(u==='quarter')return `Q${Math.floor(d.getMonth()/3)+1}`;return String(d.getFullYear());}
const TIERS={day:['month','day'],week:['month','week'],month:['year','month'],quarter:['year','quarter'],year:['year','quarter']};
VIEWS.timeline={
  mount(el){el.innerHTML='<div class="tl"><div class="tl-bar"></div><div class="tl-sc"><div class="tl-cv"></div></div></div>';TL.root=el.firstChild;TL.sc=$('.tl-sc',el);TL.cv=$('.tl-cv',el);TL.bar=$('.tl-bar',el);TL.first=true;bindTimeline();},
  render(el,v,t){
    const sf=FIELDS.get(v.startField);
    if(!sf||FTABLE.get(sf.id)!==t.id){
      const opts=fieldsOf(t).filter(isDateType);TL.bar.innerHTML='';
      TL.cv.innerHTML=setupHTML('chart-bar-horizontal','Pick the dates for your timeline','Each record becomes a bar from its start date to its end date.',opts.length?`<select class="sel" data-tlpick><option value="">Start date field…</option>${opts.map(o=>`<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}</select>`:(S.canWrite?`<button class="btn base" data-act="tl-newfield">${ic('plus')} Create date fields</button>`:''));
      TL.cv.style.width='';TL.cv.style.height='100%';return;
    }
    const ef=FIELDS.get(v.endField);const scale=TL_SCALES[v.scale]?v.scale:'week';const sc=TL_SCALES[scale];const px=sc.px;
    const recs=viewRecords(v);
    let min=today(),max=today();const spans=new Map();
    for(const r of recs){const s=parseDate(val(r,sf));if(!s)continue;let e=ef?parseDate(val(r,ef)):null;if(!e||e<s)e=s;spans.set(r.id,[sod(s),sod(e)]);if(s<min)min=sod(s);if(e>max)max=sod(e);}
    const vw=TL.sc.clientWidth-LBL_W;
    let start=unitStart(addDays(min,-sc.pad),TIERS[scale][0]);let end=addDays(max,sc.pad);
    if(dayDiff(start,end)*px<vw*1.5)end=addDays(start,Math.ceil(vw*1.5/px));
    const nd=dayDiff(start,end)+1;const W=Math.ceil(nd*px);
    // keep the same date at the left edge across re-renders
    const keepDate=TL.start&&!TL.first?addDays(TL.start,Math.round(TL.sc.scrollLeft/TL.px)):null;
    const prevTop=TL.sc.scrollTop;
    TL.start=start;TL.px=px;TL.spans=spans;TL.sf=sf;TL.ef=ef;
    // rows
    const gf=FIELDS.get(v.groupField);const rows=[];
    if(gf){
      const m=new Map();for(const r of recs){const k=groupKey(r,gf);if(!m.has(k))m.set(k,{key:k,rep:r,recs:[]});m.get(k).recs.push(r);}
      const arr=[...m.values()].sort((a,b)=>a.key===''?1:b.key===''?-1:cmpRecs(a.rep,b.rep,gf,'asc'));
      for(const g of arr){rows.push({k:'g',g});const col=U.collapsed.has(v.id+'tl'+g.key);g.col=col;if(!col)for(const r of g.recs)rows.push({k:'r',r});}
    }else for(const r of recs)rows.push({k:'r',r});
    // header tiers
    const tiers=TIERS[scale];const td=today();
    const tierHTML=(u,top)=>{let h='';for(let d=unitStart(start,u);d<=end;d=unitNext(d,u)){const s=d<start?start:d;const x=dayDiff(start,s)*px;const w=dayDiff(s,unitNext(d,u))*px;if(w<=0)continue;const isT=u==='day'&&ymd(d)===ymd(td);h+=`<div class="tl-seg${isT?' today':''}" style="left:${x}px;width:${w}px">${w>(top?60:22)?`<span>${esc(unitLabel(d,u,top))}</span>`:''}</div>`;}return h;};
    let bg='';
    // one plain line per column at every scale (a line every day in Day, on each Sunday in Week); no weekend shading
    if(scale==='day'||scale==='week'){for(let i=0;i<nd;i++){const d=addDays(start,i);if(scale==='day'||d.getDay()===0)bg+=`<i style="left:${i*px}px"></i>`;}}
    else for(let d=unitStart(start,tiers[1]);d<=end;d=unitNext(d,tiers[1]))bg+=`<i style="left:${dayDiff(start,d)*px}px"></i>`;
    const nowX=dayDiff(start,td)*px+px/2;
    const H=rows.length*TROW;
    let rh='';
    rows.forEach((row,i)=>{
      const y=i*TROW;
      if(row.k==='g'){const g=row.g;rh+=`<div class="tl-row tl-grp" data-gk="${esc(g.key)}" style="top:${y}px;height:${TROW}px;width:${LBL_W+W}px"><div class="tl-lbl" style="width:${LBL_W}px">${ic(g.col?'chevron-right':'chevron-down')}<span>${g.key===''?'<span class="muted">Empty</span>':groupLabel(g.rep,gf,g.key)}</span><span class="tl-n">${g.recs.length}</span></div><div class="tl-track" style="width:${W}px"></div></div>`;return;}
      const r=row.r;const sp=spans.get(r.id);const color=rowColor(v,r);const name=primaryText(r);
      let bar='';
      if(sp){const x=dayDiff(start,sp[0])*px;const w=Math.max(px,(dayDiff(sp[0],sp[1])+1)*px);const extra=(v.barFields||[]).map(id=>FIELDS.get(id)).filter(f=>f&&FTABLE.get(f.id)===t.id).map(f=>disp(r,f)).filter(Boolean);const label=[name,...extra].join(' · ');const tip=`${label}\n${fmtDate(sp[0])}${ef?' – '+fmtDate(sp[1]):''}`;bar=`<div class="tl-bar-r${color?' c-'+color:''}" data-r="${esc(r.id)}" style="left:${x}px;width:${w}px" data-tip="${esc(tip)}" data-tip-trunc=".tl-bt">${S.canWrite&&!isComputed(sf)?'<span class="tl-hd l" data-h="l"></span>':''}<span class="tl-bt">${esc(name)}${extra.map(x=>`<span class="tl-x"> · ${esc(x)}</span>`).join('')}</span>${S.canWrite&&ef&&!isComputed(ef)?'<span class="tl-hd r" data-h="r"></span>':''}</div>`;}
      else if(S.canWrite&&!isComputed(sf))bar=`<span class="tl-hint" style="left:${Math.max(12,TL.sc.scrollLeft+12)}px">Click a day to schedule</span>`;
      rh+=`<div class="tl-row" data-r="${esc(r.id)}" style="top:${y}px;height:${TROW}px;width:${LBL_W+W}px"><div class="tl-lbl" style="width:${LBL_W}px"${color?` `:''}><span>${esc(name)}</span></div><div class="tl-track" style="width:${W}px">${bar}</div></div>`;
    });
    TL.bar.innerHTML=`<button class="btn ghost" data-act="tl-today" style="height:30px">Today</button><button class="ibtn" data-act="tl-prev" aria-label="Scroll back">${ic('chevron-left')}</button><button class="ibtn" data-act="tl-next" aria-label="Scroll forward">${ic('chevron-right')}</button><h2>${esc(sf.name)}${ef?' → '+esc(ef.name):''}</h2><span class="sp"></span><div class="seg">${Object.entries(TL_SCALES).map(([k,s])=>`<button class="${k===scale?'on':''}" data-act="tl-scale" data-s="${k}">${s.label}</button>`).join('')}</div>`;
    TL.cv.style.height='';TL.cv.style.width=(LBL_W+W)+'px';
    TL.cv.innerHTML=`<div class="tl-head"><div class="tl-corner" style="width:${LBL_W}px">${recs.length} record${recs.length===1?'':'s'}</div><div class="tl-scale" style="width:${W}px"><div class="tl-t1">${tierHTML(tiers[0],true)}</div><div class="tl-t2">${tierHTML(tiers[1],false)}</div></div></div><div class="tl-rows" style="height:${Math.max(H,TL.sc.clientHeight-THEAD)}px"><div class="tl-bg" style="left:${LBL_W}px;width:${W}px;top:0;height:${Math.max(H,TL.sc.clientHeight-THEAD)}px">${bg}<div class="tl-now" style="left:${nowX}px"></div></div>${rh}</div>`;
    if(TL.first){TL.first=false;TL.sc.scrollLeft=Math.max(0,nowX-vw*0.3);}
    else if(keepDate){TL.sc.scrollLeft=Math.max(0,dayDiff(start,keepDate)*px);TL.sc.scrollTop=prevTop;}
  }
};
function bindTimeline(){
  TL.bar.addEventListener('click',e=>{
    const b=e.target.closest('[data-act]');if(!b)return;const v=curView();
    if(b.dataset.act==='tl-scale'){updateView(v.id,{scale:b.dataset.s});TL.first=true;return;}
    if(b.dataset.act==='tl-today'){const x=dayDiff(TL.start,today())*TL.px;TL.sc.scrollTo({left:Math.max(0,x-(TL.sc.clientWidth-LBL_W)*0.3),behavior:'smooth'});return;}
    if(b.dataset.act==='tl-prev'||b.dataset.act==='tl-next'){TL.sc.scrollBy({left:(b.dataset.act==='tl-prev'?-1:1)*(TL.sc.clientWidth-LBL_W)*0.7,behavior:'smooth'});}
  });
  TL.cv.addEventListener('change',e=>{if(e.target.matches('[data-tlpick]')&&e.target.value){const t=curTable();const others=fieldsOf(t).filter(f=>isDateType(f)&&f.id!==e.target.value);updateView(curView().id,{startField:e.target.value,endField:others[0]?.id||null});}});
  TL.cv.addEventListener('click',async e=>{
    const v=curView(),t=curTable();
    const nf=e.target.closest('[data-act=tl-newfield]');
    if(nf){const s=createField(t.id,{name:'Start date',type:'date',options:defaultOptions('date')});const en=createField(t.id,{name:'End date',type:'date',options:defaultOptions('date')});if(s&&en)updateView(v.id,{startField:s.id,endField:en.id});return;}
    const g=e.target.closest('.tl-grp');if(g){const k=v.id+'tl'+g.dataset.gk;U.collapsed.has(k)?U.collapsed.delete(k):U.collapsed.add(k);scheduleRender();return;}
    if(TL.justDragged){TL.justDragged=false;return;}
    const lbl=e.target.closest('.tl-lbl');const row=e.target.closest('.tl-row[data-r]');
    if(lbl&&row){openRecord(row.dataset.r,{list:$$('.tl-row[data-r]',TL.cv).map(x=>x.dataset.r)});return;}
    const bar=e.target.closest('.tl-bar-r');if(bar){openRecord(bar.dataset.r);return;}
    const track=e.target.closest('.tl-track');
    if(track&&row&&S.canWrite&&!TL.spans.has(row.dataset.r)&&!isComputed(TL.sf)){
      const x=e.clientX-track.getBoundingClientRect().left;const d=addDays(TL.start,Math.floor(x/TL.px));
      const list=[{rid:row.dataset.r,fid:TL.sf.id,value:dateValue(TL.sf,d)}];
      if(TL.ef&&!isComputed(TL.ef))list.push({rid:row.dataset.r,fid:TL.ef.id,value:dateValue(TL.ef,addDays(d,v.scale==='day'?2:v.scale==='week'?6:13))});
      setCells(list,'schedule');
    }
  });
  TL.cv.addEventListener('pointerdown',e=>{
    const bar=e.target.closest('.tl-bar-r');if(!bar||!S.canWrite||e.button!==0)return;
    const rid=bar.dataset.r,sp=TL.spans.get(rid);if(!sp||isComputed(TL.sf))return;
    const mode=e.target.dataset.h||'move';if(mode==='move'&&TL.ef&&isComputed(TL.ef))return;
    e.preventDefault();bar.setPointerCapture(e.pointerId);
    const x0=e.clientX,left0=parseFloat(bar.style.left),w0=parseFloat(bar.style.width);let dd=0,moved=false;
    const mv=ev=>{dd=Math.round((ev.clientX-x0)/TL.px);if(Math.abs(ev.clientX-x0)>3)moved=true;if(!moved)return;bar.classList.add('drag');
      if(mode==='move')bar.style.left=(left0+dd*TL.px)+'px';
      else if(mode==='l'){const nd=Math.min(dd,dayDiff(sp[0],sp[1]));bar.style.left=(left0+nd*TL.px)+'px';bar.style.width=(w0-nd*TL.px)+'px';}
      else{const nd=Math.max(dd,-dayDiff(sp[0],sp[1]));bar.style.width=(w0+nd*TL.px)+'px';}};
    const up=()=>{bar.removeEventListener('pointermove',mv);bar.removeEventListener('pointerup',up);bar.removeEventListener('pointercancel',up);bar.classList.remove('drag');
      if(!moved)return;TL.justDragged=true;setTimeout(()=>{TL.justDragged=false;},0);if(!dd)return;
      const r=S.records.get(rid);const list=[];const sf=TL.sf,ef=TL.ef;
      if(mode==='move'||mode==='l'){const n=mode==='l'?Math.min(dd,dayDiff(sp[0],sp[1])):dd;list.push({rid,fid:sf.id,value:dateValue(sf,addDays(sp[0],n),val(r,sf))});}
      if(ef&&(mode==='move'||mode==='r')){const n=mode==='r'?Math.max(dd,-dayDiff(sp[0],sp[1])):dd;list.push({rid,fid:ef.id,value:dateValue(ef,addDays(sp[1],n),val(r,ef))});}
      setCells(list,mode==='move'?'move bar':'resize bar');};
    bar.addEventListener('pointermove',mv);bar.addEventListener('pointerup',up);bar.addEventListener('pointercancel',up);
  });
}

// ===== Form =====
const FM={};
VIEWS.form={
  mount(el){el.innerHTML='<div class="fm"><div class="fm-main"></div><aside class="fm-side"></aside></div>';FM.main=$('.fm-main',el);FM.side=$('.fm-side',el);FM.key=null;FM.skey=null;bindForm();},
  render(el,v,t){
    const form=v.form||{title:t.name,desc:'',fields:fieldsOf(t).filter(f=>!isComputed(f)).map(f=>({id:f.id,required:f.id===t.primaryFieldId}))};
    const items=(form.fields||[]).map(x=>({...x,f:FIELDS.get(x.id)})).filter(x=>x.f&&FTABLE.get(x.id)===t.id&&!isComputed(x.f));
    const draft=U.formDraft[v.id]||(U.formDraft[v.id]={});const done=U.formDone[v.id];
    const key=JSON.stringify([form.title,form.desc,items.map(x=>[x.id,x.required,x.f.name,x.f.type,x.f.options,x.f.desc]),done,S.canWrite,FM.errs]);
    if(key!==FM.key){
      FM.key=key;
      if(done){FM.main.innerHTML=`<div class="fm-card"><div class="fm-band"></div><div class="fm-done">${ic('circle-check')}<h2>Thanks for submitting the form!</h2><p class="muted">Your response was added to ${esc(t.name)}.</p><button class="btn base" data-act="fm-again">Submit another response</button></div></div>`;}
      else{
        const ro=!S.canWrite;
        FM.main.innerHTML=`<form class="fm-card" novalidate><div class="fm-band"></div><div class="fm-in">${S.canWrite?`<input class="fm-title" data-fm="title" value="${esc(form.title||'')}" placeholder="Form title" aria-label="Form title"><textarea class="fm-desc" data-fm="desc" rows="2" placeholder="Add a description (optional)" aria-label="Form description">${esc(form.desc||'')}</textarea>`:`<div class="fm-title">${esc(form.title||'')}</div><p class="fm-desc">${esc(form.desc||'')}</p>`}
        ${items.map(x=>`<div class="fm-f" data-fid="${esc(x.id)}"><label class="fm-l" for="fm_${esc(x.id)}">${esc(x.f.name)}${x.required?'<span class="fm-req">*</span>':''}</label>${x.f.desc?`<div class="rf-d">${esc(x.f.desc)}</div>`:''}<div class="fm-ctl"></div>${FM.errs?.includes(x.id)?'<div class="fm-err">This field is required.</div>':''}</div>`).join('')||'<p class="muted">No fields on this form yet. Turn some on in the panel on the right.</p>'}
        <button class="btn base fm-sub" type="submit" ${ro?'disabled':''}>Submit</button>${ro?'<p class="muted">You have read-only access, so you can’t submit this form.</p>':''}</div></form>`;
        for(const x of items)$(`.fm-f[data-fid="${CSS.escape(x.id)}"] .fm-ctl`,FM.main).innerHTML=formCtl(x.f,draft);
      }
    }else if(!done){for(const x of items){const box=$(`.fm-f[data-fid="${CSS.escape(x.id)}"] .fm-ctl`,FM.main);if(box&&!box.contains(document.activeElement)&&['link','singleSelect','multipleSelect','attachment','rating','checkbox'].includes(x.f.type))box.innerHTML=formCtl(x.f,draft);}}
    const skey=JSON.stringify([form.fields,fieldsOf(t).map(f=>[f.id,f.name,f.type]),S.canWrite]);
    if(skey!==FM.skey){
      FM.skey=skey;
      if(!S.canWrite){FM.side.style.display='none';}
      else{
        FM.side.style.display='';
        const on=new Map(items.map(x=>[x.id,x]));const rest=fieldsOf(t).filter(f=>!isComputed(f)&&!on.has(f.id));
        FM.side.innerHTML=`<h3>Fields</h3><p>Turn fields on or off, mark them required and set their order.</p>${items.map((x,i)=>`<div class="fm-si" data-fid="${esc(x.id)}"><span class="tgl on" data-act="fm-toggle" role="switch" aria-checked="true" aria-label="Show ${esc(x.f.name)}"></span>${ic(FT[x.f.type].icon)}<span>${esc(x.f.name)}</span><button class="ibtn req${x.required?' on':''}" data-act="fm-req" title="Required" aria-label="Required">${ic('asterisk')}</button>${S.canWrite&&items.length>1?`<span class="fm-drag" title="Drag to reorder" aria-hidden="true">${ic('grip-vertical')}</span>`:''}</div>`).join('')}${rest.map(f=>`<div class="fm-si off" data-fid="${esc(f.id)}"><span class="tgl" data-act="fm-toggle" role="switch" aria-checked="false" aria-label="Show ${esc(f.name)}"></span>${ic(FT[f.type].icon)}<span>${esc(f.name)}</span></div>`).join('')}${fieldsOf(t).some(isComputed)?'<p style="margin-top:10px">Computed fields such as formulas and lookups can’t be filled in on a form.</p>':''}`;
      }
    }
  }
};
function formCtl(f,draft){
  const v=draft[f.id];const id='fm_'+f.id;const o=f.options||{};
  switch(f.type){
    case 'longText':return `<textarea class="rf-in" id="${esc(id)}" data-in="${esc(f.id)}" rows="4">${esc(v||'')}</textarea>`;
    case 'checkbox':return `<label class="fm-check"><input type="checkbox" id="${esc(id)}" data-in="${esc(f.id)}" ${v?'checked':''}> <span>Yes</span></label>`;
    case 'date':return `<input class="rf-in" type="${o.includeTime?'datetime-local':'date'}" id="${esc(id)}" data-in="${esc(f.id)}" value="${esc(v||'')}" style="max-width:260px">`;
    case 'singleSelect':case 'multipleSelect':{const sel=f.type==='multipleSelect'?(v||[]):(v?[v]:[]);return `<div class="fm-choices" role="group">${(o.choices||[]).map(c=>`<button type="button" class="pill c-${esc(c.color)}${sel.includes(c.id)?' on':''}" data-choice="${esc(c.id)}" aria-pressed="${sel.includes(c.id)}">${esc(c.name)}</button>`).join('')||'<span class="muted">No options yet</span>'}</div>`;}
    case 'rating':return ratingHTML(v,o.max||5,true);
    case 'link':{const ids=(v||[]).filter(id=>S.records.has(id));return `<div class="rf-links">${ids.map(id=>linkCard(id,true)).join('')}${o.single&&ids.length?'':`<button type="button" class="rf-add" data-act="fm-link">${ic('plus')} Link a record from ${esc(S.tables.get(o.tableId)?.name||'another table')}</button>`}</div>`;}
    case 'attachment':return `<div class="atts">${(v||[]).map((a,i)=>attCard(a,i)).join('')}</div><button type="button" class="rf-add" data-act="fm-upload" style="margin-top:6px">${ic('upload')} Upload a file</button>`;
    case 'number':case 'currency':case 'percent':return `<input class="rf-in" inputmode="decimal" id="${esc(id)}" data-in="${esc(f.id)}" value="${esc(v??'')}" style="max-width:260px" placeholder="${f.type==='currency'?esc(o.symbol||'$'):''}${f.type==='percent'?'%':''}">`;
    default:return `<input class="rf-in" type="${f.type==='email'?'email':f.type==='url'?'url':f.type==='phone'?'tel':'text'}" id="${esc(id)}" data-in="${esc(f.id)}" value="${esc(v||'')}">`;
  }
}
function bindForm(){
  FM.main.addEventListener('input',e=>{const v=curView();const fid=e.target.dataset.in;if(fid){const d=U.formDraft[v.id];d[fid]=e.target.type==='checkbox'?e.target.checked:e.target.value;}});
  FM.main.addEventListener('change',e=>{const v=curView();const k=e.target.dataset.fm;if(k&&S.canWrite){const form={...(v.form||{}),[k]:e.target.value};updateView(v.id,{form});}});
  FM.main.addEventListener('click',async e=>{
    const v=curView(),t=curTable();const d=U.formDraft[v.id]||(U.formDraft[v.id]={});
    if(e.target.closest('[data-act=fm-again]')){U.formDone[v.id]=false;U.formDraft[v.id]={};FM.errs=null;scheduleRender();return;}
    const box=e.target.closest('.fm-f');if(!box)return;const fid=box.dataset.fid;const f=FIELDS.get(fid);
    const ch=e.target.closest('[data-choice]');
    if(ch){const id=ch.dataset.choice;if(f.type==='multipleSelect'){const a=d[fid]||[];d[fid]=a.includes(id)?a.filter(x=>x!==id):[...a,id];}else d[fid]=d[fid]===id?null:id;FM.key=null;scheduleRender();return;}
    const st=e.target.closest('[data-star]');if(st){const n=+st.dataset.star;d[fid]=d[fid]===n?null:n;FM.key=null;scheduleRender();return;}
    if(e.target.closest('[data-act=fm-link]')){openLinkPicker(fid,()=>d[fid]||[],ids=>{d[fid]=ids;FM.key=null;scheduleRender();});return;}
    const x=e.target.closest('[data-act=unlink]');if(x){d[fid]=(d[fid]||[]).filter(id=>id!==x.dataset.rid);FM.key=null;scheduleRender();return;}
    const rmA=e.target.closest('[data-att-rm]');if(rmA){d[fid]=(d[fid]||[]).filter((_,i)=>i!==+rmA.dataset.attRm);FM.key=null;scheduleRender();return;}
    if(e.target.closest('[data-act=fm-upload]')){const files=await pickFiles();if(!files.length)return;const up=await uploadFiles(files);d[fid]=[...(d[fid]||[]),...up];FM.key=null;scheduleRender();}
  });
  FM.main.addEventListener('submit',e=>{
    e.preventDefault();if(!guard())return;const v=curView(),t=curTable();const form=v.form||{};const d=U.formDraft[v.id]||{};
    const items=(form.fields||[]).map(x=>({...x,f:FIELDS.get(x.id)})).filter(x=>x.f&&!isComputed(x.f));
    const errs=items.filter(x=>x.required&&isEmptyV(d[x.id])&&!(x.f.type==='checkbox'&&d[x.id])).map(x=>x.id);
    if(errs.length){FM.errs=errs;FM.key=null;scheduleRender();return;}
    const cells={...(form.defaults||{})};
    for(const x of items){const raw=d[x.id];if(isEmptyV(raw))continue;let val=raw;if(typeof raw==='string'&&!['singleSelect'].includes(x.f.type)){val=parseInput(raw,x.f);if(val===undefined){FM.errs=[x.id];FM.key=null;scheduleRender();toast(`Check the value in “${x.f.name}”.`);return;}}cells[x.id]=val;}
    const r=createRecord(t.id,cells,{label:'submit form',pin:false});
    if(r){FM.errs=null;U.formDone[v.id]=true;U.formDraft[v.id]={};scheduleRender();}
  });
  FM.side.addEventListener('pointerdown',e=>{
    const g=e.target.closest('.fm-drag');if(!g||e.button!==0||!S.canWrite)return;
    listDrag(e,g.closest('.fm-si'),FM.side,'.fm-si:not(.off)',to=>{
      if(to==null)return;const v=curView(),t=curTable();
      const form=clone(v.form||{title:t.name,desc:'',fields:[]});const by=new Map((form.fields||[]).map(x=>[x.id,x]));
      const fields=[...FM.side.querySelectorAll('.fm-si:not(.off)')].map(r=>by.get(r.dataset.fid)).filter(Boolean);
      if(fields.map(x=>x.id).join()!==(form.fields||[]).map(x=>x.id).join()){form.fields=fields;updateView(v.id,{form});}
    });
  });
  FM.side.addEventListener('click',e=>{
    const b=e.target.closest('[data-act]');if(!b)return;const v=curView(),t=curTable();const fid=b.closest('[data-fid]').dataset.fid;
    const form=clone(v.form||{title:t.name,desc:'',fields:[]});form.fields=(form.fields||[]).filter(x=>FIELDS.get(x.id));
    const i=form.fields.findIndex(x=>x.id===fid);
    switch(b.dataset.act){
      case 'fm-toggle':if(i>=0)form.fields.splice(i,1);else form.fields.push({id:fid,required:false});break;
      case 'fm-req':if(i>=0)form.fields[i].required=!form.fields[i].required;break;
    }
    updateView(v.id,{form});
  });
}
