// ===== Inbox: what other people did on the records you follow =====
// You follow a record when you made it, are in one of its User fields, commented on it or were @mentioned in it,
// or when you pressed Follow; Unfollow overrides all of those. A mention reaches you even on a record you don't follow.
// One list: Clear takes a record out until there's new activity on it (with Undo), Snooze hides it until a time
// or until new activity, whichever comes first, and "Unread" narrows the list to what you haven't opened.
// Each person's inbox state is private to them, in data/users/<id>/inbox:
//   {follow:{rid:1}, unfollow:{rid:1}, read:{rid:iso}, cleared:{rid:iso}, snooze:{rid:{until:iso, at:iso}}}
// Activity comes from comments (already loaded) and from record history (one live query for the last IB_DAYS days).
// Opened in the main panel like My tasks (U.mw==='inbox'). On wide screens the selected record reads like a message
// thread beside the list: its activity, a few fields, and a reply box; Enter (or Open record) opens the whole record.
const IB_DAYS=30;
const IB={keep:new Set(),sel:null,selRead:'',cm:{},st:null,hist:new Map(),started:false,dirty:false,timer:0,wake:0,list:[],showSnoozed:false,
  unreadOnly:(()=>{try{return localStorage.getItem('tc-inbox-unread')==='1';}catch{return false;}})()};
