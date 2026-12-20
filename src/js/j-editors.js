// ===== Field editor (create / customize a field) =====
const PRIMARY_OK=new Set(['text','longText','number','currency','percent','date','phone','email','url','formula','autoNumber','createdTime','lastModifiedTime']);
const PRECISION=[[0,'1'],[1,'1.0'],[2,'1.00'],[3,'1.000'],[4,'1.0000']];
const DATE_FORMATS=[['local','Local (12/5/2026)'],['friendly','Friendly (December 5, 2026)'],['european','European (5/12/2026)'],['iso','ISO (2026-12-05)']];
function selHTML(k,opts,cur,attrs=''){return `<select class="sel" data-o="${esc(k)}" ${attrs} style="width:100%">${opts.map(([v,l])=>`<option value="${esc(v)}" ${String(cur??'')===String(v)?'selected':''}>${esc(l)}</option>`).join('')}</select>`;}
function tglRow(label,act,on){return `<div class="fe-row"><label>${esc(label)}</label><span class="tgl${on?' on':''}" data-act="${esc(act)}" role="switch" aria-checked="${!!on}" aria-label="${esc(label)}" tabindex="0"></span></div>`;}
function carryOptions(oldType,newType,o){
  const d=defaultOptions(newType);const sel=t=>t==='singleSelect'||t==='multipleSelect';const num=t=>['number','currency','percent'].includes(t);const dt=t=>isDateType({type:t});
  if(sel(oldType)&&sel(newType))return {...d,choices:o.choices||[]};
  if(num(oldType)&&num(newType))return {...d,precision:o.precision??d.precision};
  if(dt(oldType)&&dt(newType))return {...d,dateFormat:o.dateFormat||d.dateFormat,timeFormat:o.timeFormat||d.timeFormat};
  if(['lookup','rollup','count'].includes(oldType)&&['lookup','rollup','count'].includes(newType))return {...d,linkFieldId:o.linkFieldId||null,fieldId:newType==='count'?undefined:(o.fieldId||null)};
  return d;
}
function openFieldEditor(anchor,{tableId,fieldId,viewId,ref,side,preset,onCreate}={}){
  if(!guard())return;
  const t=S.tables.get(tableId);if(!t)return;
  const old=fieldId?FIELDS.get(fieldId):null;const isPrimary=!!old&&old.id===t.primaryFieldId;
  const D=old?{name:old.name,type:old.type,options:clone(old.options)||{},desc:old.desc||''}
    :{name:preset?.name?uniqueName(t.fields.map(f=>f.name),preset.name):'',type:preset?.type||'text',options:{...defaultOptions(preset?.type||'text'),...clone(preset?.options||{})},desc:''};
  let showTypes=!old&&!preset,typeQ='',showDesc=!!D.desc,pal=-1,err='';
  // only mark the current type in the list once it's a real choice (an existing field, a preset, or one the user picked), not the default
  let typePicked=!!old||!!preset;
  const el=openPop(anchor,'<div class="fe-wrap"></div>',{minWidth:380});el.style.width='380px';
  const wrap=el.firstChild;
  const links=()=>fieldsOf(S.tables.get(tableId)).filter(f=>f.type==='link'&&f.id!==fieldId);
  const optsHTML=()=>{
    const o=D.options;
    switch(D.type){
      case 'singleSelect':case 'multipleSelect':{
        const ch=o.choices||(o.choices=[]);
        return `<div class="fe-chs">${ch.map((c,i)=>`<div class="fe-ch" data-ci="${i}">${ch.length>1?`<span class="fe-chg" title="Drag to reorder" aria-hidden="true">${ic('grip-vertical')}</span>`:''}<button class="fe-cdot c-${esc(c.color)}" data-act="fe-pal" aria-label="Change color"><span></span></button><input class="inp" data-cn="${i}" value="${esc(c.name)}" placeholder="Option name" aria-label="Option name">${D.type==='singleSelect'?`<button class="ibtn fe-done${isDoneChoice(c)?' on':''}" data-act="fe-chdone" aria-pressed="${isDoneChoice(c)}" aria-label="Counts as done" data-tip="${isDoneChoice(c)?'Counts as done':'Mark as a done option'}">${ic('circle-check')}</button>`:''}<button class="ibtn" data-act="fe-chdel" aria-label="Remove option">${ic('x')}</button></div>${pal===i?`<div class="fe-pal">${COLORS.map(k=>`<button class="c-${k}${c.color===k?' on':''}" data-act="fe-color" data-c="${k}" data-ci="${i}" aria-label="${k}"></button>`).join('')}</div>`:''}`).join('')}</div><button class="pop-add" data-act="fe-chadd">${ic('plus')} Add option</button>${ch.length>1?`<button class="pop-add" data-act="fe-chsort" style="color:var(--ink2)">${ic('arrow-down-a-z')} Sort A → Z</button>`:''}`;
      }
      case 'number':case 'percent':return `<label class="lbl">Precision</label>${selHTML('precision',PRECISION,o.precision??0,'data-num')}`;
      case 'currency':return `<div style="display:grid;grid-template-columns:90px 1fr;gap:8px"><div><label class="lbl">Symbol</label><input class="inp wide" data-o="symbol" value="${esc(o.symbol??'$')}" maxlength="4"></div><div><label class="lbl">Precision</label>${selHTML('precision',PRECISION,o.precision??2,'data-num')}</div></div>`;
      case 'rating':return `<label class="lbl">Maximum</label>${selHTML('max',[3,4,5,6,7,8,9,10].map(n=>[n,String(n)]),o.max||5,'data-num')}`;
      case 'date':case 'createdTime':case 'lastModifiedTime':return `<label class="lbl">Date format</label>${selHTML('dateFormat',DATE_FORMATS,o.dateFormat||'local')}${tglRow('Include a time','fe-time',o.includeTime)}${o.includeTime?`<label class="lbl">Time format</label>${selHTML('timeFormat',[['12','12 hour (2:30 PM)'],['24','24 hour (14:30)']],o.timeFormat||'12')}`:''}`;
      case 'link':{
        const tt=S.tables.get(o.tableId);
        return `<label class="lbl">Link to table</label>${selHTML('tableId',[['','Choose a table…'],...tablesSorted().map(x=>[x.id,x.id===tableId?x.name+' (this table)':x.name])],o.tableId||'',old?.type==='link'?'data-relink':'')}${tglRow('Allow linking to multiple records','fe-multi',!o.single)}${tt&&!(old?.type==='link'&&old.options?.tableId===o.tableId)?`<p class="fe-desc">A paired field is added to ${esc(tt.name)} so each link shows up on both sides.</p>`:''}`;
      }
      case 'lookup':case 'rollup':case 'count':{
        const ls=links();if(!ls.length)return `<p class="fe-err">This table has no link fields yet. Add a “Link to another record” field first.</p>`;
        const lf=FIELDS.get(o.linkFieldId);const tt=lf?S.tables.get(lf.options?.tableId):null;
        let h=`<label class="lbl">Linked records from</label>${selHTML('linkFieldId',[['','Choose a link field…'],...ls.map(f=>[f.id,f.name])],o.linkFieldId||'','data-reset')}`;
        if(D.type!=='count'&&tt){
          h+=`<label class="lbl">${D.type==='lookup'?'Field to show':'Field to summarize'}</label>${selHTML('fieldId',[['','Choose a field…'],...fieldsOf(tt).map(f=>[f.id,f.name])],o.fieldId||'')}`;
          if(D.type==='rollup')h+=`<label class="lbl">Summary function</label>${selHTML('fn',ROLLUP_FNS.map(x=>[x,x]),o.fn||'SUM')}<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label class="lbl">Format</label>${selHTML('format',[['number','Number'],['currency','Currency'],['percent','Percent']],o.format||'number')}</div><div><label class="lbl">Precision</label>${selHTML('precision',PRECISION,o.precision??0,'data-num')}</div></div>`;
        }
        return h;
      }
      case 'user':return tglRow('Allow multiple','fe-multi',!o.single);
      case 'longText':return isPrimary?'':`${tglRow('Rich text formatting','fe-rich',D.options?.richText!==false)}<p class="fe-desc">Bold, italics, headings, lists, checklists, quotes and links. Text is saved as Markdown.</p>`;
      case 'formula':{
        const tt=S.tables.get(tableId);const fns=Object.keys(FN).sort();
        return `<label class="lbl">Formula</label><textarea class="inp wide fe-code" data-o="formula" spellcheck="false" placeholder='e.g. IF({Status} = "Done", "✓", "")'>${esc(o.formula||'')}</textarea><div class="fe-msg"></div><div class="fe-refs">${fieldsOf(tt).filter(f=>f.id!==fieldId).map(f=>`<button type="button" data-ref="${esc(f.name)}">${esc(f.name)}</button>`).join('')}</div><details class="fe-fns"><summary>Functions (${fns.length})</summary><div style="margin-top:6px;display:flex;flex-wrap:wrap;gap:4px 8px">${fns.map(n=>`<code data-fn="${esc(n)}" style="cursor:pointer">${esc(n)}()</code>`).join('')}</div></details><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px"><div><label class="lbl">Format</label>${selHTML('format',[['auto','Automatic'],['number','Number'],['currency','Currency'],['percent','Percent']],o.format||'auto')}</div>${o.format&&o.format!=='auto'?`<div><label class="lbl">Precision</label>${selHTML('precision',PRECISION,o.precision??0,'data-num')}</div>`:''}</div>`;
      }
    }
    return '';
  };
  const typesHTML=()=>{const s=typeQ.trim().toLowerCase();const list=TYPE_ORDER.filter(k=>(!isPrimary||PRIMARY_OK.has(k))&&(!s||FT[k].label.toLowerCase().includes(s)));
    return `<input class="inp wide" data-tq placeholder="Find a field type" value="${esc(typeQ)}" style="margin-top:8px" aria-label="Find a field type"><div class="fe-tl">${list.map(k=>`<button class="fe-ti${typePicked&&k===D.type?' on':''}" data-type="${k}">${ic(FT[k].icon)}<span>${esc(FT[k].label)}<small>${esc(FT[k].desc)}</small></span></button>`).join('')||'<div class="se-empty">No matching types</div>'}</div>`;};
  const paint=(focus)=>{
    wrap.innerHTML=`<input class="inp wide" data-name value="${esc(D.name)}" placeholder="Field name${old?'':' (optional)'}" aria-label="Field name" maxlength="120"><button class="fe-type" data-act="fe-types">${ic(FT[D.type].icon)}<span>${esc(FT[D.type].label)}</span>${ic(showTypes?'chevron-up':'chevron-down')}</button>${showTypes?typesHTML():`<div class="fe-desc">${esc(FT[D.type].desc)}${isPrimary?' This is the primary field: it names each record.':''}</div><div class="fe-opts">${optsHTML()}</div>`}${showDesc?`<label class="lbl">Description</label><textarea class="inp wide" data-desc rows="2" placeholder="Describe this field">${esc(D.desc)}</textarea>`:''}${err?`<div class="fe-err">${esc(err)}</div>`:''}<div class="fe-foot">${!showDesc?`<button class="btn ghost" data-act="fe-adddesc" style="margin-right:auto">${ic('plus')} Description</button>`:''}<button class="btn ghost" data-act="fe-cancel">Cancel</button><button class="btn pri" data-act="fe-save">${old?'Save':'Create field'}</button></div>`;
    if(D.type==='formula'&&!showTypes)checkFormula();
    repositionPop();
    if(focus)setTimeout(()=>{const f=$(focus,wrap);if(f){f.focus();if(f.select&&focus==='[data-name]')f.select();}},0);
  };
  const checkFormula=()=>{const m=$('.fe-msg',wrap);if(!m)return;const src=D.options.formula||'';if(!src.trim()){m.className='fe-msg fe-desc';m.textContent='Refer to fields with {Field name}.';return;}const e=validateFormula(src,S.tables.get(tableId),fieldId);m.className='fe-msg '+(e?'fe-err':'fe-ok');m.textContent=e||'Formula is valid';};
  const insert=txt=>{const ta=$('.fe-code',wrap);if(!ta)return;const s=ta.selectionStart??ta.value.length,e=ta.selectionEnd??s;ta.value=ta.value.slice(0,s)+txt+ta.value.slice(e);ta.focus();ta.selectionStart=ta.selectionEnd=s+txt.length;D.options.formula=ta.value;checkFormula();};
  paint(showTypes?'[data-tq]':'[data-name]');
  wrap.addEventListener('input',e=>{
    const x=e.target;
    if(x.matches('[data-name]'))D.name=x.value;
    else if(x.matches('[data-desc]'))D.desc=x.value;
    else if(x.matches('[data-tq]')){typeQ=x.value;$('.fe-tl',wrap).outerHTML=typesHTML().replace(/^<input[^>]*>/,'');}
    else if(x.matches('[data-cn]'))D.options.choices[+x.dataset.cn].name=x.value;
    else if(x.matches('[data-o=formula]')){D.options.formula=x.value;checkFormula();}
    else if(x.matches('input[data-o]'))D.options[x.dataset.o]=x.value;
  });
  wrap.addEventListener('change',e=>{
    const x=e.target;if(!x.matches('select[data-o]'))return;const k=x.dataset.o;
    D.options[k]=x.hasAttribute('data-num')?+x.value:(x.value||null);
    if(x.hasAttribute('data-reset'))D.options.fieldId=null;
    if(['tableId','linkFieldId','format'].includes(k)||x.hasAttribute('data-reset'))paint();
  });
  // drag the six-dot handle to reorder options; rows move live and the order is written on drop
  wrap.addEventListener('pointerdown',e=>{
    const g=e.target.closest('.fe-chg');if(!g||e.button!==0)return;e.preventDefault();
    if(pal>=0){pal=-1;paint();}
    const from=+g.closest('[data-ci]').dataset.ci;const box=$('.fe-chs',wrap);const row=box.querySelector(`[data-ci="${from}"]`);if(!row)return;
    listDrag(e,row,box,'.fe-ch',to=>{
      if(to!=null&&to>=0&&to!==from){const ch=D.options.choices;const [c]=ch.splice(from,1);ch.splice(to,0,c);}
      if(to!=null)paint();
    });
  });
  wrap.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&e.target.matches('[data-name]')){e.preventDefault();save();}
    else if(e.key==='Enter'&&e.target.matches('[data-tq]')){e.preventDefault();$('.fe-ti',wrap)?.click();}
    else if(e.key==='Enter'&&e.target.matches('[data-cn]')){e.preventDefault();$('[data-act=fe-chadd]',wrap)?.click();}
    else if((e.key==='Enter'||e.key===' ')&&e.target.matches('.tgl')){e.preventDefault();e.target.click();}
  });
  wrap.addEventListener('click',e=>{
    const ty=e.target.closest('[data-type]');
    if(ty){const nt=ty.dataset.type;if(nt!==D.type){D.options=old&&old.type===nt?clone(old.options):carryOptions(D.type,nt,D.options);D.type=nt;}typePicked=true;showTypes=false;err='';paint('[data-name]');return;}
    const rf=e.target.closest('[data-ref]');if(rf){insert('{'+rf.dataset.ref+'}');return;}
    const fnb=e.target.closest('[data-fn]');if(fnb){insert(fnb.dataset.fn+'(');return;}
    const b=e.target.closest('[data-act]');if(!b)return;const o=D.options;
    switch(b.dataset.act){
      case 'fe-types':showTypes=!showTypes;typeQ='';paint(showTypes?'[data-tq]':null);break;
      case 'fe-cancel':closePop();break;
      case 'fe-save':save();break;
      case 'fe-adddesc':showDesc=true;paint('[data-desc]');break;
      case 'fe-time':o.includeTime=!o.includeTime;paint();break;
      case 'fe-rich':(D.options||(D.options={})).richText=D.options.richText===false;paint();break;
      case 'fe-multi':o.single=!o.single;paint();break;
      case 'fe-chadd':{(o.choices||(o.choices=[])).push({id:uid('sel'),name:'',color:COLORS[o.choices.length%COLORS.length]});pal=-1;paint();const ins=$$('[data-cn]',wrap);ins.at(-1)?.focus();break;}
      case 'fe-chdone':{const c=o.choices[+b.closest('[data-ci]').dataset.ci];c.done=!isDoneChoice(c);paint();break;}
      case 'fe-chdel':{const i=+b.closest('[data-ci]').dataset.ci;o.choices.splice(i,1);pal=-1;paint();break;}
      case 'fe-chsort':o.choices.sort((a,b2)=>cmpText(a.name,b2.name));pal=-1;paint();break;
      case 'fe-pal':{const i=+b.closest('[data-ci]').dataset.ci;pal=pal===i?-1:i;paint();break;}
      case 'fe-color':{o.choices[+b.dataset.ci].color=b.dataset.c;pal=-1;paint();break;}
    }
  });
  const fail=m=>{err=m;paint();};
  async function save(){
    const tt=S.tables.get(tableId);if(!tt)return;
    const name=D.name.trim()||(old?old.name:uniqueName(tt.fields.map(f=>f.name),FT[D.type].label));
    if(/[{}]/.test(name))return fail('Field names can’t contain { or }.');
    if(tt.fields.some(f=>f.id!==fieldId&&f.name.toLowerCase()===name.toLowerCase()))return fail(`A field named “${name}” already exists in this table.`);
    const o=clone(D.options)||{};
    switch(D.type){
      case 'singleSelect':case 'multipleSelect':{const seen=new Set();o.choices=(o.choices||[]).map(c=>({...c,name:c.name.trim()})).filter(c=>c.name&&!seen.has(c.name.toLowerCase())&&seen.add(c.name.toLowerCase()));break;}
      case 'link':if(!o.tableId)return fail('Choose a table to link to.');o.single=!!o.single;break;
      case 'lookup':case 'rollup':if(!o.linkFieldId)return fail('Choose a link field.');if(!o.fieldId)return fail('Choose a field from the linked table.');break;
      case 'count':if(!o.linkFieldId)return fail('Choose a link field.');delete o.fieldId;break;
      case 'formula':{const e2=validateFormula(o.formula||'',tt,fieldId);if(e2)return fail(e2);break;}
    }
    const def={name,type:D.type,options:o,desc:D.desc.trim()};
    if(old){
      const lossy=old.type!==D.type&&!isComputed(old)&&!FT[D.type].computed&&recsOf(tt.id).some(r=>!isEmptyV(r.c?.[old.id]));
      if(lossy&&!await confirmDialog({title:`Convert “${old.name}” to ${FT[D.type].label}?`,body:'Values are converted where possible. Values that can’t be converted are cleared. You can undo this.',ok:'Convert field'}))return;
      closePop();saveFieldEdit(tt.id,old.id,def);
    }else{
      closePop();const f=createField(tt.id,def,{viewId,ref,side});
      if(f){onCreate?.(f);if(curView()?.type==='grid'&&!ref)requestAnimationFrame(()=>{if(G.sc)G.sc.scrollLeft=G.sc.scrollWidth;});}
    }
  }
}

