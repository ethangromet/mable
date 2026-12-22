// ===== Utilities =====
const $=(s,el=document)=>el.querySelector(s);
const $$=(s,el=document)=>Array.from(el.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ALNUM='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
function uid(p){let s=p;const a=crypto.getRandomValues(new Uint8Array(14));for(const b of a)s+=ALNUM[b%62];return s;}
// icons come from the Lucide icon font; the class must start with icon-<name> for its CSS to match
const ic=(n,c)=>{const rest=c?c.replace(/\bfill\b/,'').trim():'';return `<i class="icon-${n} ic${rest?' '+rest:''}" aria-hidden="true"></i>`;};
// Lucide has outline icons only, so a filled star (ratings) is drawn inline
const STAR_F='<svg class="ic star-f" viewBox="0 0 24 24" aria-hidden="true"><path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>';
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
// dayFirst: 5/12 is the 5th of December. Without it 5/12 is May 12, but 31/12 can only be a day first, so it's read that way
function parseLooseDate(s,dayFirst=false){
  s=String(s??'').trim();if(!s)return null;
  const l=s.toLowerCase(),t=today();
  if(l==='today')return t;if(l==='tomorrow')return addDays(t,1);if(l==='yesterday')return addDays(t,-1);
  const d=parseDate(s);if(d)return d;
  const m=/^(\d{1,2})[\/.\-](\d{1,2})(?:[\/.\-](\d{2,4}))?(?:,?\s+(\d{1,2}):(\d{2})\s*([ap]m?)?)?$/i.exec(s);
  if(m){
    let y=m[3]?+m[3]:t.getFullYear();if(y<100)y+=2000;let h=+(m[4]||0);if(m[6]&&/p/i.test(m[6])&&h<12)h+=12;if(m[6]&&/a/i.test(m[6])&&h===12)h=0;
    let mo=+m[1],day=+m[2];if(dayFirst)[mo,day]=[day,mo];if(mo>12&&day<=12)[mo,day]=[day,mo];
    const r=new Date(y,mo-1,day,h,+(m[5]||0));
    return r.getMonth()===mo-1&&r.getDate()===day?r:null;// no such day (31/31, 2/30): not a date, rather than some later one
  }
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
const fmtMoney=(n,sym,p)=>{const s=fmtNum(Math.abs(n),p);return s===''?'':(n<0&&/[1-9]/.test(s)?'-':'')+sym+s;};
function relTime(iso){const d=parseDate(iso);if(!d)return '';const s=(Date.now()-d)/1000;if(s<60)return 'just now';if(s<3600)return Math.floor(s/60)+'m ago';if(s<86400)return Math.floor(s/3600)+'h ago';if(s<604800)return Math.floor(s/86400)+'d ago';return fmtDate(d,{dateFormat:'friendly'});}
const cmpText=(a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true,sensitivity:'base'});
function debounce(fn,ms){let t,args;const f=(...a)=>{args=a;clearTimeout(t);t=setTimeout(()=>{t=null;fn(...args);},ms);};f.flush=()=>{if(t){clearTimeout(t);t=null;fn(...args);}};return f;}
const isEmptyV=v=>v==null||v===''||(Array.isArray(v)&&!v.length);
function sameVal(a,b){if(a===b)return true;if(isEmptyV(a)&&isEmptyV(b))return true;if(isEmptyV(a)||isEmptyV(b))return false;return JSON.stringify(a)===JSON.stringify(b);}
function safeUrl(u){u=String(u||'').trim();if(/^https?:\/\//i.test(u))return u;if(/^[\w.-]+\.[a-z]{2,}(\/.*)?$/i.test(u))return 'https://'+u;return null;}
// demo/… is a sample photo shipped with the app (the Template base uses them)
function safeImg(u){u=String(u||'');return /^(https:\/\/|\/_blob\/|blob:|data:image\/(png|jpe?g|gif|webp);|demo\/[\w-]+\.(jpe?g|png|webp)$)/i.test(u)?u:null;}
function uniqueName(names,base){let n=base,i=2;const set=new Set(names.map(x=>String(x).toLowerCase()));while(set.has(n.toLowerCase()))n=base+' '+(i++);return n;}
const COLORS=['blue','cyan','teal','green','yellow','orange','red','pink','purple','gray'];
const BASE_HEX={blue:'#1d5fd1',cyan:'#0a78a8',teal:'#0b7a75',green:'#1b7a33',yellow:'#9a6800',orange:'#c24914',red:'#c4173e',pink:'#b0177f',purple:'#6333c9',gray:'#4b4f56'};

// ===== Field and view types =====
const FT={
  link:{label:'Link to another record',icon:'square-arrow-up-right',desc:'Link to records in another table.'},
  text:{label:'Single line text',icon:'case-sensitive',desc:'A single line of text.'},
  longText:{label:'Long text',icon:'text',desc:'A long text field that can span several lines.'},
  user:{label:'User',icon:'circle-user',desc:'People this base is shared with.'},
  attachment:{label:'Attachment',icon:'file',desc:'Images, documents or other files.'},
  checkbox:{label:'Checkbox',icon:'square-check',desc:'Check or uncheck to show status.'},
  multipleSelect:{label:'Multiple select',icon:'list-checks',desc:'Pick one or more options from a list.'},
  singleSelect:{label:'Single select',icon:'circle-chevron-down',desc:'Pick one option from a list.'},
  date:{label:'Date',icon:'calendar',desc:'A date, with an optional time.'},
  phone:{label:'Phone number',icon:'phone',desc:'A telephone number.'},
  email:{label:'Email',icon:'mail',desc:'An email address.'},
  url:{label:'URL',icon:'link',desc:'A web address.'},
  number:{label:'Number',icon:'hash',desc:'An integer or decimal number.'},
  currency:{label:'Currency',icon:'dollar-sign',desc:'An amount of money.'},
  percent:{label:'Percent',icon:'percent',desc:'A percentage.'},
  rating:{label:'Rating',icon:'star',desc:'A rating on a scale.'},
  formula:{label:'Formula',icon:'square-function',computed:true,desc:'Compute a value from other fields.'},
  rollup:{label:'Rollup',icon:'shell',computed:true,desc:'Summarize a field across linked records.'},
  count:{label:'Count',icon:'tally-5',computed:true,desc:'Count the linked records.'},
  lookup:{label:'Lookup',icon:'search',computed:true,desc:'Show a field from linked records.'},
  createdTime:{label:'Created time',icon:'clock',computed:true,desc:'When each record was created.'},
  lastModifiedTime:{label:'Last modified time',icon:'history',computed:true,desc:'When each record last changed.'},
  autoNumber:{label:'Autonumber',icon:'list-ordered',computed:true,desc:'A unique number for each record.'},
};
const TYPE_ORDER=Object.keys(FT);
/* ---------- Brand: Mable. Artwork from brand/mable.svg ---------- */
const BRAND='Mable';
// the mark: a rounded tile with two bars cut out, drawn in the text colour (black in light mode, white in dark)
const MARK=()=>`<path fill-rule="evenodd" d="M15.4531 0C17.4119 0 19 1.58811 19 3.54688V15.4531C19 17.4119 17.4119 19 15.4531 19H3.54688C1.58811 19 0 17.4119 0 15.4531V3.54688C0 1.58811 1.58811 0 3.54688 0H15.4531ZM4.93652 8.12695C3.86686 8.12695 3 8.99479 3 10.0645C3.00029 11.1339 3.86704 12.001 4.93652 12.001H9.38867C10.4579 12.0007 11.3249 11.1337 11.3252 10.0645C11.3252 8.99494 10.4581 8.1272 9.38867 8.12695H4.93652ZM4.93652 2.90625C3.86699 2.90625 3.00021 3.77329 3 4.84277C3.00007 5.91238 3.8669 6.78027 4.93652 6.78027H13.4043C14.4739 6.78027 15.3408 5.91238 15.3408 4.84277C15.3406 3.77329 14.4738 2.90625 13.4043 2.90625H4.93652Z" fill="currentColor"/>`;
function logoSVG(cls='tm-logo'){return `<svg class="${cls}" viewBox="0 0 19 19" aria-hidden="true">${MARK()}</svg>`;}
// mark plus the "Mable" wordmark, as drawn in the brand file
function lockupSVG(){return `<svg class="tm-lockup" viewBox="0 0.02 90 20" role="img" aria-label="${BRAND}"><g transform="translate(0 0.5)">${MARK()}</g><path d="M83.9221 17.328C82.6421 17.328 81.5301 17.056 80.5861 16.512C79.6421 15.952 78.9141 15.168 78.4021 14.16C77.8901 13.152 77.6341 11.976 77.6341 10.632C77.6341 9.288 77.8901 8.12 78.4021 7.128C78.9141 6.12 79.6341 5.336 80.5621 4.776C81.5061 4.216 82.6021 3.936 83.8501 3.936C85.0661 3.936 86.1301 4.208 87.0421 4.752C87.9701 5.296 88.6821 6.08 89.1781 7.104C89.6741 8.128 89.9221 9.36 89.9221 10.8V11.496H80.8261C80.8901 12.616 81.1941 13.464 81.7381 14.04C82.2981 14.6 83.0341 14.88 83.9461 14.88C84.6341 14.88 85.2021 14.728 85.6501 14.424C86.1141 14.104 86.4341 13.664 86.6101 13.104L89.7541 13.296C89.4021 14.544 88.7061 15.528 87.6661 16.248C86.6421 16.968 85.3941 17.328 83.9221 17.328ZM80.8261 9.432H86.7541C86.6901 8.392 86.3941 7.624 85.8661 7.128C85.3381 6.616 84.6661 6.36 83.8501 6.36C83.0341 6.36 82.3541 6.624 81.8101 7.152C81.2821 7.68 80.9541 8.44 80.8261 9.432ZM75.2326 17.04C74.3046 17.04 73.5606 16.8 73.0006 16.32C72.4406 15.84 72.1606 15.072 72.1606 14.016V0H75.2326V13.704C75.2326 14.024 75.3126 14.264 75.4726 14.424C75.6486 14.584 75.8886 14.664 76.1926 14.664H77.1286V17.04H75.2326ZM64.9796 17.328C64.0836 17.328 63.2996 17.136 62.6276 16.752C61.9716 16.368 61.4596 15.832 61.0916 15.144L61.0196 17.04H58.0916V0H61.1636V6.048C61.5156 5.456 62.0196 4.96 62.6756 4.56C63.3316 4.144 64.0996 3.936 64.9796 3.936C66.0836 3.936 67.0356 4.216 67.8356 4.776C68.6516 5.32 69.2756 6.096 69.7076 7.104C70.1556 8.096 70.3796 9.272 70.3796 10.632C70.3796 11.992 70.1556 13.176 69.7076 14.184C69.2756 15.176 68.6516 15.952 67.8356 16.512C67.0356 17.056 66.0836 17.328 64.9796 17.328ZM64.2836 14.832C65.1636 14.832 65.8676 14.464 66.3956 13.728C66.9236 12.976 67.1876 11.944 67.1876 10.632C67.1876 9.304 66.9236 8.272 66.3956 7.536C65.8836 6.8 65.1876 6.432 64.3076 6.432C63.6516 6.432 63.0836 6.6 62.6036 6.936C62.1396 7.256 61.7796 7.728 61.5236 8.352C61.2836 8.976 61.1636 9.736 61.1636 10.632C61.1636 11.496 61.2836 12.248 61.5236 12.888C61.7796 13.512 62.1396 13.992 62.6036 14.328C63.0676 14.664 63.6276 14.832 64.2836 14.832ZM48.7972 17.328C47.4532 17.328 46.3732 17.024 45.5572 16.416C44.7412 15.792 44.3332 14.928 44.3332 13.824C44.3332 12.72 44.6772 11.856 45.3652 11.232C46.0532 10.608 47.1012 10.16 48.5092 9.888L52.7572 9.048C52.7572 8.136 52.5492 7.456 52.1332 7.008C51.7172 6.544 51.1012 6.312 50.2852 6.312C49.5492 6.312 48.9652 6.488 48.5332 6.84C48.1172 7.176 47.8292 7.664 47.6692 8.304L44.5492 8.16C44.8052 6.8 45.4292 5.76 46.4212 5.04C47.4132 4.304 48.7012 3.936 50.2852 3.936C52.1092 3.936 53.4852 4.4 54.4132 5.328C55.3572 6.24 55.8292 7.552 55.8292 9.264V13.92C55.8292 14.256 55.8852 14.488 55.9972 14.616C56.1252 14.744 56.3092 14.808 56.5492 14.808H56.9572V17.04C56.8612 17.072 56.7012 17.096 56.4772 17.112C56.2692 17.128 56.0532 17.136 55.8292 17.136C55.3012 17.136 54.8292 17.056 54.4132 16.896C53.9972 16.72 53.6772 16.424 53.4532 16.008C53.2292 15.576 53.1172 14.992 53.1172 14.256L53.3812 14.448C53.2532 15.008 52.9732 15.512 52.5412 15.96C52.1252 16.392 51.5972 16.728 50.9572 16.968C50.3172 17.208 49.5972 17.328 48.7972 17.328ZM49.4212 15.096C50.1092 15.096 50.7012 14.96 51.1972 14.688C51.6932 14.416 52.0772 14.04 52.3492 13.56C52.6212 13.08 52.7572 12.512 52.7572 11.856V11.136L49.4452 11.808C48.7572 11.952 48.2612 12.168 47.9572 12.456C47.6692 12.728 47.5252 13.088 47.5252 13.536C47.5252 14.032 47.6852 14.416 48.0052 14.688C48.3412 14.96 48.8132 15.096 49.4212 15.096ZM24.68 17.04V4.224H27.464L27.56 7.368L27.272 7.224C27.416 6.536 27.664 5.952 28.016 5.472C28.384 4.976 28.824 4.6 29.336 4.344C29.864 4.072 30.44 3.936 31.064 3.936C32.152 3.936 33.032 4.248 33.704 4.872C34.376 5.48 34.8 6.32 34.976 7.392H34.568C34.712 6.64 34.96 6.016 35.312 5.52C35.664 5.008 36.104 4.616 36.632 4.344C37.176 4.072 37.784 3.936 38.456 3.936C39.336 3.936 40.096 4.12801 40.736 4.512C41.376 4.88 41.864 5.424 42.2 6.144C42.552 6.864 42.728 7.752 42.728 8.808V17.04H39.656V9.6C39.656 8.544 39.472 7.752 39.104 7.224C38.752 6.696 38.208 6.432 37.472 6.432C36.976 6.432 36.552 6.56 36.2 6.816C35.848 7.072 35.576 7.448 35.384 7.944C35.208 8.424 35.12 9.00801 35.12 9.696V17.04H32.264V9.696C32.264 8.64001 32.104 7.83201 31.784 7.27201C31.464 6.712 30.912 6.432 30.128 6.432C29.632 6.432 29.208 6.56 28.856 6.816C28.52 7.072 28.248 7.448 28.04 7.944C27.848 8.424 27.752 9.00801 27.752 9.696V17.04H24.68Z" fill="currentColor"/></svg>`;}
const VT={
  grid:{label:'Grid',icon:'sheet'},
  kanban:{label:'Kanban',icon:'square-kanban'},
  calendar:{label:'Calendar',icon:'calendar'},
  timeline:{label:'Timeline',icon:'chart-gantt'},
  gallery:{label:'Gallery',icon:'layout-grid'},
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
    case 'user':return {single:false};
    case 'lookup':return {linkFieldId:null,fieldId:null};
    case 'rollup':return {linkFieldId:null,fieldId:null,fn:'SUM',format:'number',precision:0};
    case 'count':return {linkFieldId:null};
    case 'formula':return {formula:'',format:'auto',precision:null};
    default:return {};
  }
}

// ===== State =====
const S={tables:new Map(),views:new Map(),records:new Map(),comments:new Map(),meta:new Map(),byTable:new Map(),mode:'loading',canWrite:true,loaded:false};
const U={baseId:null,home:false,tableId:null,viewId:null,side:innerWidth>900,search:'',viewQ:'',active:null,sel:new Set(),collapsed:new Set(),pinned:new Set(),undo:[],redo:[],cal:{},tl:{},showHidden:false};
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
// a stored value in the shape its field type expects. Older field types and agents' writes can leave another shape behind,
// and everything that reads values (cells, sorts, filters, formulas) counts on this one
function normVal(v,f){
  if(v==null)return null;
  switch(f.type){
    case 'multipleSelect':case 'user':return Array.isArray(v)?v:v===''?null:[v];
    case 'attachment':{const a=Array.isArray(v)?v:[v];return a.every(x=>x&&typeof x==='object')?a:a.filter(x=>x&&typeof x==='object');}
    case 'singleSelect':return Array.isArray(v)?v[0]??null:v;
    case 'number':case 'currency':case 'percent':case 'rating':{if(typeof v==='number')return v;const n=typeof v==='string'&&v.trim()!==''?+v:NaN;return isNaN(n)?null:n;}
    case 'date':return typeof v==='string'||typeof v==='number'?v:null;
    case 'text':case 'longText':case 'email':case 'url':case 'phone':return typeof v==='object'?(Array.isArray(v)?v.filter(x=>typeof x!=='object').join(', '):''):v;
  }
  return v;
}
function val(rec,f){
  if(!rec||!f)return null;
  const tp=f.type;
  if(!FT[tp]?.computed&&tp!=='link')return normVal(rec.c?.[f.id],f);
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
    case 'currency':return fmtMoney(+v,o.symbol??'$',o.precision??2);
    case 'percent':return fmtNum(+v*100,o.precision??0)+'%';
    case 'rating':return String(v);
    case 'checkbox':return v?'checked':'';
    case 'singleSelect':return choiceOf(f,v)?.name||'';
    case 'multipleSelect':return (Array.isArray(v)?v:[v]).map(id=>choiceOf(f,id)?.name).filter(Boolean).join(', ');
    case 'date':case 'createdTime':case 'lastModifiedTime':return fmtDate(v,o);
    case 'link':return (Array.isArray(v)?v:[v]).map(id=>primaryText(S.records.get(id))).join(', ');
    case 'attachment':return (v||[]).map(a=>a.name||'file').join(', ');
    case 'user':return (Array.isArray(v)?v:[v]).map(personName).join(', ');
    case 'lookup':{const t=terminal(f);return (Array.isArray(v)?v:[v]).map(x=>dispScalar(x,t)).filter(s=>s!=='').join(', ');}
    case 'count':case 'autoNumber':return String(v);
    case 'rollup':case 'formula':return fmtComputed(v,o);
    case 'longText':return isRich(f)?mdPlain(v):String(v);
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
      case 'currency':return fmtMoney(v,o.symbol??'$',o.precision??2);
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
    case 'user':return 'user';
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
function sortLabels(f){const k=kindOf(f);if(k==='date')return ['Old → new','New → old'];if(k==='number')return ['1 → 9','9 → 1'];if(k==='bool')return ['☐ → ☑','☑ → ☐'];if(k==='select'||k==='multi')return ['first → last','last → first'];return ['A → Z','Z → A'];}
function groupKey(rec,f){
  const v=val(rec,f);if(isEmptyV(v)||isErr(v))return '';
  switch(f.type){
    case 'singleSelect':return String(v);
    case 'multipleSelect':case 'link':case 'user':return [].concat(v).join(',');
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
  user:[['hasAnyOf','has any of'],['hasAllOf','has all of'],['hasNoneOf','has none of'],['isEmpty','is empty'],['isNotEmpty','is not empty']],
};
// a People filter value can hold 'me': whoever is looking at the view
const ME_TOKEN='me';
const USER_OPS=new Set(['hasAnyOf','hasAllOf','hasNoneOf']);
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
    case 'user':{
      // filters saved before People had their own conditions compare names as text
      if(!USER_OPS.has(op)){const s=disp(rec,f).toLowerCase(),t=String(q).toLowerCase();switch(op){case 'contains':return s.includes(t);case 'doesNotContain':return !s.includes(t);case 'is':return s===t;case 'isNot':return s!==t;}return null;}
      const have=Array.isArray(v)?v:(v?[v]:[]);const arr=(Array.isArray(q)?q:[q]).map(x=>x===ME_TOKEN?ME:x).filter(Boolean);
      if(!arr.length)return op==='hasNoneOf';
      switch(op){case 'hasAnyOf':return arr.some(x=>have.includes(x));case 'hasAllOf':return arr.every(x=>have.includes(x));case 'hasNoneOf':return !arr.some(x=>have.includes(x));}return null;}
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
// A record just added to a filtered view stays there while what the filter asks for is still blank, so a new row doesn't vanish
// before it's filled in. Once it has matched, or is given a value the filter leaves out, it's filtered like any other.
function inView(r,view){
  if(passFilter(r,view.filters)){if(view.id===U.viewId)U.pinned.delete(r.id);return true;}
  return U.pinned.has(r.id)&&awaitsFilter(r,view.filters);
}
function awaitsFilter(r,flt){
  const blank=it=>{const f=FIELDS.get(it.fieldId);return isComputed(f)||isEmptyV(r.c?.[f.id]);};
  const failed=flt.items.filter(it=>testCond(r,it)===false);
  return flt.conj==='or'?failed.some(blank):failed.every(blank);
}
function viewRecords(view){
  const t=S.tables.get(view.tableId);
  let out=recsOf(view.tableId).filter(r=>inView(r,view));
  const q=U.search.trim().toLowerCase();
  if(q&&t){const fs=visibleFields(view,t);out=out.filter(r=>fs.some(f=>disp(r,f).toLowerCase().includes(q)));}
  const sorts=(view.sorts||[]).filter(s=>FIELDS.get(s.fieldId));
  if(sorts.length)out=out.slice().sort((a,b)=>{for(const s of sorts){const c=cmpRecs(a,b,FIELDS.get(s.fieldId),s.dir);if(c)return c;}return (a.o??0)-(b.o??0);});
  return out;
}
function rowColor(view,rec){const f=FIELDS.get(view.colorField);if(!f||f.type!=='singleSelect')return null;return choiceOf(f,val(rec,f))?.color||null;}
