// ===== Utilities =====
const $=(s,el=document)=>el.querySelector(s);
const $$=(s,el=document)=>Array.from(el.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ALNUM='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function uid(p){let s=p;const a=crypto.getRandomValues(new Uint8Array(14));for(const b of a)s+=ALNUM[b%62];return s;}
const ic=(n,c)=>{const fill=!!c&&/\bfill\b/.test(c);const rest=c?c.replace(/\bfill\b/,'').trim():'';return `<i class="${fill?'ph-fill':'ph'} ph-${n}${rest?' '+rest:''}" aria-hidden="true"></i>`;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const pad=n=>String(n).padStart(2,'0');
const clone=x=>x==null?x:JSON.parse(JSON.stringify(x));
const MONTHS=['January','February','March','April','May','June','July','August','September','October','November','December'];
const MON=MONTHS.map(m=>m.slice(0,3));
const DOW=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const DOW3=DOW.map(d=>d.slice(0,3));
const MOD=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent)?'⌘':'Ctrl+';
function ymd(d){return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());}
function ymdhm(d){return ymd(d)+'T'+pad(d.getHours())+':'+pad(d.getMinutes());}
function parseDate(v){
  if(v==null||v==='')return null;
  if(v instanceof Date)return isNaN(v)?null:v;
  if(typeof v==='number')return new Date(v);
  const s=String(v);
  if(s.includes('T')&&/(Z|[+-]\d\d:?\d\d)$/i.test(s)){const d=new Date(s);return isNaN(d)?null:d;}
  const m=/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/.exec(s);
  if(m)return new Date(+m[1],+m[2]-1,+m[3],+(m[4]||0),+(m[5]||0));
  return null;
}
function parseLooseDate(s){
  s=String(s??'').trim();if(!s)return null;
  const l=s.toLowerCase(),t=today();
  if(l==='today')return t;if(l==='tomorrow')return addDays(t,1);if(l==='yesterday')return addDays(t,-1);
  const d=parseDate(s);if(d)return d;
  const m=/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?(?:\s+(\d{1,2}):(\d{2})\s*([ap]m?)?)?$/i.exec(s);
  if(m){let y=m[3]?+m[3]:t.getFullYear();if(y<100)y+=2000;let h=+(m[4]||0);if(m[6]&&/p/i.test(m[6])&&h<12)h+=12;if(m[6]&&/a/i.test(m[6])&&h===12)h=0;const r=new Date(y,+m[1]-1,+m[2],h,+(m[5]||0));return isNaN(r)?null:r;}
  const n=Date.parse(s);return isNaN(n)?null:new Date(n);
}
function today(){const d=new Date();d.setHours(0,0,0,0);return d;}
function sod(d){const r=new Date(d);r.setHours(0,0,0,0);return r;}
function addDays(d,n){const r=new Date(d);r.setDate(r.getDate()+n);return r;}
function daysInMonth(d){return new Date(d.getFullYear(),d.getMonth()+1,0).getDate();}
function addMonths(d,n){const r=new Date(d);const day=r.getDate();r.setDate(1);r.setMonth(r.getMonth()+n);r.setDate(Math.min(day,daysInMonth(r)));return r;}
function dayDiff(a,b){return Math.round((sod(b)-sod(a))/864e5);}
const hasTime=d=>!!(d&&(d.getHours()||d.getMinutes()));
function fmtTime(d,h24){const h=d.getHours(),m=d.getMinutes();return h24?pad(h)+':'+pad(m):((h%12)||12)+':'+pad(m)+(h<12?'am':'pm');}
function fmtDate(v,o={}){
  const d=parseDate(v);if(!d)return '';
  let s;
  switch(o.dateFormat){
    case 'iso':s=ymd(d);break;
    case 'friendly':s=MONTHS[d.getMonth()]+' '+d.getDate()+', '+d.getFullYear();break;
    case 'european':s=d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear();break;
    default:s=(d.getMonth()+1)+'/'+d.getDate()+'/'+d.getFullYear();
  }
  if(o.includeTime)s+=' '+fmtTime(d,o.timeFormat==='24');
  return s;
}
function fmtNum(n,p){if(typeof n!=='number'||!isFinite(n))return '';return n.toLocaleString('en-US',p==null?{maximumFractionDigits:4}:{minimumFractionDigits:p,maximumFractionDigits:p});}
function relTime(iso){const d=parseDate(iso);if(!d)return '';const s=(Date.now()-d)/1000;if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';if(s<604800)return Math.floor(s/86400)+'d ago';return fmtDate(d,{dateFormat:'friendly'});}
const cmpText=(a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:'base'});
function debounce(fn,ms){let t,args;const f=(...a)=>{args=a;clearTimeout(t);t=setTimeout(()=>{t=null;fn(...args);},ms);};f.flush=()=>{if(t){clearTimeout(t);t=null;fn(...args);}};return f;}
const isEmptyV=v=>v==null||v===''||(Array.isArray(v)&&!v.length);
function sameVal(a,b){if(a===b)return true;if(isEmptyV(a)&&isEmptyV(b))return true;if(isEmptyV(a)||isEmptyV(b))return false;return JSON.stringify(a)===JSON.stringify(b);}
function safeUrl(u){u=String(u||'').trim();if(/^https?:\/\//i.test(u))return u;if(/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(u))return 'https://'+u;return null;}
function safeImg(u){u=String(u||'');return /^(https:\/\/|\/_blob\/|blob:|data:image\/(png|jpe?g|gif|webp);)/i.test(u)?u:null;}
function uniqueName(names,base){let n=base,i=2;const set=new Set(names.map(x=>String(x).toLowerCase()));while(set.has(n.toLowerCase()))n=base+' '+(i++);return n;}
const COLORS=['blue','cyan','teal','green','yellow','orange','red','pink','purple','gray'];
const BASE_HEX={blue:'#1d5fd1',cyan:'#0a78a8',teal:'#0b7a75',green:'#1b7a33',yellow:'#9a6800',orange:'#c24914',red:'#c4173e',pink:'#b0177f',purple:'#6333c9',gray:'#4b4f56'};

// ===== Field and view types =====
const FT={
  link:{label:'Link to another record',icon:'arrow-square-up-right',desc:'Link to records in another table.'},
  text:{label:'Single line text',icon:'text-aa',desc:'A single line of text.'},
  longText:{label:'Long text',icon:'text-align-left',desc:'A long text field that can span several lines.'},
  attachment:{label:'Attachment',icon:'paperclip',desc:'Images, documents or other files.'},
  checkbox:{label:'Checkbox',icon:'check-square',desc:'Check or uncheck to show status.'},
  multipleSelect:{label:'Multiple select',icon:'list-checks',desc:'Pick one or more options from a list.'},
  singleSelect:{label:'Single select',icon:'caret-circle-down',desc:'Pick one option from a list.'},
  date:{label:'Date',icon:'calendar-blank',desc:'A date, with an optional time.'},
  phone:{label:'Phone number',icon:'phone',desc:'A telephone number.'},
  email:{label:'Email',icon:'envelope-simple',desc:'An email address.'},
  url:{label:'URL',icon:'link',desc:'A web address.'},
  number:{label:'Number',icon:'hash',desc:'An integer or decimal number.'},
  currency:{label:'Currency',icon:'currency-dollar',desc:'An amount of money.'},
  percent:{label:'Percent',icon:'percent',desc:'A percentage.'},
  rating:{label:'Rating',icon:'star',desc:'A rating on a scale.'},
  formula:{label:'Formula',icon:'function',computed:true,desc:'Compute a value from other fields.'},
  rollup:{label:'Rollup',icon:'sigma',computed:true,desc:'Summarize a field across linked records.'},
  count:{label:'Count',icon:'number-circle-one',computed:true,desc:'Count the linked records.'},
  lookup:{label:'Lookup',icon:'magnifying-glass',computed:true,desc:'Show a field from linked records.'},
  createdTime:{label:'Created time',icon:'clock',computed:true,desc:'When each record was created.'},
  lastModifiedTime:{label:'Last modified time',icon:'clock-counter-clockwise',computed:true,desc:'When each record last changed.'},
  autoNumber:{label:'Autonumber',icon:'list-numbers',computed:true,desc:'A unique number for each record.'},
};
const TYPE_ORDER=Object.keys(FT);
/* ---------- Brand (front end is "Bento"; code and repo stay Tablecraft) ---------- */
const BRAND='Bento';
let LOGO_N=0;
function logoSVG(cls='tm-logo'){const id='bm'+(++LOGO_N);return `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true"><defs><mask id="${id}"><rect width="32" height="32" fill="#fff"/><path d="M11 7.5V24.5H17.75A4.25 4.25 0 0 0 17.75 16H11M11 16H16.75A4.25 4.25 0 0 0 16.75 7.5H11" fill="none" stroke="#000" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"/></mask></defs><rect width="32" height="32" rx="8" fill="currentColor" mask="url(#${id})"/></svg>`;}
const VT={
  grid:{label:'Grid',icon:'table',color:'#166ee1'},
  kanban:{label:'Kanban',icon:'kanban',color:'#048a0e'},
  calendar:{label:'Calendar',icon:'calendar-blank',color:'#d54401'},
  timeline:{label:'Timeline',icon:'chart-bar-horizontal',color:'#dc043b'},
  gallery:{label:'Gallery',icon:'squares-four',color:'#7c37ef'},
  form:{label:'Form',icon:'clipboard-text',color:'#dd04a8'},
};
function defaultOptions(type){
  switch(type){
    case 'number':return {precision:0};
    case 'currency':return {symbol:'$',precision:2};
    case 'percent':return {precision:0};
    case 'rating':return {max:5};
    case 'singleSelect':case 'multipleSelect':return {choices:[]};
    case 'date':return {dateFormat:'local',includeTime:false,timeFormat:'12'};
    case 'createdTime':case 'lastModifiedTime':return {dateFormat:'local',includeTime:true,timeFormat:'12'};
    case 'link':return {tableId:null,inverseFieldId:null,single:false};
    case 'lookup':return {linkFieldId:null,fieldId:null};
    case 'rollup':return {linkFieldId:null,fieldId:null,fn:'SUM',format:'number',precision:0};
    case 'count':return {linkFieldId:null};
    case 'formula':return {formula:'',format:'auto',precision:null};
    default:return {};
  }
}

// ===== State =====
const S={tables:new Map(),views:new Map(),records:new Map(),comments:new Map(),meta:new Map(),byTable:new Map(),mode:'loading',canWrite:true,loaded:false};
const U={baseId:null,home:false,tableId:null,viewId:null,side:innerWidth>900,search:'',viewQ:'',active:null,sel:new Set(),collapsed:new Set(),pinned:new Set(),undo:[],redo:[],cal:{},tl:{},showHidden:false,showComments:innerWidth>1100,formDraft:{},formDone:{}};
const FIELDS=new Map(),FTABLE=new Map();
let CACHE=new Map(),KIND_CACHE=new Map(),BYT_DIRTY=true;
function reindexFields(){FIELDS.clear();FTABLE.clear();for(const t of S.tables.values())for(const f of t.fields||[]){FIELDS.set(f.id,f);FTABLE.set(f.id,t.id);}}
function rebuildByTable(){
  const bt=new Map();for(const id of S.tables.keys())bt.set(id,[]);
  for(const r of S.records.values()){const a=bt.get(r.t);if(a)a.push(r);}
  for(const a of bt.values())a.sort((x,y)=>(x.o??0)-(y.o??0)||(x.n??0)-(y.n??0)||(x.id<y.id?-1:1));
  S.byTable=bt;BYT_DIRTY=false;
}
function recsOf(tid){if(BYT_DIRTY)rebuildByTable();return S.byTable.get(tid)||[];}
// ----- bases: each doc in the meta collection is a base; a table's b names its base (tables written before bases existed belong to 'base') -----
const DEFAULT_BASE='base';
const baseOf=t=>t?.b||DEFAULT_BASE;
const curBase=()=>S.meta.get(U.baseId)||{name:'Untitled base',color:'blue'};
const basesSorted=()=>[...S.meta.values()].sort((a,b)=>(a.order??0)-(b.order??0)||cmpText(a.name||'',b.name||''));
const tablesSorted=()=>[...S.tables.values()].filter(t=>baseOf(t)===U.baseId).sort((a,b)=>(a.order??0)-(b.order??0)||cmpText(a.name,b.name));
const viewsOf=tid=>[...S.views.values()].filter(v=>v.tableId===tid).sort((a,b)=>(a.order??0)-(b.order??0)||cmpText(a.name,b.name));
const curTable=()=>S.tables.get(U.tableId);
let TMP_VIEW=null;
function curView(){const v=S.views.get(U.viewId);if(v)return v;const t=curTable();if(!t)return null;if(!TMP_VIEW||TMP_VIEW.tableId!==t.id)TMP_VIEW={id:'_tmp'+t.id,tableId:t.id,name:'Grid view',type:'grid',order:0,tmp:true};return TMP_VIEW;}
const fieldsOf=t=>t?.fields||[];
function primaryField(t){const fs=fieldsOf(t);return fs.find(f=>f.id===t.primaryFieldId)||fs[0];}
function findFieldByName(t,name){const fs=fieldsOf(t);return fs.find(f=>f.name===name)||fs.find(f=>f.name.toLowerCase()===String(name).toLowerCase());}
const isComputed=f=>!!FT[f?.type]?.computed;
const choiceOf=(f,id)=>(f?.options?.choices||[]).find(c=>c.id===id);
const isDateType=f=>!!f&&['date','createdTime','lastModifiedTime'].includes(f.type);

// ===== Values =====
const raw=(rec,f)=>rec?.c?.[f.id];
function val(rec,f){
  if(!rec||!f)return null;
  const tp=f.type;
  if(!FT[tp]?.computed&&tp!=='link'){const v=rec.c?.[f.id];return v===undefined?null:v;}
  const key=rec.id+'|'+f.id;
  if(CACHE.has(key))return CACHE.get(key);
  CACHE.set(key,tp==='formula'?ERR:null);
  let v=null;const o=f.options||{};
  try{
    switch(tp){
      case 'link':{const a=rec.c?.[f.id];v=Array.isArray(a)?a.filter(id=>{const r=S.records.get(id);return r&&(!o.tableId||r.t===o.tableId);}):[];break;}
      case 'createdTime':v=rec.ct||null;break;
      case 'lastModifiedTime':v=rec.mt||rec.ct||null;break;
      case 'autoNumber':v=rec.n??null;break;
      case 'count':{const lf=FIELDS.get(o.linkFieldId);v=lf?val(rec,lf).length:0;break;}
      case 'lookup':{const lf=FIELDS.get(o.linkFieldId),tf=FIELDS.get(o.fieldId);v=[];if(lf&&tf)for(const id of val(rec,lf)){const x=val(S.records.get(id),tf);if(Array.isArray(x))v.push(...x);else if(!isEmptyV(x))v.push(x);}break;}
      case 'rollup':{const lf=FIELDS.get(o.linkFieldId),tf=FIELDS.get(o.fieldId);if(lf&&tf){const vals=[];for(const id of val(rec,lf)){const x=val(S.records.get(id),tf);if(Array.isArray(x))vals.push(...x);else vals.push(x);}v=rollupCalc(o.fn||'SUM',vals,tf);}break;}
      case 'formula':v=evalFormula(f,rec);break;
    }
  }catch(e){v=tp==='formula'?ERR:null;}
  CACHE.set(key,v);return v;
}
function terminal(f){let g=f,i=0;while(g&&g.type==='lookup'&&i++<8){const n=FIELDS.get(g.options?.fieldId);if(!n)break;g=n;}return g||f;}
const ROLLUP_FNS=['SUM','AVERAGE','MIN','MAX','COUNT','COUNTA','COUNTALL','CONCATENATE','ARRAYUNIQUE','AND','OR'];
function rollupCalc(fn,vals,tf){
  const term=terminal(tf);
  const nums=vals.map(x=>typeof x==='number'?x:typeof x==='boolean'?+x:(x!=null&&x!==''&&!isErr(x)&&!isNaN(+x)?+x:null)).filter(x=>x!=null);
  switch(fn){
    case 'SUM':return nums.reduce((a,b)=>a+b,0);
    case 'AVERAGE':return nums.length?nums.reduce((a,b)=>a+b,0)/nums.length:null;
    case 'MIN':case 'MAX':{
      if(isDateType(term)){const ds=vals.map(parseDate).filter(Boolean);if(!ds.length)return null;return new Date(fn==='MIN'?Math.min(...ds):Math.max(...ds));}
      if(!nums.length)return null;return fn==='MIN'?Math.min(...nums):Math.max(...nums);}
    case 'COUNT':return nums.length;
    case 'COUNTA':return vals.filter(x=>!isEmptyV(x)).length;
    case 'COUNTALL':return vals.length;
    case 'CONCATENATE':return vals.filter(x=>!isEmptyV(x)).map(x=>dispScalar(x,term)).join(', ');
    case 'ARRAYUNIQUE':return [...new Set(vals.filter(x=>!isEmptyV(x)).map(x=>dispScalar(x,term)))].join(', ');
    case 'AND':return vals.length>0&&vals.every(x=>!!x);
    case 'OR':return vals.some(x=>!!x);
  }
  return null;
}
function primaryText(rec){if(!rec)return '';const t=S.tables.get(rec.t);const pf=t&&primaryField(t);const s=pf?disp(rec,pf):'';return s||'Unnamed record';}
const disp=(rec,f)=>dispVal(val(rec,f),f);
// US-style numbers read as (555) 555-5555, with +1 kept for 11 digits; anything else (international, extensions) stays as typed
function fmtPhone(v){
  const s=String(v??'').trim();if(!/^[\d\s().+\-]+$/.test(s))return s;
  const d=s.replace(/\D/g,'');
  if(d.length===10&&!s.startsWith('+'))return `(${d.slice(0,3)}) ${d.slice(3,6)}-${d.slice(6)}`;
  if(d.length===11&&d[0]==='1')return `+1 (${d.slice(1,4)}) ${d.slice(4,7)}-${d.slice(7)}`;
  return s;
}
function dispVal(v,f){
  if(isErr(v))return '#ERROR!';
  if(isEmptyV(v))return '';
  const o=f.options||{};
  switch(f.type){
    case 'phone':return fmtPhone(v);
    case 'number':return fmtNum(+v,o.precision??0);
    case 'currency':return (o.symbol??'$')+fmtNum(+v,o.precision??2);
    case 'percent':return fmtNum(+v*100,o.precision??0)+'%';
    case 'rating':return String(v);
    case 'checkbox':return v?'checked':'';
    case 'singleSelect':return choiceOf(f,v)?.name||'';
    case 'multipleSelect':return (Array.isArray(v)?v:[v]).map(id=>choiceOf(f,id)?.name).filter(Boolean).join(', ');
    case 'date':case 'createdTime':case 'lastModifiedTime':return fmtDate(v,o);
    case 'link':return (Array.isArray(v)?v:[v]).map(id=>primaryText(S.records.get(id))).join(', ');
    case 'attachment':return (v||[]).map(a=>a.name||'file').join(', ');
    case 'lookup':{const t=terminal(f);return (Array.isArray(v)?v:[v]).map(x=>dispScalar(x,t)).filter(s=>s!=='').join(', ');}
    case 'count':case 'autoNumber':return String(v);
    case 'rollup':case 'formula':return fmtComputed(v,o);
    default:return String(v);
  }
}
function dispScalar(x,f){
  if(!f)return String(x??'');
  if(f.type==='multipleSelect'||f.type==='singleSelect')return choiceOf(f,x)?.name||'';
  if(f.type==='link')return primaryText(S.records.get(x));
  if(f.type==='attachment')return x?.name||'';
  return dispVal(x,f);
}
function fmtComputed(v,o={}){
  if(isErr(v))return '#ERROR!';
  if(v==null||v==='')return '';
  if(v instanceof Date)return fmtDate(v,{dateFormat:o.dateFormat,includeTime:o.includeTime??hasTime(v)});
  if(typeof v==='number'){
    if(!isFinite(v))return '#ERROR!';
    switch(o.format){
      case 'currency':return (o.symbol??'$')+fmtNum(v,o.precision??2);
      case 'percent':return fmtNum(v*100,o.precision??0)+'%';
      case 'number':return fmtNum(v,o.precision??0);
      default:return o.precision!=null?fmtNum(v,o.precision):fmtNum(v,null);
    }
  }
  if(typeof v==='boolean')return v?'✓':'';
  if(Array.isArray(v))return v.join(', ');
  return String(v);
}
function kindOf(f){
  switch(f.type){
    case 'number':case 'currency':case 'percent':case 'rating':case 'count':case 'autoNumber':return 'number';
    case 'checkbox':return 'bool';
    case 'singleSelect':return 'select';
    case 'multipleSelect':return 'multi';
    case 'date':case 'createdTime':case 'lastModifiedTime':return 'date';
    case 'link':return 'link';
    case 'attachment':return 'attach';
    case 'rollup':{const fn=f.options?.fn;if(fn==='CONCATENATE'||fn==='ARRAYUNIQUE')return 'text';if(fn==='AND'||fn==='OR')return 'bool';if((fn==='MIN'||fn==='MAX')&&isDateType(terminal(FIELDS.get(f.options?.fieldId))))return 'date';return 'number';}
    case 'formula':{
      if(KIND_CACHE.has(f.id))return KIND_CACHE.get(f.id);
      let k='text';
      for(const r of recsOf(FTABLE.get(f.id))){const v=val(r,f);if(v==null||v===''||isErr(v))continue;k=typeof v==='number'?'number':v instanceof Date?'date':typeof v==='boolean'?'bool':'text';break;}
      KIND_CACHE.set(f.id,k);return k;
    }
    default:return 'text';
  }
}
function sortKey(rec,f){
  const v=val(rec,f);if(isErr(v))return null;
  switch(f.type){
    case 'singleSelect':{const i=(f.options?.choices||[]).findIndex(c=>c.id===v);return i<0?null:i;}
    case 'multipleSelect':{if(!v?.length)return null;const ch=f.options?.choices||[];return Math.min(...v.map(id=>{const i=ch.findIndex(c=>c.id===id);return i<0?999:i;}));}
    case 'checkbox':return v?1:0;
  }
  const k=kindOf(f);
  if(k==='number')return typeof v==='number'?v:(isEmptyV(v)?null:(isNaN(+v)?null:+v));
  if(k==='date'){const d=parseDate(v);return d?d.getTime():null;}
  if(k==='bool')return v?1:0;
  const s=disp(rec,f);return s===''?null:s;
}
function cmpRecs(a,b,f,dir){
  const x=sortKey(a,f),y=sortKey(b,f);
  if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;
  const c=(typeof x==='number'&&typeof y==='number')?x-y:cmpText(x,y);
  return dir==='desc'?-c:c;
}
function sortLabels(f){const k=kindOf(f);if(k==='number'||k==='date')return ['1 → 9','9 → 1'];if(k==='bool')return ['☐ → ☑','☑ → ☐'];if(k==='select'||k==='multi')return ['first → last','last → first'];return ['A → Z','Z → A'];}
function groupKey(rec,f){
  const v=val(rec,f);if(isEmptyV(v)||isErr(v))return '';
  switch(f.type){
    case 'singleSelect':return String(v);
    case 'multipleSelect':case 'link':return v.join(',');
    case 'checkbox':return v?'1':'';
    case 'date':{const d=parseDate(v);return d?ymd(d):'';}
    default:return disp(rec,f);
  }
}

// ===== Filters =====
const OPS={
  text:[['contains','contains'],['doesNotContain','does not contain'],['is','is'],['isNot','is not'],['isEmpty','is empty'],['isNotEmpty','is not empty']],
  link:[['contains','contains'],['doesNotContain','does not contain'],['isEmpty','is empty'],['isNotEmpty','is not empty']],
  number:[['=','='],['!=','≠'],['<','<'],['<=','≤'],['>','>'],['>=','≥'],['isEmpty','is empty'],['isNotEmpty','is not empty']],
  bool:[['is','is']],
  select:[['is','is'],['isNot','is not'],['isAnyOf','is any of'],['isNoneOf','is none of'],['isEmpty','is empty'],['isNotEmpty','is not empty']],
  multi:[['hasAnyOf','has any of'],['hasAllOf','has all of'],['hasNoneOf','has none of'],['isEmpty','is empty'],['isNotEmpty','is not empty']],
  date:[['is','is'],['isBefore','is before'],['isAfter','is after'],['isOnOrBefore','is on or before'],['isOnOrAfter','is on or after'],['isWithin','is within'],['isEmpty','is empty'],['isNotEmpty','is not empty']],
  attach:[['isNotEmpty','has files'],['isEmpty','has no files']],
};
const DATE_REFS=[['today','today'],['tomorrow','tomorrow'],['yesterday','yesterday'],['oneWeekAgo','one week ago'],['oneWeekFromNow','one week from now'],['oneMonthAgo','one month ago'],['oneMonthFromNow','one month from now'],['exactDate','exact date']];
const DATE_WITHIN=[['pastWeek','the past week'],['pastMonth','the past month'],['pastYear','the past year'],['nextWeek','the next week'],['nextMonth','the next month'],['nextYear','the next year']];
function resolveDateRef(q){
  const t=today();
  switch(q?.mode){
    case 'today':return t;case 'tomorrow':return addDays(t,1);case 'yesterday':return addDays(t,-1);
    case 'oneWeekAgo':return addDays(t,-7);case 'oneWeekFromNow':return addDays(t,7);
    case 'oneMonthAgo':return addMonths(t,-1);case 'oneMonthFromNow':return addMonths(t,1);
    case 'exactDate':{const d=parseDate(q.date);return d?sod(d):null;}
  }
  return null;
}
function passFilter(rec,flt){
  const items=flt?.items||[];if(!items.length)return true;
  const res=[];for(const it of items){const r=testCond(rec,it);if(r!==null)res.push(r);}
  if(!res.length)return true;
  return flt.conj==='or'?res.some(Boolean):res.every(Boolean);
}
function testCond(rec,it){
  const f=FIELDS.get(it.fieldId);if(!f)return null;
  const op=it.op,v=val(rec,f);
  const empty=isEmptyV(v)||isErr(v)||(f.type==='checkbox'&&!v);
  if(op==='isEmpty')return empty;
  if(op==='isNotEmpty')return !empty;
  const k=kindOf(f),q=it.value;
  if(k==='bool')return !!v===!!q;
  if(q==null||q===''||(Array.isArray(q)&&!q.length)||(typeof q==='object'&&!Array.isArray(q)&&!q.mode))return null;
  switch(k){
    case 'text':case 'link':{const s=disp(rec,f).toLowerCase(),t=String(q).toLowerCase();switch(op){case 'contains':return s.includes(t);case 'doesNotContain':return !s.includes(t);case 'is':return s===t;case 'isNot':return s!==t;}return null;}
    case 'number':{
      const n=typeof v==='number'?v:(isEmptyV(v)||isErr(v)?null:+v);let x=parseFloat(q);if(isNaN(x))return null;if(f.type==='percent')x/=100;
      if(n==null||isNaN(n))return op==='!=';
      switch(op){case '=':return Math.abs(n-x)<1e-9;case '!=':return Math.abs(n-x)>=1e-9;case '<':return n<x;case '<=':return n<=x;case '>':return n>x;case '>=':return n>=x;}return null;}
    case 'select':{const arr=Array.isArray(q)?q:[q];switch(op){case 'is':return v===arr[0];case 'isNot':return v!==arr[0];case 'isAnyOf':return arr.includes(v);case 'isNoneOf':return !arr.includes(v);}return null;}
    case 'multi':{const have=v||[],arr=Array.isArray(q)?q:[q];switch(op){case 'hasAnyOf':return arr.some(x=>have.includes(x));case 'hasAllOf':return arr.every(x=>have.includes(x));case 'hasNoneOf':return !arr.some(x=>have.includes(x));}return null;}
    case 'date':{
      const d=parseDate(v);
      if(op==='isWithin'){if(!d)return false;const t=today(),day=sod(d);switch(q.mode){case 'pastWeek':return day>=addDays(t,-7)&&day<=t;case 'pastMonth':return day>=addMonths(t,-1)&&day<=t;case 'pastYear':return day>=addMonths(t,-12)&&day<=t;case 'nextWeek':return day>=t&&day<=addDays(t,7);case 'nextMonth':return day>=t&&day<=addMonths(t,1);case 'nextYear':return day>=t&&day<=addMonths(t,12);}return null;}
      const ref=resolveDateRef(q);if(!ref)return null;if(!d)return false;
      const c=dayDiff(ref,d);
      switch(op){case 'is':return c===0;case 'isBefore':return c<0;case 'isAfter':return c>0;case 'isOnOrBefore':return c<=0;case 'isOnOrAfter':return c>=0;}return null;}
  }
  return null;
}
function orderedFields(view,t){
  const fs=fieldsOf(t),pf=primaryField(t);if(!pf)return [];
  const byId=new Map(fs.map(f=>[f.id,f]));const out=[];const seen=new Set([pf.id]);
  for(const id of view?.fieldOrder||[]){const f=byId.get(id);if(f&&!seen.has(id)){out.push(f);seen.add(id);}}
  for(const f of fs)if(!seen.has(f.id)){out.push(f);seen.add(f.id);}
  return [pf,...out];
}
function visibleFields(view,t){const hid=new Set(view?.hidden||[]);const pf=primaryField(t);return orderedFields(view,t).filter(f=>f===pf||!hid.has(f.id));}
function viewRecords(view){
  const t=S.tables.get(view.tableId);
  let out=recsOf(view.tableId).filter(r=>U.pinned.has(r.id)||passFilter(r,view.filters));
  const q=U.search.trim().toLowerCase();
  if(q&&t){const fs=visibleFields(view,t);out=out.filter(r=>fs.some(f=>disp(r,f).toLowerCase().includes(q)));}
  const sorts=(view.sorts||[]).filter(s=>FIELDS.get(s.fieldId));
  if(sorts.length)out=out.slice().sort((a,b)=>{for(const s of sorts){const c=cmpRecs(a,b,FIELDS.get(s.fieldId),s.dir);if(c)return c;}return (a.o??0)-(b.o??0);});
  return out;
}
function rowColor(view,rec){const f=FIELDS.get(view.colorField);if(!f||f.type!=='singleSelect')return null;return choiceOf(f,val(rec,f))?.color||null;}