// ===== Toolbar popovers =====
const viewRef=()=>{const id=curView().id;return ()=>S.views.get(id)||curView();};
const tableOf=v=>S.tables.get(v.tableId);
function fieldSelect(k,t,cur,{blank,filter}={}){const fs=fieldsOf(t).filter(filter||(()=>true));return `<select class="sel" data-k="${esc(k)}" style="width:100%">${blank?`<option value="">${esc(blank)}</option>`:''}${fs.map(f=>`<option value="${esc(f.id)}" ${f.id===cur?'selected':''}>${esc(f.name)}</option>`).join('')}</select>`;}

// field visibility list, shared by Hide fields and Customize cards
function fieldToggles(v,t,q){
  const hid=new Set(v.hidden||[]);const s=(q||'').trim().toLowerCase();
  const fs=orderedFields(v,t).slice(1).filter(f=>!(v.type==='kanban'&&f.id===v.kanbanField));
  return `<div class="flist" data-flist>${fs.map(f=>`<div class="fl-i" data-fid="${esc(f.id)}" ${s&&!f.name.toLowerCase().includes(s)?'style="display:none"':''}><span class="tgl${hid.has(f.id)?'':' on'}" data-act="fl-tgl" role="switch" aria-checked="${!hid.has(f.id)}"></span>${ic(FT[f.type].icon)}<span>${esc(f.name)}</span>${S.canWrite&&!s?ic('grip-vertical','fl-drag'):''}</div>`).join('')||'<div class="pop-empty">No other fields</div>'}</div>`;
}
function bindFieldToggles(el,V){
  let drag=null;
  el.addEventListener('click',e=>{
    if(Date.now()-(e.target.closest('[data-flist]')?._dragEnd||0)<350||e.target.closest('.fl-drag'))return;
    const tg=e.target.closest('[data-act=fl-tgl],.fl-i');if(!tg||!e.target.closest('.fl-i'))return;
    const fid=e.target.closest('.fl-i').dataset.fid;const v=V();const hid=new Set(v.hidden||[]);hid.has(fid)?hid.delete(fid):hid.add(fid);updateView(v.id,{hidden:[...hid]});
  });
  el.addEventListener('pointerdown',e=>{
    const g=e.target.closest('.fl-drag');if(!g||e.button!==0||!S.canWrite)return;
    const row=g.closest('.fl-i'),box=row.parentNode;
    listDrag(e,row,box,'.fl-i',to=>{
      if(to==null)return;
      const v=V(),t=tableOf(v);const all=orderedFields(v,t).slice(1).map(f=>f.id);
      const shown=[...box.querySelectorAll('.fl-i')].map(r=>r.dataset.fid);const set=new Set(shown);
      // keep fields this list leaves out (the kanban stack field) where they were
      let k=0;const ids=all.map(id=>set.has(id)?shown[k++]:id);
      if(ids.join()!==all.join())updateView(v.id,{fieldOrder:ids});
    });
  });
}
function popHide(anchor){
  const V=viewRef();let q='';
  const build=()=>{const v=V(),t=tableOf(v);return `<div class="pop-pad" style="width:300px"><input class="inp wide" data-q placeholder="Find a field" value="${esc(q)}" aria-label="Find a field" style="margin-bottom:6px">${fieldToggles(v,t,q)}<div class="pop-foot"><button class="btn ghost" data-act="hide-all" style="flex:1">Hide all</button><button class="btn ghost" data-act="show-all" style="flex:1">Show all</button></div></div>`;};
  const el=livePop(anchor,build);bindFieldToggles(el,V);
  el.addEventListener('input',e=>{if(!e.target.matches('[data-q]'))return;q=e.target.value;const v=V();$('[data-flist]',el).outerHTML=fieldToggles(v,tableOf(v),q);el._raw=build();});
  el.addEventListener('click',e=>{const a=e.target.closest('[data-act]')?.dataset.act;const v=V(),t=tableOf(v);
    if(a==='hide-all')updateView(v.id,{hidden:fieldsOf(t).filter(f=>f.id!==t.primaryFieldId).map(f=>f.id)});
    if(a==='show-all')updateView(v.id,{hidden:[]});});
  setTimeout(()=>$('[data-q]',el)?.focus(),0);
}