const ibBlank=()=>({follow:{},unfollow:{},read:{},cleared:{},snooze:{},notes:{}});
function ibState(){return IB.st||(IB.st=ibBlank());}
function ibLoad(d){const st={...ibBlank(),...(d?clone(d):{})};delete st.later;return st;}
function ibStart(){
  if(IB.started||!S.loaded||!ME)return;IB.started=true;
  if(!DB){try{IB.st=ibLoad(JSON.parse(localStorage.getItem('tc-inbox')||'null'));}catch{}return;}
  const cutoff=new Date(Date.now()-IB_DAYS*864e5).toISOString();
  try{
    DB.collection('data/users/'+ME).doc('inbox').onSnapshot(s=>{
      if(IB.dirty)return;// our own unsaved changes are newer
      IB.st=ibLoad(s.exists?s.data():null);scheduleRender();
    },e=>console.warn('inbox',e));
    DB.collection('history').where('at','>',cutoff).onSnapshot(snap=>{
      IB.hist=new Map(snap.docs.map(d=>[d.id,d.data()]));scheduleRender();
    },e=>console.warn('inbox history',e));
  }catch(e){console.warn(e);}
}
// one write per pause, dropping marks old enough not to matter
function ibSave(){
  IB.dirty=true;scheduleRender();clearTimeout(IB.timer);
  IB.timer=setTimeout(()=>{
    const st=ibState(),old=new Date(Date.now()-(IB_DAYS+15)*864e5).toISOString();
    for(const k of ['read','cleared'])for(const [rid,at] of Object.entries(st[k]))if(at<old||!S.records.has(rid))delete st[k][rid];
    for(const [rid,z] of Object.entries(st.snooze))if(!S.records.has(rid)||(z?.until||'')<old)delete st.snooze[rid];
    const body=clone(st);
    if(!DB){try{localStorage.setItem('tc-inbox',JSON.stringify(body));}catch{}IB.dirty=false;return;}
    enqueue('data/users/'+ME+'/inbox',async()=>{try{await DB.collection('data/users/'+ME).doc('inbox').set(body);}finally{IB.dirty=false;}},'inbox');
  },500);
}
// ----- following -----
const ibMentions=c=>!!ME&&(c.mentions?.includes(ME)||String(c.text||'').includes(`<@${ME}>`));
function ibAuto(r){
  if(!ME||!r)return false;if(r.cb===ME)return true;
  for(const f of fieldsOf(S.tables.get(r.t)))if(f.type==='user'){const v=val(r,f);if(Array.isArray(v)?v.includes(ME):v===ME)return true;}
  return commentsOf(r.id).some(c=>c.by===ME||ibMentions(c));
}
function ibFollows(rid){const st=ibState();if(st.unfollow[rid])return false;if(st.follow[rid])return true;return ibAuto(S.records.get(rid));}
function ibToggleFollow(rid){
  if(!ME)return;const st=ibState(),on=ibFollows(rid);
  delete st.follow[rid];delete st.unfollow[rid];
  if(on){if(ibAuto(S.records.get(rid)))st.unfollow[rid]=1;}else if(!ibAuto(S.records.get(rid)))st.follow[rid]=1;
  ibSave();toast(on?'Unfollowed: you won’t get updates on this record':'Following: updates on this record go to your Inbox');
}
// ----- activity -----
function ibHistOf(rid){const d=DB?IB.hist.get(rid):HIST.local.get(rid);return Array.isArray(d?.ev)?d.ev:[];}
// other people's comments and changes on a record, newest first
function ibEvents(rid,since){
  const cut=new Date(Date.now()-IB_DAYS*864e5).toISOString(),from=since&&since>cut?since:cut,out=[];
  for(const c of commentsOf(rid))if(c.by!==ME&&(c.ct||'')>from)out.push({k:'c',at:c.ct,by:c.by,c,men:ibMentions(c)});
  for(const e of ibHistOf(rid))if(e.f&&e.by!==ME&&(e.at||'')>from)out.push({k:'h',at:e.at,by:e.by,e});
  return out.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
}
function ibItems(){
  const out={list:[],snoozed:[]};if(!ME)return out;
  const st=ibState(),now=nowIso(),rids=new Set();
  for(const c of S.comments.values())rids.add(c.rid);
  for(const rid of (DB?IB.hist.keys():HIST.local.keys()))rids.add(rid);
  let next=null;
  for(const rid of rids){
    const r=S.records.get(rid);if(!r||!S.tables.has(r.t)||!S.meta.has(baseOf(S.tables.get(r.t))))continue;
    const all=ibEvents(rid);if(!all.length)continue;
    if(!all.some(x=>x.men)&&!ibFollows(rid))continue;
    const ev=st.cleared[rid]?all.filter(x=>x.at>st.cleared[rid]):all;if(!ev.length)continue;
    const z=st.snooze[rid],read=st.read[rid]||'';
    // a snooze ends at its time, or sooner when someone does something after it was set
    const woke=z&&(z.until<=now||ev[0].at>z.at);
    const it={rid,r,ev,at:ev[0].at,men:ev.some(x=>x.men),z:z&&!woke?z:null,
      unread:ev[0].at>read||(!!z&&woke&&z.until<=now&&z.until>read)};
    if(z&&woke&&z.until<=now&&z.until>it.at)it.at=z.until;// a snoozed record comes back at the top
    if(it.z){out.snoozed.push(it);if(!next||z.until<next)next=z.until;}else out.list.push(it);
  }
  out.list.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  out.snoozed.sort((a,b)=>String(a.z.until).localeCompare(String(b.z.until)));
  // redraw when the next snooze ends
  clearTimeout(IB.wake);if(next){const ms=Date.parse(next)-Date.now();if(ms<864e5)IB.wake=setTimeout(scheduleRender,Math.max(1000,ms+500));}
  return out;
}
function ibUnread(){return ME&&S.loaded?ibItems().list.filter(i=>i.unread).length+ibNotes().filter(i=>i.unread).length:0;}
// opening a record reads its updates
function ibOpened(rid){
  if(isNote(rid)){const n=noteOf(rid);if(n&&ME&&!ibNoteState(n.id).read)ibNoteSet(n.id,{read:nowIso()});return;}
  if(!ME||!IB.st)return;const ev=ibEvents(rid);if(!ev.length)return;
  const z=IB.st.snooze[rid],at=[ev[0].at,z&&z.until<=nowIso()?z.until:''].sort().pop();
  if(at>(IB.st.read[rid]||'')){IB.st.read[rid]=at;ibSave();}
}
// ----- messages from Mable -----
// built-in messages at the top of everyone's Inbox (not records); each person reads and clears them like any update,
// kept in their inbox state as notes:{id:{read, cleared}}
const IB_NOTES=[{id:'claude-setup',at:'2026-12-21T00:00:00.000Z',title:'Work with Claude',line:'Hand Claude tasks here, and it does them from the Claude app'}];
const isNote=rid=>String(rid||'').startsWith('note:');
const noteOf=rid=>IB_NOTES.find(n=>'note:'+n.id===rid)||null;
function ibNoteState(id){const st=ibState();st.notes=st.notes||{};return st.notes[id]||{};}
function ibNoteSet(id,v){const st=ibState();st.notes=st.notes||{};const nv={...st.notes[id],...v};for(const k in nv)if(nv[k]==null)delete nv[k];st.notes[id]=nv;ibSave();}
function ibNotes(){return ME?IB_NOTES.filter(n=>!ibNoteState(n.id).cleared).map(n=>({rid:'note:'+n.id,n,at:n.at,unread:!ibNoteState(n.id).read,note:true})):[];}
// this copy's own link for the prompts, from agents/home (written when the copy is set up), else the page that holds it
function ibLink(){
  if(IB.url===undefined){IB.url=null;
    try{DB?.doc('agents/home').get().then(s=>{const u=s.exists?s.data()?.url:null;if(/^https:\/\/claude\.ai\//.test(u||'')){IB.url=u;scheduleRender();}},()=>{});}catch{}}
  if(IB.url)return IB.url;
  const ref=document.referrer||'';return /^https:\/\/claude\.ai\/.*artifact/.test(ref)?ref.split('#')[0]:null;
}
function ibPrompts(){
  const at=ibLink(),base=at?`my Mable base at ${at}`:'my Mable base (the artifact named "Mable")';
  return {
    ask:`Open ${base}. Read agents/guide in its database and follow it, then do the tasks assigned to Claude.`,
    auto:`Set up a scheduled task that runs every hour. Each run: open ${base}, read agents/guide in its database and follow it to do the tasks assigned to Claude. If there's nothing to do, stop and reply "Nothing to do."`,
  };
}
function noteRow(it){
  const sel=ibWide()&&IB.sel===it.rid;
  return `<div class="ib-row ib-note${it.unread?' unread':''}${sel?' ib-on':''}" data-r="${esc(it.rid)}" role="button" tabindex="0">
<span class="ib-dot"></span><span class="ib-av"><span class="ib-mable">${logoSVG('ib-mable-ic')}</span></span>
<div class="ib-b"><div class="ib-h"><span class="ib-name">${esc(it.n.title)}</span><span class="ib-time">Mable</span></div>
<div class="ib-l">${esc(it.n.line)}</div></div>
<span class="ib-acts"><button class="ibtn" data-iact="clear" aria-label="Clear  E" data-tip="Clear  E">${ic('check')}</button></span></div>`;
}
function noteHTML(n){
  const p=ibPrompts();
  const code=(k,t)=>`<div class="ibn-code"><pre>${esc(t)}</pre><button class="btn" data-iact="copy" data-k="${k}">${ic('copy')}<span>Copy</span></button></div>`;
  return `<div class="ibn"><div class="ibc-top"><span class="mt-where">From Mable</span><span class="mt-sp"></span><button class="ibtn" data-iact="clear" aria-label="Clear" data-tip="Clear  E">${ic('check')}</button></div>
<div class="ibn-in"><div class="ibn-hero">${avatar(CLAUDE_ID,44)}<h2>${esc(n.title)}</h2><p>Claude is a member of every base. Hand it tasks here, and it does them from the Claude app.</p></div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">1</span><b>Hand Claude a task</b></div><p>Assign Claude, or @mention Claude in a comment. The record shows it’s for Claude.</p></div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">2</span><b>Ask Claude to do them</b></div><p>Paste this into a chat in the Claude app:</p>${code('ask',p.ask)}</div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">3</span><b>Or have Claude check in on its own</b><span class="ibn-opt">Optional</span></div><p>Paste this into the Claude app to set up a scheduled task. Change “every hour” to suit you.</p>${code('auto',p.auto)}</div>
</div></div>`;
}
function ibCopy(btn,text){
  const done=()=>toast('Copied');
  const fallback=()=>{const pre=btn.parentNode.querySelector('pre');const r=document.createRange();r.selectNodeContents(pre);const s=getSelection();s.removeAllRanges();s.addRange(r);toast(`Selected: press ${MOD}C to copy`);};
  try{navigator.clipboard.writeText(text).then(done,fallback);}catch{fallback();}
}
// ----- actions -----
function ibSnapshot(rids){const st=ibState();return rids.map(rid=>({rid,read:st.read[rid],cleared:st.cleared[rid],snooze:st.snooze[rid]}));}
function ibRestore(snap){const st=ibState();for(const x of snap)for(const k of ['read','cleared','snooze']){if(x[k]===undefined)delete st[k][x.rid];else st[k][x.rid]=x[k];}ibSave();}
function ibClear(rids){
  const ns=rids.filter(isNote).map(noteOf).filter(Boolean);rids=rids.filter(r=>!isNote(r));
  if(ns.length){const was=ns.map(n=>[n.id,{...ibNoteState(n.id)}]);for(const n of ns)ibNoteSet(n.id,{read:nowIso(),cleared:nowIso()});
    if(!rids.length){toast('Cleared',{action:'Undo',fn:()=>{const st=ibState();for(const [id,v] of was)st.notes[id]=v;ibSave();}});return;}}
  if(!rids.length)return;const st=ibState(),now=nowIso(),snap=ibSnapshot(rids);
  for(const rid of rids){st.cleared[rid]=now;st.read[rid]=now;delete st.snooze[rid];}
  ibSave();toast(rids.length>1?`Cleared ${rids.length} updates`:'Cleared',{action:'Undo',fn:()=>ibRestore(snap)});
}
function ibSnoozeTimes(){
  const n=new Date(),at=(d,h)=>{const x=new Date(d);x.setHours(h,0,0,0);return x;};
  const later=new Date(n.getTime()+3*36e5);later.setMinutes(0,0,0);
  const tom=at(addDays(n,1),9);
  // next Monday, or the one after when tomorrow is already Monday
  let mon=at(addDays(n,((8-n.getDay())%7)||7),9);if(+mon===+tom)mon=addDays(mon,7);
  const fmt=d=>{const days=Math.round((sod(d)-sod(n))/864e5);return d.toLocaleString('en-US',{...(days===0?{}:{weekday:'short'}),...(days>6?{month:'short',day:'numeric'}:{}),hour:'numeric',minute:d.getMinutes()?'2-digit':undefined});};
  return [['Later today',later,later.getDate()===n.getDate()],['Tomorrow',tom,true],['Next week',mon,true]].filter(x=>x[2]).map(([l,d])=>({label:l,d,hint:fmt(d)}));
}
function ibSnooze(rid,d){
  const st=ibState(),snap=ibSnapshot([rid]),now=nowIso();
  st.snooze[rid]={until:d.toISOString(),at:now};st.read[rid]=now;ibSave();
  toast('Snoozed until '+ibUntil(st.snooze[rid].until),{action:'Undo',fn:()=>ibRestore(snap)});
}
function ibUntil(iso){const d=parseDate(iso);if(!d)return '';const t=sod(new Date());const day=sod(d);
  const time=d.toLocaleTimeString('en-US',{hour:'numeric',minute:d.getMinutes()?'2-digit':undefined});
  return (+day===+t?'today':+day===+addDays(t,1)?'tomorrow':d.toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'}))+' at '+time;}
// the update the keys act on: the selected one, else the focused row
function ibCurrent(){
  const h=hoverRow();if(h?.matches('.ib-row')&&IB.list.includes(h.dataset.r))return h.dataset.r;
  if(ibWide()&&IB.sel&&IB.list.includes(IB.sel))return IB.sel;
  const f=document.activeElement?.closest?.('.ib-row');return f?.dataset.r||null;
}
// clear (or snooze) one update and move on to the next, like finishing an email
function ibDone(rid,until){
  if(until&&isNote(rid))return;// a message from Mable can be cleared, not snoozed
  const L=IB.list,i=L.indexOf(rid),next=L[i+1]||L[i-1]||null,wasOpen=IB.sel===rid;
  if(until)ibSnooze(rid,until);else ibClear([rid]);
  if(wasOpen)IB.sel=null;
  if(next&&next!==rid){if(wasOpen)ibSelect(next);else setTimeout(()=>$(`.ib-row[data-r="${CSS.escape(next)}"]`)?.focus(),60);}
}
function ibMarkRead(rids){
  if(!rids.length)return;const st=ibState(),now=nowIso(),snap=ibSnapshot(rids);
  for(const rid of rids)st.read[rid]=now;
  ibSave();toast(rids.length>1?`Marked ${rids.length} updates as read`:'Marked as read',{action:'Undo',fn:()=>ibRestore(snap)});
}
// u: read becomes unread (putting it down, since a shown update counts as read) and unread becomes read
function ibToggleRead(rid){
  if(isNote(rid)){const n=noteOf(rid);if(!n)return;const r=!!ibNoteState(n.id).read;ibNoteSet(n.id,{read:r?null:nowIso()});if(r&&IB.sel===rid)IB.sel=null;toast(r?'Marked as unread':'Marked as read');return;}
  const it=ibItems().list.find(i=>i.rid===rid);if(!it)return;
  if(it.unread){ibMarkRead([rid]);return;}
  const st=ibState(),snap=ibSnapshot([rid]);delete st.read[rid];
  if(IB.sel===rid)IB.sel=null;
  ibSave();toast('Marked as unread',{action:'Undo',fn:()=>ibRestore(snap)});
}
// what the list shows right now
function ibShown(){const all=ibItems().list;return IB.unreadOnly?all.filter(i=>i.unread||IB.keep.has(i.rid)):all;}
// ----- drawing -----
// each row says, from your side, the one update that matters most: a mention, then being assigned, then a comment,
// then a status change, then anything else; newest first within each
const ibArr=v=>Array.isArray(v)?v:v==null?[]:[v];
function ibKind(x){
  if(x.k==='c')return x.men?'men':'cmt';
  const f=FIELDS.get(x.e.f);if(!f)return 'edit';
  if(f.type==='user'){const a=ibArr(x.e.from),b=ibArr(x.e.to);if(b.includes(ME)&&!a.includes(ME))return 'asg';if(a.includes(ME)&&!b.includes(ME))return 'unasg';}
  if(f.type==='singleSelect'&&/status|stage/i.test(f.name))return 'st';
  return 'edit';
}
const IB_RANK={men:0,asg:1,cmt:2,unasg:3,st:4,edit:5};
function ibPick(it){
  const read=ibState().read[it.rid]||'',fresh=it.ev.filter(x=>x.at>read),pool=fresh.length?fresh:it.ev;
  let best=null,bk=9;for(const x of pool){const k=IB_RANK[ibKind(x)];if(k<bk){best=x;bk=k;}}// pool is newest first
  return best;
}
const ibQuote=c=>{const t=String(c.text||'').replace(MENTION_RE,(m,id)=>'@'+personName(id)).replace(/\s+/g,' ').trim();return `<span class="ib-q">${esc(t.length>160?t.slice(0,160)+'…':t)}</span>`;};
function ibSay(x){
  const who=`<b>${esc(x.by?personName(x.by):'Someone')}</b>`,k=ibKind(x);
  if(k==='men'||k==='cmt')return `${who}: ${ibQuote(x.c)}`;
  const f=FIELDS.get(x.e.f);if(!f)return `${who} made a change`;
  const assignee=/assign|owner/i.test(f.name);
  if(k==='asg')return assignee?`${who} assigned you`:`${who} added you to ${esc(f.name)}`;
  if(k==='unasg')return assignee?`${who} unassigned you`:`${who} removed you from ${esc(f.name)}`;
  return histLine(x.e)||`${who} made a change`;
}
function ibRow(it){
  if(it.note)return noteRow(it);
  const x=ibPick(it),sel=ibWide()&&IB.sel===it.rid;
  const acts=it.z?[['unsnooze','bell-ring','Unsnooze  H'],['clear','check','Clear  E']]:[['snooze','clock','Snooze  H'],['clear','check','Clear  E']];
  return `<div class="ib-row${it.unread&&!it.z?' unread':''}${it.z?' snoozed':''}${sel?' ib-on':''}" data-r="${esc(it.rid)}" role="button" tabindex="0">
<span class="ib-dot"></span><span class="ib-av">${x.by?avatar(x.by,30):'<span class="uav cm-anon" style="width:30px;height:30px"></span>'}</span>
<div class="ib-b"><div class="ib-h"><span class="ib-name">${esc(primaryText(it.r))}</span><span class="ib-time" title="${esc(parseDate(x.at)?.toLocaleString()||'')}">${it.z?`${ic('clock')} ${esc(ibUntil(it.z.until))}`:esc(ibAgo(it.at))}</span></div>
<div class="ib-l">${ibSay(x)}</div></div>
<span class="ib-acts">${acts.map(([a,i,l])=>`<button class="ibtn" data-iact="${a}" aria-label="${l}" data-tip="${l}">${ic(i)}</button>`).join('')}</span></div>`;
}
// short times: "now", "14m", "3h", "2d", then a date
function ibAgo(iso){const d=parseDate(iso);if(!d)return '';const m=Math.round((Date.now()-d)/6e4);
  return m<1?'now':m<60?m+'m':m<1440?Math.round(m/60)+'h':m<10080?Math.round(m/1440)+'d':d.toLocaleDateString('en-US',{month:'short',day:'numeric'});}
// ----- the conversation beside the list -----
const ibWide=()=>innerWidth>900;
// show an update's thread on the right (wide screens), reading it; on narrow screens open the record itself
function ibSelect(rid){
  if(!rid)return;if(!ibWide()){ibOpenFull(rid);return;}
  if(IB.sel!==rid){IB.sel=rid;IB.selRead=ibState().read[rid]||'';IB.cm._new=true;}
  if(IB.unreadOnly)IB.keep.add(rid);
  ibOpened(rid);scheduleRender();
  requestAnimationFrame(()=>$(`.ib-row[data-r="${CSS.escape(rid)}"]`)?.scrollIntoView({block:'nearest'}));
}
function ibOpenFull(rid){if(rid&&!isNote(rid)&&S.records.has(rid)){if(IB.unreadOnly)IB.keep.add(rid);openRecord(rid,{list:IB.list});}}
function ibStep(d){
  const L=IB.list;if(!L.length)return;const cur=ibCurrent(),i=cur?L.indexOf(cur):-1;
  const n=L[i<0?(d>0?0:L.length-1):Math.min(L.length-1,Math.max(0,i+d))];
  if(ibWide())ibSelect(n);else $(`.ib-row[data-r="${CSS.escape(n)}"]`)?.focus();
}
function renderConv(det){
  if(isNote(IB.sel)&&ibWide()){const n=noteOf(IB.sel);
    if(n){if(IB.cm._cmt?.parentNode)IB.cm._cmt.parentNode.removeChild(IB.cm._cmt);setHTML(det,noteHTML(n));ibOpened(IB.sel);return;}}
  const r=IB.sel&&S.records.get(IB.sel),t=r&&S.tables.get(r.t);
  if(!r||!t||!ibWide()){
    if(IB.cm._cmt?.parentNode)IB.cm._cmt.parentNode.removeChild(IB.cm._cmt);
    const n=ibUnread();
    setHTML(det,`<div class="ib-none">${ic('inbox')}<span>${n?`${n} unread`:'No update selected'}</span></div>`);return;
  }
  // the thread is built once and kept, so the reply box holds what's being typed
  if(!$('.ibc',det)){det.innerHTML='<div class="ibc"><div class="ibc-h"></div></div>';det._h=null;}
  const wrap=$('.ibc',det),all=ibItems(),it=all.list.concat(all.snoozed).find(i=>i.rid===r.id);
  const acts=it?.z?[['unsnooze','bell-ring','Unsnooze','H']]:[['snooze','clock','Snooze','H']];
  acts.push(['clear','check','Clear','E']);
  setHTML($('.ibc-h',wrap),`<div class="ibc-top">${mwWhere(t)}<span class="mt-sp"></span>${acts.map(([a,i,l,k])=>`<button class="ibtn" data-iact="${a}" aria-label="${l}" data-tip="${l}  ${k}">${ic(i)}</button>`).join('')}<button class="btn ibc-open" data-iact="open" data-tip="Open record  Enter">${ic('maximize-2')}<span>Open record</span></button></div>
<button class="ibc-name" data-iact="open">${esc(primaryText(r)||'Untitled record')}</button>`);
  const box=cmtBox(IB.cm);box.classList.add('ibc-cmt');box.classList.remove('in-side');
  if(box.parentNode!==wrap)wrap.appendChild(box);
  if(box._rid!==r.id){box._rid=r.id;box._reset();}
  $('.cm-in',box).placeholder='Reply';
  histWatch(r.id);
  // the record's full history once it loads; until then the Inbox's own copy of the last 30 days
  const hist=HIST.rid===r.id&&(HIST.doc||!DB)?histOf(r.id):ibHistOf(r.id);
  setHTML($('.cm-head',box),'');
  const le=$('.cm-list',box),atEnd=le.scrollHeight-le.scrollTop-le.clientHeight<24;
  setHTML(le,activityHTML(r,box,hist,IB.selRead));
  // a newly picked thread opens at its first new update, else at the end
  if(IB.cm._new){IB.cm._new=false;const nl=$('.ev-new',le);le.scrollTop=nl?Math.max(0,nl.offsetTop-12):le.scrollHeight;}
  else if(box._stick||atEnd)le.scrollTop=le.scrollHeight;
  box._stick=false;
  $('.cm-new',box).hidden=!S.canWrite;
  ibOpened(r.id);// what arrives while it's shown is read too
}
function renderInbox(){
  const el=$('#view');VIEW_KEY=null;el.className='view v-mytasks v-inbox';
  if(!S.loaded){setHTML(el,`<div class="loading"><div class="spin"></div><div>Opening…</div></div>`);return;}
  if(!ME){IB.list=[];setHTML(el,`<div class="empty">${ic('inbox','ic-big')}<h2>Inbox</h2><p>Open this base in Claude to see updates on the records you follow.</p></div>`);return;}
  ibStart();
  // with Unread on, what you open here stays listed (it just turned read) until you switch the filter or leave
  const all=ibItems(),notes=ibNotes(),keep=i=>!IB.unreadOnly||i.unread||IB.keep.has(i.rid);
  // messages from Mable sit above the updates
  const its=[...notes.filter(keep),...all.list.filter(keep)];
  IB.list=[...its,...(IB.showSnoozed?all.snoozed:[])].map(i=>i.rid);
  // an update that's no longer listed (cleared, or snoozed out of sight) is put down
  if(IB.sel&&!IB.list.includes(IB.sel))IB.sel=null;
  const blank=IB.unreadOnly&&all.list.length
    ?`<div class="ib-blank">${ic('mail-open')}<b>No unread updates</b><button class="ib-link" data-iact="show-all">Show all updates</button></div>`
    :`<div class="ib-blank">${ic('inbox')}<b>You’re all caught up</b><span>Comments, mentions and changes on records you follow show up here.</span></div>`;
  const sz=all.snoozed.length?`<button class="ib-sz" data-iact="toggle-snoozed">${ic(IB.showSnoozed?'chevron-down':'chevron-right')}${all.snoozed.length} snoozed</button>${IB.showSnoozed?`<div class="ib-list">${all.snoozed.map(ibRow).join('')}</div>`:''}`:'';
  // the two panes are built once; each is redrawn on its own so the reply box keeps its text
  if(!$('.ib2',el)){el.innerHTML='<div class="ib2"><div class="ib-pane"></div><div class="ib-detail"></div></div>';el._h=null;}
  setHTML($('.ib-pane',el),`${its.length?`<div class="ib-list">${its.map(ibRow).join('')}</div>`:blank}${sz}`);
  renderConv($('.ib-detail',el));
}
function renderInboxBar(){
  setHTML($('#vbar-l'),`<button class="tb tb-ic${U.side?' on':''}" data-act="toggle-side" aria-label="Views sidebar" title="Views sidebar">${ic('list')}</button><span class="tb tb-view mt-title"><span class="vt-ic">${ic('inbox')}</span><span class="tb-vn">Inbox</span></span>${ME?`<button class="tb tb-ic" data-act="ib-menu" aria-label="Inbox options" title="Inbox options">${ic('ellipsis')}</button>`:''}<span class="vb-sp"></span>${ME?`<button class="tb${IB.unreadOnly?' on f-unread':''}" data-act="ib-unread" aria-pressed="${IB.unreadOnly}" title="Show unread only">${ic('mail')}<span class="tb-l">Unread</span></button>`:''}`);
  setHTML($('#selbar'),'');
}
function inboxSideItem(){
  if(S.loaded)ibStart();
  const n=ibUnread();
  return `<button class="side-v side-mt${U.mw==='inbox'?' on':''}" data-act="inbox"><span class="vt-ic">${ic('inbox')}</span><span class="side-vn">Inbox</span>${n?`<span class="mt-badge" title="${n} unread">${n>9?'9+':n}</span>`:''}</button>`;
}
function goInbox(){
  if(!U.baseId&&!basesSorted().length)return;
  U.home=false;U.mw='inbox';IB.keep.clear();U.viewId=null;U.active=null;U.sel.clear();U.search='';closePop();setHash('inbox');
  if(innerWidth<=900)U.side=false;scheduleRender();
}
{
  $('#side').addEventListener('click',e=>{if(e.target.closest('[data-act=inbox]'))goInbox();});
  $('#vbar-l').addEventListener('click',e=>{
    if(e.target.closest('[data-act=ib-unread]')){IB.unreadOnly=!IB.unreadOnly;IB.keep.clear();try{localStorage.setItem('tc-inbox-unread',IB.unreadOnly?'1':'0');}catch{}scheduleRender();return;}
    const mb=e.target.closest('[data-act=ib-menu]');
    if(mb){const its=ibShown(),unread=its.filter(i=>i.unread);
      togglePop(mb,()=>openMenu(mb,[
        {icon:'mail-open',label:'Mark all as read',disabled:!unread.length,fn:()=>ibMarkRead(unread.map(i=>i.rid))},
        {icon:'check-check',label:'Clear all',disabled:!its.length,fn:()=>ibClear(its.map(i=>i.rid))},
      ]));}
  });
  const view=$('#view');
  view.addEventListener('click',e=>{
    if(U.mw!=='inbox')return;
    const a=e.target.closest('[data-iact]');
    if(a){
      e.stopPropagation();
      // buttons on a row act on that row; those in the thread act on the shown update
      const rid=a.closest('.ib-row')?.dataset.r||(a.closest('.ib-detail')?IB.sel:null);
      switch(a.dataset.iact){
        case 'show-all':IB.unreadOnly=false;IB.keep.clear();try{localStorage.setItem('tc-inbox-unread','0');}catch{}scheduleRender();return;
        case 'toggle-snoozed':IB.showSnoozed=!IB.showSnoozed;scheduleRender();return;
        case 'clear':if(rid)(a.closest('.ib-detail')?ibDone(rid):ibClear([rid]));return;
        case 'unsnooze':if(rid){const st=ibState();delete st.snooze[rid];ibSave();}return;
        case 'snooze':if(rid){const inThread=!!a.closest('.ib-detail');togglePop(a,()=>openMenu(a,ibSnoozeTimes().map(o=>({label:o.label,hint:o.hint,fn:()=>inThread?ibDone(rid,o.d):ibSnooze(rid,o.d)})),{align:'right'}));}return;
        case 'open':ibOpenFull(rid);return;
        case 'copy':ibCopy(a,ibPrompts()[a.dataset.k]||'');return;
      }
      return;
    }
    if(e.target.closest('a'))return;
    const row=e.target.closest('.ib-row');if(row)ibSelect(row.dataset.r);
  });
  view.addEventListener('keydown',e=>{
    if(U.mw!=='inbox')return;
    if(e.key==='Enter'&&e.target.matches('.ib-row')&&!hoverRow()){e.preventDefault();if(ibWide()&&IB.sel!==e.target.dataset.r)ibSelect(e.target.dataset.r);else ibOpenFull(e.target.dataset.r);return;}
    // Esc leaves the reply box (after it has closed its own mention list or edit)
    if(e.key==='Escape'&&e.target.matches('.ibc .cm-in')&&!e.defaultPrevented){e.preventDefault();e.target.blur();$(`.ib-row[data-r="${CSS.escape(IB.sel||'')}"]`)?.focus();}
  });
  // the Inbox's keys work from anywhere on the page, except while typing or with a record or dialog open over it
  addEventListener('keydown',e=>{
    if(U.mw!=='inbox'||e.defaultPrevented||POP||MODALS.length||e.metaKey||e.ctrlKey||e.altKey||!ME)return;
    if(e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    const k=e.key.length===1?e.key.toLowerCase():e.key;
    const d={ArrowDown:1,j:1,ArrowUp:-1,k:-1}[k];
    if(d){e.preventDefault();ibStep(d);return;}
    const rid=ibCurrent();if(!rid)return;
    if((k==='Enter'||k===' ')&&!e.shiftKey&&!e.target.closest?.('button:not(.ib-row),a')){e.preventDefault();if(ibWide()&&IB.sel!==rid)ibSelect(rid);else ibOpenFull(rid);return;}
    if(k==='r'&&IB.sel===rid){const ta=$('.ibc .cm-in');if(ta&&!ta.closest('[hidden]')){e.preventDefault();ta.focus();}return;}
    if(k==='e'||k==='Backspace'||k==='Delete'){e.preventDefault();ibDone(rid);return;}
    if(k==='h'){e.preventDefault();
      const row=$(`.ib-row[data-r="${CSS.escape(rid)}"]`);const a=(IB.sel===rid&&$('.ibc-top [data-iact=snooze],.ibc-top [data-iact=unsnooze]'))||(row&&$('[data-iact=snooze],[data-iact=unsnooze]',row));
      if(a?.dataset.iact==='unsnooze'){const st=ibState();delete st.snooze[rid];ibSave();toast('Unsnoozed');}
      else if(a){if(a.closest('.ib-row'))a.style.display='inline-flex';togglePop(a,()=>openMenu(a,ibSnoozeTimes().map(o=>({label:o.label,hint:o.hint,fn:()=>ibDone(rid,o.d)})),{align:'right'}));}
      return;}
    if(k==='u'){e.preventDefault();ibToggleRead(rid);return;}
  });
  addEventListener('resize',()=>{if(U.mw==='inbox')scheduleRender();});
}
