// ===== Formula engine: tokenizer, parser, evaluator (no eval) =====
class FErr extends Error{}
const ERR=Object.freeze({err:true});
const isErr=v=>!!v&&v.err===true;

function tokenize(src){
  const t=[];let i=0;
  while(i<src.length){
    const c=src[i];
    if(/\s/.test(c)){i++;continue;}
    if(c==='{'){const j=src.indexOf('}',i);if(j<0)throw new FErr('A field name is missing its closing }');t.push({k:'ref',v:src.slice(i+1,j)});i=j+1;continue;}
    if(c==='"'||c==="'"||c==='“'||c==='”'){
      const close=c==='“'?'”':c;let j=i+1,s='';
      while(j<src.length&&src[j]!==close&&!(close==='”'&&src[j]==='"')){if(src[j]==='\\'&&j+1<src.length){j++;const e=src[j];s+=e==='n'?'\n':e==='t'?'\t':e;}else s+=src[j];j++;}
      if(j>=src.length)throw new FErr('A text value is missing its closing quote');
      t.push({k:'str',v:s});i=j+1;continue;
    }
    if(/[0-9.]/.test(c)){const m=/^\d*\.?\d+(?:[eE][+-]?\d+)?/.exec(src.slice(i));if(!m)throw new FErr('Invalid number');t.push({k:'num',v:parseFloat(m[0])});i+=m[0].length;continue;}
    if(/[A-Za-z_]/.test(c)){const m=/^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));t.push({k:'id',v:m[0]});i+=m[0].length;continue;}
    const two=src.slice(i,i+2);
    if(['!=','<>','<=','>=','&&','||'].includes(two)){t.push({k:'op',v:two==='<>'?'!=':two});i+=2;continue;}
    if('+-*/&=<>(),'.includes(c)){t.push({k:'op',v:c});i++;continue;}
    throw new FErr(`Unexpected character "${c}"`);
  }
  return t;
}
function parseFormula(src){
  const toks=tokenize(src);let p=0;
  const peek=()=>toks[p];
  const isOp=v=>toks[p]&&toks[p].k==='op'&&toks[p].v===v;
  const expect=v=>{if(!isOp(v))throw new FErr(`Expected "${v}"`);p++;};
  const or=()=>{let l=and();while(isOp('||')){p++;l={t:'call',name:'OR',args:[l,and()]};}return l;};
  const and=()=>{let l=cmp();while(isOp('&&')){p++;l={t:'call',name:'AND',args:[l,cmp()]};}return l;};
  const cmp=()=>{let l=cat();while(peek()&&peek().k==='op'&&['=','!=','<','>','<=','>='].includes(peek().v)){const op=toks[p++].v;l={t:'bin',op,l,r:cat()};}return l;};
  const cat=()=>{let l=add();while(isOp('&')){p++;l={t:'bin',op:'&',l,r:add()};}return l;};
  const add=()=>{let l=mul();while(isOp('+')||isOp('-')){const op=toks[p++].v;l={t:'bin',op,l,r:mul()};}return l;};
  const mul=()=>{let l=un();while(isOp('*')||isOp('/')){const op=toks[p++].v;l={t:'bin',op,l,r:un()};}return l;};
  const un=()=>{if(isOp('-')){p++;return {t:'neg',e:un()};}if(isOp('+')){p++;return un();}return prim();};
  const prim=()=>{
    const tk=toks[p++];if(!tk)throw new FErr('The formula ends too early');
    if(tk.k==='num'||tk.k==='str')return {t:'lit',v:tk.v};
    if(tk.k==='ref')return {t:'ref',name:tk.v};
    if(tk.k==='id'){
      const name=tk.v.toUpperCase();
      if(isOp('(')){p++;const args=[];if(!isOp(')')){args.push(or());while(isOp(',')){p++;args.push(or());}}expect(')');if(!FN[name])throw new FErr(`Unknown function ${tk.v}()`);return {t:'call',name,args};}
      if(name==='TRUE')return {t:'lit',v:true};if(name==='FALSE')return {t:'lit',v:false};
      throw new FErr(`Unknown name "${tk.v}". Put field names in { }`);
    }
    if(tk.k==='op'&&tk.v==='('){const e=or();expect(')');return e;}
    throw new FErr(`Unexpected "${tk.v}"`);
  };
  if(!toks.length)return {t:'lit',v:null};
  const ast=or();if(p<toks.length)throw new FErr(`Unexpected "${toks[p].v}"`);
  return ast;
}
const FCACHE=new Map();
function compiled(src){if(FCACHE.has(src))return FCACHE.get(src);let r;try{r={ast:parseFormula(src)};}catch(e){r={error:e.message};}if(FCACHE.size>500)FCACHE.clear();FCACHE.set(src,r);return r;}
function formulaRefs(ast,out=new Set()){if(!ast)return out;if(ast.t==='ref')out.add(ast.name);if(ast.l)formulaRefs(ast.l,out);if(ast.r)formulaRefs(ast.r,out);if(ast.e)formulaRefs(ast.e,out);for(const a of ast.args||[])formulaRefs(a,out);return out;}
function validateFormula(src,t,selfId){
  if(!String(src).trim())return 'Enter a formula';
  const c=compiled(src);if(c.error)return c.error;
  for(const n of formulaRefs(c.ast)){const f=findFieldByName(t,n);if(!f)return `Unknown field {${n}}`;if(f.id===selfId)return 'A formula cannot refer to itself';}
  return null;
}
function evalFormula(f,rec){
  const c=compiled(f.options?.formula||'');if(c.error)return ERR;
  const table=S.tables.get(rec.t);
  try{let v=ev(c.ast,{rec,table,self:f});if(Array.isArray(v))v=v.map(toStr).join(', ');if(typeof v==='number'&&!isFinite(v))return ERR;return v;}
  catch(e){return ERR;}
}
function fval(rec,f){
  const v=val(rec,f);
  if(isErr(v))throw new FErr('#ERROR');
  if(v==null)return null;
  switch(f.type){
    case 'singleSelect':return choiceOf(f,v)?.name??null;
    case 'multipleSelect':return (v||[]).map(id=>choiceOf(f,id)?.name).filter(Boolean);
    case 'link':return v.map(id=>primaryText(S.records.get(id)));
    case 'lookup':{const t=terminal(f);return (v||[]).map(x=>isDateType(t)?parseDate(x):(t.type==='singleSelect'||t.type==='multipleSelect'||t.type==='link'||t.type==='attachment')?dispScalar(x,t):x);}
    case 'date':case 'createdTime':case 'lastModifiedTime':return parseDate(v);
    case 'attachment':return (v||[]).map(a=>a.name);
    case 'user':return (v||[]).map(personName);
    case 'checkbox':return !!v;
    default:return v;
  }
}
function ev(n,ctx){
  switch(n.t){
    case 'lit':return n.v;
    case 'ref':{const fld=findFieldByName(ctx.table,n.name);if(!fld)throw new FErr('Unknown field');if(fld.id===ctx.self.id)throw new FErr('Circular');return fval(ctx.rec,fld);}
    case 'neg':return -toNum(ev(n.e,ctx));
    case 'bin':return binop(n.op,ev(n.l,ctx),ev(n.r,ctx));
    case 'call':{const fn=FN[n.name];return fn.lazy?fn(n.args,ctx):fn(n.args.map(a=>ev(a,ctx)),ctx);}
  }
  throw new FErr('Bad formula');
}
const isNumish=x=>x==null||typeof x==='number'||typeof x==='boolean'||x instanceof Date||(typeof x==='string'&&x.trim()!==''&&!isNaN(+x));
function toNum(x){if(x==null||x==='')return 0;if(typeof x==='number')return x;if(typeof x==='boolean')return x?1:0;if(x instanceof Date)return x.getTime();if(Array.isArray(x))return x.reduce((s,y)=>s+toNum(y),0);const n=parseFloat(String(x).replace(/[$,%\s]/g,''));return isNaN(n)?0:n;}
function toStr(x){if(x==null)return '';if(typeof x==='number')return String(+x.toFixed(10));if(typeof x==='boolean')return x?'1':'0';if(x instanceof Date)return hasTime(x)?ymd(x)+' '+fmtTime(x,true):ymd(x);if(Array.isArray(x))return x.map(toStr).join(', ');return String(x);}
function toDate(x){if(x instanceof Date)return x;if(Array.isArray(x))x=x[0];const d=typeof x==='number'?new Date(x):parseLooseDate(x);if(!d)throw new FErr('Not a date');return d;}
const truthy=x=>!(x==null||x===''||x===0||x===false||(Array.isArray(x)&&!x.length)||(typeof x==='number'&&isNaN(x)));
function eq(a,b){if((a==null||a==='')&&(b==null||b===''))return true;if(a instanceof Date||b instanceof Date){try{return toDate(a).getTime()===toDate(b).getTime();}catch{return false;}}if(typeof a==='number'||typeof b==='number'){if(isNumish(a)&&isNumish(b))return toNum(a)===toNum(b);}return toStr(a)===toStr(b);}
function cmpv(a,b){if(isNumish(a)&&isNumish(b))return toNum(a)-toNum(b);return toStr(a).localeCompare(toStr(b));}
function binop(op,a,b){
  switch(op){
    case '+':if(a instanceof Date&&typeof b==='number')return addDays(a,b);if((typeof a==='string'&&!isNumish(a))||(typeof b==='string'&&!isNumish(b)))return toStr(a)+toStr(b);return toNum(a)+toNum(b);
    case '-':if(a instanceof Date&&b instanceof Date)return (a-b)/864e5;if(a instanceof Date)return addDays(a,-toNum(b));return toNum(a)-toNum(b);
    case '*':return toNum(a)*toNum(b);
    case '/':{const d=toNum(b);if(d===0)throw new FErr('#DIV/0');return toNum(a)/d;}
    case '&':return toStr(a)+toStr(b);
    case '=':return eq(a,b);case '!=':return !eq(a,b);
    case '<':return cmpv(a,b)<0;case '>':return cmpv(a,b)>0;case '<=':return cmpv(a,b)<=0;case '>=':return cmpv(a,b)>=0;
  }
  throw new FErr('Bad operator');
}
const flat=a=>a.flat(Infinity);
const nums=a=>flat(a).filter(x=>x!=null&&x!=='').map(toNum);
// the dates in a list that holds nothing else, else null
const allDates=a=>{const l=flat(a).filter(x=>x!=null&&x!=='');return l.length&&l.every(x=>x instanceof Date)?l:null;};
const lazy=fn=>(fn.lazy=true,fn);
function round(x,p){const m=10**p;return Math.round((x+Number.EPSILON*Math.sign(x))*m)/m;}
const UNIT={ms:'ms',millisecond:'ms',milliseconds:'ms',s:'s',second:'s',seconds:'s',m:'m',minute:'m',minutes:'m',h:'h',hour:'h',hours:'h',d:'d',day:'d',days:'d',w:'w',week:'w',weeks:'w',M:'M',month:'M',months:'M',Q:'Q',quarter:'Q',quarters:'Q',y:'y',year:'y',years:'y'};
const unitOf=u=>UNIT[u]||UNIT[String(u).toLowerCase()]||'d';
function dateAdd(d,n,u){const r=new Date(d);switch(unitOf(u)){case 'ms':r.setTime(r.getTime()+n);break;case 's':r.setTime(r.getTime()+n*1e3);break;case 'm':r.setTime(r.getTime()+n*6e4);break;case 'h':r.setTime(r.getTime()+n*36e5);break;case 'd':return addDays(r,n);case 'w':return addDays(r,n*7);case 'M':return addMonths(r,n);case 'Q':return addMonths(r,n*3);case 'y':return addMonths(r,n*12);}return r;}
function dateDiff(a,b,u){const ms=a-b;switch(unitOf(u)){case 'ms':return ms;case 's':return Math.trunc(ms/1e3);case 'm':return Math.trunc(ms/6e4);case 'h':return Math.trunc(ms/36e5);case 'd':return hasTime(a)||hasTime(b)?Math.trunc(ms/864e5):dayDiff(b,a);case 'w':return Math.trunc(dayDiff(b,a)/7);case 'M':{let m=(a.getFullYear()-b.getFullYear())*12+a.getMonth()-b.getMonth();if(m>0&&a.getDate()<b.getDate())m--;else if(m<0&&a.getDate()>b.getDate())m++;return m;}case 'Q':return Math.trunc(dateDiff(a,b,'M')/3);case 'y':return Math.trunc(dateDiff(a,b,'M')/12);}return ms;}
function fmtTok(d,f){
  return String(f).replace(/\[([^\]]*)\]|YYYY|YY|MMMM|MMM|MM|M|Do|DD|D|dddd|ddd|HH|H|hh|h|mm|ss|A|a|LL|L/g,(m,lit)=>{
    if(lit!=null)return lit;const h=d.getHours();
    switch(m){case 'YYYY':return d.getFullYear();case 'YY':return String(d.getFullYear()).slice(2);case 'MMMM':return MONTHS[d.getMonth()];case 'MMM':return MON[d.getMonth()];case 'MM':return pad(d.getMonth()+1);case 'M':return d.getMonth()+1;
      case 'Do':{const n=d.getDate(),s=['th','st','nd','rd'],v=n%100;return n+(s[(v-20)%10]||s[v]||s[0]);}case 'DD':return pad(d.getDate());case 'D':return d.getDate();case 'dddd':return DOW[d.getDay()];case 'ddd':return DOW3[d.getDay()];
      case 'HH':return pad(h);case 'H':return h;case 'hh':return pad((h%12)||12);case 'h':return (h%12)||12;case 'mm':return pad(d.getMinutes());case 'ss':return pad(d.getSeconds());case 'A':return h<12?'AM':'PM';case 'a':return h<12?'am':'pm';
      case 'LL':return MONTHS[d.getMonth()]+' '+d.getDate()+', '+d.getFullYear();case 'L':return pad(d.getMonth()+1)+'/'+pad(d.getDate())+'/'+d.getFullYear();}
    return m;});
}
function safeRe(p,flags=''){const s=toStr(p);if(s.length>200)throw new FErr('Pattern too long');try{return new RegExp(s,flags);}catch{throw new FErr('Invalid pattern');}}
function weekNum(d){const j=new Date(d.getFullYear(),0,1);return Math.ceil(((sod(d)-j)/864e5+j.getDay()+1)/7);}
function workdayDiff(a,b){let s=sod(a),e=sod(b),sign=1;if(e<s){[s,e]=[e,s];sign=-1;}let n=0;for(let d=s;d<=e;d=addDays(d,1)){const w=d.getDay();if(w&&w!==6)n++;}return n*sign;}
const FN={
  IF:lazy((a,c)=>truthy(ev(a[0],c))?(a[1]?ev(a[1],c):null):(a[2]?ev(a[2],c):null)),
  SWITCH:lazy((a,c)=>{const x=ev(a[0],c);let i=1;for(;i+1<a.length;i+=2)if(eq(x,ev(a[i],c)))return ev(a[i+1],c);return i<a.length?ev(a[i],c):null;}),
  AND:a=>flat(a).every(truthy),OR:a=>flat(a).some(truthy),XOR:a=>flat(a).filter(truthy).length%2===1,NOT:a=>!truthy(a[0]),
  BLANK:()=>null,TRUE:()=>true,FALSE:()=>false,ERROR:()=>{throw new FErr('#ERROR');},
  ISERROR:lazy((a,c)=>{try{ev(a[0],c);return false;}catch{return true;}}),
  SUM:a=>nums(a).reduce((s,x)=>s+x,0),
  AVERAGE:a=>{const n=nums(a);return n.length?n.reduce((s,x)=>s+x,0)/n.length:0;},
  MIN:a=>{const d=allDates(a);if(d)return new Date(Math.min(...d));const n=nums(a);return n.length?Math.min(...n):0;},MAX:a=>{const d=allDates(a);if(d)return new Date(Math.max(...d));const n=nums(a);return n.length?Math.max(...n):0;},
  COUNT:a=>flat(a).filter(x=>typeof x==='number').length,COUNTA:a=>flat(a).filter(x=>x!=null&&x!=='').length,COUNTALL:a=>flat(a).length,
  ROUND:a=>round(toNum(a[0]),toNum(a[1])),
  ROUNDUP:a=>{const p=10**toNum(a[1]),x=toNum(a[0]);return Math.sign(x)*Math.ceil(Math.abs(x)*p)/p;},
  ROUNDDOWN:a=>{const p=10**toNum(a[1]),x=toNum(a[0]);return Math.sign(x)*Math.floor(Math.abs(x)*p)/p;},
  CEILING:a=>{const s=toNum(a[1]??1)||1;return Math.ceil(toNum(a[0])/s)*s;},FLOOR:a=>{const s=toNum(a[1]??1)||1;return Math.floor(toNum(a[0])/s)*s;},
  INT:a=>Math.floor(toNum(a[0])),ABS:a=>Math.abs(toNum(a[0])),MOD:a=>{const d=toNum(a[1]);if(!d)throw new FErr('#DIV/0');return toNum(a[0])%d;},
  POWER:a=>toNum(a[0])**toNum(a[1]),SQRT:a=>Math.sqrt(toNum(a[0])),EXP:a=>Math.exp(toNum(a[0])),
  LOG:a=>a.length>1?Math.log(toNum(a[0]))/Math.log(toNum(a[1])):Math.log10(toNum(a[0])),
  EVEN:a=>{const x=toNum(a[0]);const r=Math.ceil(Math.abs(x)/2)*2;return x<0?-r:r;},ODD:a=>{const x=toNum(a[0]);let r=Math.ceil(Math.abs(x));if(r%2===0)r++;return x<0?-r:r;},
  VALUE:a=>toNum(String(a[0]??'').replace(/[^0-9.\-eE]/g,'')),
  CONCATENATE:a=>a.map(toStr).join(''),LEN:a=>toStr(a[0]).length,UPPER:a=>toStr(a[0]).toUpperCase(),LOWER:a=>toStr(a[0]).toLowerCase(),
  TRIM:a=>toStr(a[0]).trim().replace(/\s+/g,' '),
  LEFT:a=>toStr(a[0]).slice(0,toNum(a[1]??1)),RIGHT:a=>{const s=toStr(a[0]),n=toNum(a[1]??1);return n>0?s.slice(-n):'';},
  MID:a=>toStr(a[0]).substr(Math.max(0,toNum(a[1])-1),toNum(a[2])),
  SUBSTITUTE:a=>toStr(a[0]).split(toStr(a[1])).join(toStr(a[2])),
  REPLACE:a=>{const s=toStr(a[0]),st=toNum(a[1])-1;return s.slice(0,st)+toStr(a[3])+s.slice(st+toNum(a[2]));},
  FIND:a=>toStr(a[1]).indexOf(toStr(a[0]),Math.max(0,toNum(a[2]??1)-1))+1,
  SEARCH:a=>{const i=toStr(a[1]).toLowerCase().indexOf(toStr(a[0]).toLowerCase(),Math.max(0,toNum(a[2]??1)-1));return i<0?null:i+1;},
  REPT:a=>toStr(a[0]).repeat(clamp(toNum(a[1]),0,1000)),T:a=>typeof a[0]==='string'?a[0]:'',
  ENCODE_URL_COMPONENT:a=>encodeURIComponent(toStr(a[0])),
  REGEX_MATCH:a=>safeRe(a[1]).test(toStr(a[0])),
  REGEX_EXTRACT:a=>{const m=safeRe(a[1]).exec(toStr(a[0]));return m?m[0]:null;},
  REGEX_REPLACE:a=>toStr(a[0]).replace(safeRe(a[1],'g'),toStr(a[2])),
  TODAY:()=>today(),NOW:()=>new Date(),
  DATEADD:a=>dateAdd(toDate(a[0]),toNum(a[1]),toStr(a[2]||'days')),
  DATETIME_DIFF:a=>dateDiff(toDate(a[0]),toDate(a[1]),toStr(a[2]||'seconds')),
  DATETIME_FORMAT:a=>fmtTok(toDate(a[0]),a[1]==null?'YYYY-MM-DD':toStr(a[1])),
  DATESTR:a=>ymd(toDate(a[0])),DATETIME_PARSE:a=>{if(a[0]==null||typeof a[0]!=='string')return toDate(a[0]);const d=parseLooseDate(a[0],/^\W*D/i.test(toStr(a[1])));if(!d)throw new FErr('Not a date');return d;},
  YEAR:a=>toDate(a[0]).getFullYear(),MONTH:a=>toDate(a[0]).getMonth()+1,DAY:a=>toDate(a[0]).getDate(),
  WEEKDAY:a=>toDate(a[0]).getDay(),WEEKNUM:a=>weekNum(toDate(a[0])),HOUR:a=>toDate(a[0]).getHours(),MINUTE:a=>toDate(a[0]).getMinutes(),SECOND:a=>toDate(a[0]).getSeconds(),
  IS_BEFORE:a=>toDate(a[0])<toDate(a[1]),IS_AFTER:a=>toDate(a[0])>toDate(a[1]),
  IS_SAME:a=>{const x=toDate(a[0]),y=toDate(a[1]);switch(unitOf(a[2]||'ms')){case 'y':return x.getFullYear()===y.getFullYear();case 'M':return x.getFullYear()===y.getFullYear()&&x.getMonth()===y.getMonth();case 'd':return ymd(x)===ymd(y);
    case 'Q':return x.getFullYear()===y.getFullYear()&&Math.floor(x.getMonth()/3)===Math.floor(y.getMonth()/3);
    case 'w':return ymd(addDays(x,-x.getDay()))===ymd(addDays(y,-y.getDay()));
    case 'h':return Math.floor(x/36e5)===Math.floor(y/36e5);case 'm':return Math.floor(x/6e4)===Math.floor(y/6e4);case 's':return Math.floor(x/1e3)===Math.floor(y/1e3);
    default:return x.getTime()===y.getTime();}},
  WORKDAY:a=>{let d=sod(toDate(a[0]));let n=Math.trunc(toNum(a[1]));const s=Math.sign(n);while(n){d=addDays(d,s);const w=d.getDay();if(w&&w!==6)n-=s;}return d;},
  WORKDAY_DIFF:a=>workdayDiff(toDate(a[0]),toDate(a[1])),
  CREATED_TIME:(a,c)=>parseDate(c.rec.ct),LAST_MODIFIED_TIME:(a,c)=>parseDate(c.rec.mt||c.rec.ct),RECORD_ID:(a,c)=>c.rec.id,
  ARRAYJOIN:a=>flat([a[0]]).filter(x=>x!=null&&x!=='').map(toStr).join(a[1]!=null?toStr(a[1]):', '),
  ARRAYUNIQUE:a=>[...new Set(flat([a[0]]).map(toStr))],ARRAYCOMPACT:a=>flat([a[0]]).filter(x=>x!=null&&x!==''),ARRAYFLATTEN:a=>flat([a[0]]),
};