// Filter
function fltDefault(f,op){const k=kindOf(f);if(k==='bool')return true;if(k==='date')return op==='isWithin'?{mode:'pastWeek'}:{mode:'today'};return null;}
function fltValueHTML(it,f,k){
  if(it.op==='isEmpty'||it.op==='isNotEmpty'||k==='attach')return '';
  const choices=f.options?.choices||[];
  switch(k){
    case 'bool':return `<span class="chk${it.value?' on':''}" data-act="flt-bool" role="checkbox" aria-checked="${!!it.value}" tabindex="0">${it.value?ic('check','fill'):''}</span>`;
    case 'select':if(it.op==='is'||it.op==='isNot'){const cur=Array.isArray(it.value)?it.value[0]:it.value;return `<select class="sel" data-k="value"><option value="">Select an option</option>${choices.map(c=>`<option value="${esc(c.id)}" ${c.id===cur?'selected':''}>${esc(c.name)}</option>`).join('')}</select>`;}
    // falls through: "is any of" picks several
    case 'multi':{const arr=Array.isArray(it.value)?it.value:(it.value?[it.value]:[]);return `<div class="choices-inline">${choices.map(c=>`<span class="pill c-${esc(c.color)}${arr.includes(c.id)?' on':''}" data-act="flt-ch" data-cid="${esc(c.id)}" role="button" tabindex="0">${esc(c.name)}</span>`).join('')||'<span class="muted">No options</span>'}</div>`;}
    case 'user':{
      if(!USER_OPS.has(it.op))break;
      const arr=Array.isArray(it.value)?it.value:(it.value?[it.value]:[]);
      const chip=id=>`<span class="uchip">${id===ME_TOKEN?`<span class="uav flt-me-av" style="width:20px;height:20px">${ic('user')}</span><span class="uchip-n">Me</span>`:`${avatar(id)}<span class="uchip-n">${esc(personName(id))}</span>`}<button class="pill-x" data-act="flt-urm" data-uid="${esc(id)}" aria-label="Remove ${id===ME_TOKEN?'Me':esc(personName(id))}">${ic('x')}</button></span>`;
      // people to add: you as "Me", then everyone this base is shared with or who is already in the field
      const ids=new Set(PEOPLE.keys());for(const r of recsOf(FTABLE.get(f.id)))for(const id of (val(r,f)||[]))ids.add(id);
      const rest=[...ids].filter(id=>id!==ME&&!arr.includes(id)&&person(id)?.name).sort((a,b)=>cmpText(personName(a),personName(b)));
      const add=!arr.includes(ME_TOKEN)||rest.length?`<select class="sel flt-uadd" data-k="uadd" aria-label="Add a person"><option value="">${arr.length?'Add':'Choose people'}</option>${!arr.includes(ME_TOKEN)?`<option value="${ME_TOKEN}">Me</option>`:''}${rest.map(id=>`<option value="${esc(id)}">${esc(personName(id))}</option>`).join('')}</select>`:'';
      return `<div class="flt-ppl">${arr.map(chip).join('')}${add}</div>`;}
    case 'date':{const q=it.value||{};const within=it.op==='isWithin';const list=within?DATE_WITHIN:DATE_REFS;const mode=q.mode||(within?'pastWeek':'today');return `<select class="sel" data-k="dmode">${list.map(([m,l])=>`<option value="${m}" ${m===mode?'selected':''}>${esc(l)}</option>`).join('')}</select>${!within&&mode==='exactDate'?`<input class="inp" type="date" data-k="ddate" value="${esc(q.date||'')}" aria-label="Date">`:''}`;}
  }
  return `<input class="inp" data-k="value" value="${esc(it.value??'')}" placeholder="Enter a value" aria-label="Value" ${k==='number'?'inputmode="decimal"':''}>`;
}
function popFilter(anchor){
  const V=viewRef();
  const F=()=>{const v=V();return {conj:v.filters?.conj||'and',items:clone((v.filters?.items||[]).filter(i=>FIELDS.get(i.fieldId)&&FTABLE.get(i.fieldId)===v.tableId))};};
  const write=f=>updateView(V().id,{filters:f});
  const build=()=>{
    const v=V(),t=tableOf(v),fl=F();
    const rows=fl.items.map((it,i)=>{const f=FIELDS.get(it.fieldId),k=kindOf(f);
      const w=i===0?'Where':i===1?`<select class="sel" data-k="conj" aria-label="Match"><option value="and" ${fl.conj==='and'?'selected':''}>and</option><option value="or" ${fl.conj==='or'?'selected':''}>or</option></select>`:`<span>${fl.conj}</span>`;
      return `<div class="flt-row" data-i="${i}"><div class="flt-w">${w}</div>${fieldSelect('field',t,it.fieldId)}<select class="sel" data-k="op" aria-label="Condition">${[...OPS[k],...(OPS[k].some(([o])=>o===it.op)?[]:OPS.text.filter(([o])=>o===it.op))].map(([o,l])=>`<option value="${esc(o)}" ${o===it.op?'selected':''}>${esc(l)}</option>`).join('')}</select><div class="flt-v">${fltValueHTML(it,f,k)}</div><button class="ibtn" data-act="flt-del" aria-label="Remove condition">${ic('trash-2')}</button></div>`;}).join('');
    return `<div class="pop-pad flt"><div class="pop-t">${fl.items.length?'In this view, show records':'No filter conditions are applied to this view'}</div>${rows}<div class="pop-foot"><button class="pop-add" data-act="flt-add">${ic('plus')} Add condition</button>${fl.items.length>1?'':''}</div></div>`;
  };
  const el=livePop(anchor,build);
  // load the people this base is shared with, so People conditions can offer them
  if(USER)USER.search('').then(r=>{for(const p of r||[])keepPerson(p);scheduleRender();},()=>{});
  let pendingInp=null;
  const flushText=debounce(()=>{const inp=pendingInp;pendingInp=null;if(!inp||!inp.isConnected)return;const i=+inp.closest('[data-i]').dataset.i;const fl=F();if(!fl.items[i])return;fl.items[i].value=inp.value===''?null:inp.value;write(fl);},350);
  el.addEventListener('input',e=>{if(e.target.matches('input[data-k=value]')){pendingInp=e.target;flushText();}});
  el.addEventListener('focusout',e=>{if(e.target.matches('input[data-k=value]'))flushText.flush();});
  el.addEventListener('change',e=>{
    const x=e.target,k=x.dataset.k;if(!k||k==='value'&&x.tagName==='INPUT')return;
    const fl=F();const i=+(x.closest('[data-i]')?.dataset.i);const it=fl.items[i];
    switch(k){
      case 'conj':fl.conj=x.value;break;
      case 'field':{const f=FIELDS.get(x.value);it.fieldId=x.value;it.op=OPS[kindOf(f)][0][0];it.value=fltDefault(f,it.op);break;}
      case 'op':{const f=FIELDS.get(it.fieldId),kk=kindOf(f);const was=it.op;it.op=x.value;
        if(kk==='date'&&(was==='isWithin')!==(it.op==='isWithin'))it.value=fltDefault(f,it.op);
        if(kk==='user'&&USER_OPS.has(it.op)!==USER_OPS.has(was))it.value=null;
        if(kk==='select'){const single=it.op==='is'||it.op==='isNot';if(single&&Array.isArray(it.value))it.value=it.value[0]??null;if(!single&&it.value&&!Array.isArray(it.value))it.value=[it.value];}
        break;}
      case 'value':it.value=x.value||null;break;
      case 'dmode':it.value={mode:x.value,...(x.value==='exactDate'?{date:it.value?.date||ymd(today())}:{})};break;
      case 'ddate':it.value={mode:'exactDate',date:x.value};break;
      case 'uadd':{if(!x.value)return;const arr=Array.isArray(it.value)?it.value:(it.value?[it.value]:[]);if(!arr.includes(x.value))it.value=[...arr,x.value];break;}
    }
    write(fl);
  });
  el.addEventListener('click',e=>{
    const a=e.target.closest('[data-act]')?.dataset.act;if(!a)return;const fl=F();const i=+(e.target.closest('[data-i]')?.dataset.i);
    if(a==='flt-add'){const t=tableOf(V());const f=primaryField(t);fl.items.push({fieldId:f.id,op:OPS[kindOf(f)][0][0],value:fltDefault(f,OPS[kindOf(f)][0][0])});write(fl);setTimeout(()=>$$('.flt-row',el).at(-1)?.querySelector('[data-k=value]')?.focus(),30);}
    else if(a==='flt-del'){fl.items.splice(i,1);write(fl);}
    else if(a==='flt-urm'){const it=fl.items[i];const id=e.target.closest('[data-uid]').dataset.uid;it.value=(Array.isArray(it.value)?it.value:[]).filter(x=>x!==id);if(!it.value.length)it.value=null;write(fl);}
    else if(a==='flt-bool'){fl.items[i].value=!fl.items[i].value;write(fl);}
    else if(a==='flt-ch'){const it=fl.items[i];const id=e.target.closest('[data-cid]').dataset.cid;const arr=Array.isArray(it.value)?it.value:(it.value?[it.value]:[]);it.value=arr.includes(id)?arr.filter(x=>x!==id):[...arr,id];write(fl);}
  });
  el.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-act=flt-ch],[data-act=flt-bool]')){e.preventDefault();e.target.click();}});
}

// Sort and group share one list editor
function orderPop(anchor,{key,title,max,empty,footer}){
  const V=viewRef();let q='';
  const list=()=>{const v=V();return clone((v[key]||[]).filter(s=>FIELDS.get(s.fieldId)&&FTABLE.get(s.fieldId)===v.tableId));};
  const write=l=>updateView(V().id,{[key]:l});
  const usable=f=>f.type!=='attachment';
  const build=()=>{
    const v=V(),t=tableOf(v),l=list();
    if(!l.length)return `<div class="pop-pad" style="width:280px"><div class="pop-t">${esc(title)}</div><input class="inp wide" data-q placeholder="Find a field" value="${esc(q)}" style="margin-bottom:6px" aria-label="Find a field"><div class="flist">${fieldsOf(t).filter(usable).map(f=>`<div class="fl-i" data-add="${esc(f.id)}" role="button" tabindex="0" ${q&&!f.name.toLowerCase().includes(q.toLowerCase())?'style="display:none"':''}>${ic(FT[f.type].icon)}<span>${esc(f.name)}</span></div>`).join('')}</div>${empty?`<p class="fe-desc">${esc(empty)}</p>`:''}</div>`;
    const used=new Set(l.map(s=>s.fieldId));const rest=fieldsOf(t).filter(f=>usable(f)&&!used.has(f.id));
    return `<div class="pop-pad srt"><div class="pop-t">${esc(title)}</div>${l.map((s,i)=>{const f=FIELDS.get(s.fieldId);const lb=sortLabels(f);return `<div class="srt-row" data-i="${i}">${fieldSelect('field',t,s.fieldId,{filter:x=>usable(x)&&(x.id===s.fieldId||!used.has(x.id))})}<select class="sel" data-k="dir" aria-label="Direction"><option value="asc" ${s.dir!=='desc'?'selected':''}>${esc(lb[0])}</option><option value="desc" ${s.dir==='desc'?'selected':''}>${esc(lb[1])}</option></select><button class="ibtn" data-act="o-del" aria-label="Remove">${ic('x')}</button></div>`;}).join('')}<div class="pop-foot">${l.length<max&&rest.length?`<select class="sel" data-k="add" style="max-width:220px"><option value="">+ Add another ${key==='sorts'?'sort':'group'}</option>${rest.map(f=>`<option value="${esc(f.id)}">${esc(f.name)}</option>`).join('')}</select>`:''}${footer?footer():''}</div></div>`;
  };
  const el=livePop(anchor,build);
  el.addEventListener('input',e=>{if(e.target.matches('[data-q]')){q=e.target.value;for(const r of $$('[data-add]',el))r.style.display=r.textContent.toLowerCase().includes(q.toLowerCase())?'':'none';}});
  el.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('[data-q]')){e.preventDefault();$$('[data-add]',el).find(r=>r.style.display!=='none')?.click();}else if(e.key==='Enter'&&e.target.matches('[data-add]'))e.target.click();});
  el.addEventListener('click',e=>{
    const ad=e.target.closest('[data-add]');if(ad){write([{fieldId:ad.dataset.add,dir:'asc'}]);return;}
    const b=e.target.closest('[data-act]');if(!b)return;const l=list();
    if(b.dataset.act==='o-del'){l.splice(+b.closest('[data-i]').dataset.i,1);write(l);}
    if(b.dataset.act==='g-collapse'){const v=V();for(const it of G.items||[])if(it.k==='g'&&it.depth===0)U.collapsed.add(v.id+it.path);scheduleRender();}
    if(b.dataset.act==='g-expand'){const v=V();for(const k of [...U.collapsed])if(k.startsWith(v.id))U.collapsed.delete(k);scheduleRender();}
  });
  el.addEventListener('change',e=>{
    const x=e.target,k=x.dataset.k;if(!k)return;const l=list();
    if(k==='add'){if(x.value)l.push({fieldId:x.value,dir:'asc'});}
    else{const i=+x.closest('[data-i]').dataset.i;if(k==='field')l[i].fieldId=x.value;if(k==='dir')l[i].dir=x.value;}
    write(l);
  });
  if(!list().length)setTimeout(()=>$('[data-q]',el)?.focus(),0);
}
function popSort(anchor){orderPop(anchor,{key:'sorts',title:'Sort by',max:5});}
function popGroup(anchor){orderPop(anchor,{key:'groups',title:'Group by',max:3,empty:'Records with the same value are grouped together. You can nest up to three levels.',footer:()=>`<span style="flex:1"></span><button class="btn ghost" data-act="g-collapse" style="height:28px">Collapse all</button><button class="btn ghost" data-act="g-expand" style="height:28px">Expand all</button>`});}

function popColor(anchor){
  const v=curView(),t=tableOf(v);const sels=fieldsOf(t).filter(f=>f.type==='singleSelect');
  openMenu(anchor,[{head:'Color records by a single select field'},{icon:'ban',label:'None',checked:!v.colorField,fn:()=>updateView(v.id,{colorField:null})},...sels.map(f=>({icon:FT[f.type].icon,label:f.name,checked:v.colorField===f.id,fn:()=>updateView(v.id,{colorField:f.id})})),...(sels.length?[]:[{label:'No single select fields yet',disabled:true}])]);
}
function popRowHeight(anchor){
  const v=curView();const cur=v.rowHeight||'short';
  openMenu(anchor,[{head:'Row height'},...[['short','Short','rows-4'],['medium','Medium','rows-3'],['tall','Tall','rows-2'],['extra','Extra tall','rectangle-horizontal']].map(([k,l,icn])=>({icon:icn,label:l,checked:cur===k,fn:()=>updateView(v.id,{rowHeight:k})}))]);
}
function popCards(anchor){
  const V=viewRef();
  const build=()=>{const v=V(),t=tableOf(v);
    return `<div class="pop-pad" style="width:300px"><label class="lbl" style="margin-top:2px">Cover image</label>${fieldSelect('coverField',t,v.coverField,{filter:f=>f.type==='attachment'||(f.type==='lookup'&&terminal(f)?.type==='attachment'),blank:'None'})}${v.type==='gallery'?`<label class="lbl">Card size</label><div class="seg">${['small','medium','large'].map(s=>`<button class="${(v.cardSize||'medium')===s?'on':''}" data-size="${s}">${s[0].toUpperCase()+s.slice(1)}</button>`).join('')}</div>`:''}${tglRow('Hide empty fields','c-empty',v.hideEmpty!==false)}<div class="pop-t" style="margin-top:12px">Fields on cards</div>${fieldToggles(v,t,'')}</div>`;};
  const el=livePop(anchor,build);bindFieldToggles(el,V);
  el.addEventListener('change',e=>{const k=e.target.dataset.k;if(!k)return;const v=V(),val=e.target.value||null;const p={[k]:val};
    // choosing a cover image switches its field on, since that toggle is what shows or hides the cover
    if(k==='coverField'&&val&&(v.hidden||[]).includes(val))p.hidden=v.hidden.filter(x=>x!==val);
    updateView(v.id,p);});
  el.addEventListener('click',e=>{const s=e.target.closest('[data-size]');if(s)updateView(V().id,{cardSize:s.dataset.size});if(e.target.closest('[data-act=c-empty]')){const v=V();updateView(v.id,{hideEmpty:v.hideEmpty===false});}});
}
function popCalendar(anchor){
  const V=viewRef();
  const build=()=>{const v=V(),t=tableOf(v);return `<div class="pop-pad" style="width:280px"><label class="lbl" style="margin-top:2px">Date field</label>${fieldSelect('dateField',t,v.dateField,{filter:isDateType,blank:'Choose a field…'})}<label class="lbl">End date (optional)</label>${fieldSelect('endField',t,v.endField,{filter:f=>isDateType(f)&&f.id!==v.dateField,blank:'None: single-day events'})}<p class="fe-desc">With an end date, records span several days.</p></div>`;};
  const el=livePop(anchor,build);
  el.addEventListener('change',e=>{const k=e.target.dataset.k;if(k)updateView(V().id,{[k]:e.target.value||null});});
}
function popTimeline(anchor){
  const V=viewRef();
  const build=()=>{const v=V(),t=tableOf(v);return `<div class="pop-pad" style="width:280px"><label class="lbl" style="margin-top:2px">Start date</label>${fieldSelect('startField',t,v.startField,{filter:isDateType,blank:'Choose a field…'})}<label class="lbl">End date</label>${fieldSelect('endField',t,v.endField,{filter:f=>isDateType(f)&&f.id!==v.startField,blank:'None: one-day bars'})}</div>`;};
  const el=livePop(anchor,build);
  el.addEventListener('change',e=>{const k=e.target.dataset.k;if(k)updateView(V().id,{[k]:e.target.value||null});});
}
// one grouping field (Timeline rows, Kanban stacks), opened from the toolbar where Grid has Group
function popOneGroup(anchor,k){
  const V=viewRef();
  const build=()=>{const v=V(),t=tableOf(v);const kb=k==='kanbanField';
    return `<div class="pop-pad" style="width:280px"><label class="lbl" style="margin-top:2px">${kb?'Stack cards by':'Group rows by'}</label>${fieldSelect(k,t,v[k],kb?{filter:f=>f.type==='singleSelect',blank:'Choose a field…'}:{filter:f=>!['attachment','longText'].includes(f.type),blank:'No grouping'})}<p class="fe-desc">${kb?'Each option of this single select becomes a stack.':'Records with the same value share a group.'}</p>${kb?stackToggles(v,t):''}</div>`;};
  const el=livePop(anchor,build);
  el.addEventListener('change',e=>{const kk=e.target.dataset.k;if(!kk)return;const v=V();const p={[kk]:e.target.value||null};
    // hidden stacks belong to the old field's options, so a new stack field starts with every stack showing
    if(kk==='kanbanField'&&v.hiddenStacks?.length)p.hiddenStacks=[];
    updateView(v.id,p);});
  el.addEventListener('click',e=>{const r=e.target.closest('[data-sid]');if(!r)return;const v=V();const sid=r.dataset.sid;setStackHidden(v.id,sid,!(v.hiddenStacks||[]).includes(sid));});
  el.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('[data-sid] .tgl')){e.preventDefault();e.target.click();}});
}
// show or hide each kanban stack; counts follow the view's filters
function stackToggles(v,t){
  const f=FIELDS.get(v.kanbanField);if(!f||f.type!=='singleSelect'||FTABLE.get(f.id)!==t.id)return '';
  const {stacks,by}=kbStacks(v,f);const hid=new Set(v.hiddenStacks||[]);
  return `<div class="pop-t" style="margin-top:12px">Stacks</div><div class="flist">${stacks.map(s=>{const on=!hid.has(s.id);return `<div class="fl-i st-i" data-sid="${esc(s.id)}"><span class="tgl${on?' on':''}" role="switch" aria-checked="${on}" aria-label="Show ${esc(s.name)}" tabindex="0"></span>${s.id?pill(s):'<span class="st-unc">Uncategorized</span>'}<span class="st-n">${by.get(s.id).length}</span></div>`;}).join('')}</div>`;
}
// fields shown on timeline bars after the name (barFields: ids, in field order); nothing extra by default
function popBars(anchor){
  const V=viewRef();
  const build=()=>{const v=V(),t=tableOf(v);const on=new Set(v.barFields||[]);
    const fs=orderedFields(v,t).slice(1).filter(f=>f.type!=='attachment');
    return `<div class="pop-pad" style="width:300px"><div class="pop-t" style="margin-top:2px">Fields on bars</div><p class="fe-desc" style="margin:0 0 8px">The record name always shows. Turn on fields to add them after it.</p><div class="flist">${fs.map(f=>`<div class="fl-i" data-fid="${esc(f.id)}"><span class="tgl${on.has(f.id)?' on':''}" role="switch" aria-checked="${on.has(f.id)}"></span>${ic(FT[f.type].icon)}<span>${esc(f.name)}</span></div>`).join('')||'<div class="pop-empty">No other fields</div>'}</div></div>`;};
  const el=livePop(anchor,build);
  el.addEventListener('click',e=>{const r=e.target.closest('.fl-i');if(!r||!S.canWrite)return;const v=V();const on=new Set(v.barFields||[]);on.has(r.dataset.fid)?on.delete(r.dataset.fid):on.add(r.dataset.fid);
    const order=orderedFields(v,tableOf(v)).map(f=>f.id);updateView(v.id,{barFields:order.filter(id=>on.has(id))});});
}
function popSummary(anchor,fid){
  const v=curView(),f=FIELDS.get(fid);if(!f)return;const cur=v.summaries?.[fid]||'none';
  openMenu(anchor,[{head:`Summarize ${f.name}`},...sumsFor(f).map(k=>({label:SUMS[k],checked:cur===k,fn:()=>updateView(v.id,{summaries:{[fid]:k}})}))]);
}
