// ===== Inbox: what other people did on the records you follow =====
// You follow a record when you made it, are in one of its User fields, commented on it or were @mentioned in it,
// or when you pressed Follow; Unfollow overrides all of those. A mention reaches you even on a record you don't follow.
// One list: Clear takes a record out until there's new activity on it (with Undo), Snooze hides it until a time
// or until new activity, whichever comes first, and "Unread" narrows the list to what you haven't opened.
// Each person's inbox state is private to them, in data/users/<id>/inbox:
//   {follow:{rid:1}, unfollow:{rid:1}, read:{rid:iso}, cleared:{rid:iso}, snooze:{rid:{until:iso, at:iso}}}
// Activity comes from comments (already loaded) and from record history (one live query for the last IB_DAYS days).
// Opened in the main panel like My tasks (U.mw==='inbox').
const IB_DAYS=30;
const IB={keep:new Set(),st:null,hist:new Map(),started:false,dirty:false,timer:0,wake:0,list:[],showSnoozed:false,
  unreadOnly:(()=>{try{return localStorage.getItem('tc-inbox-unread')==='1';}catch{return false;}})()};
const ibBlank=()=>({follow:{},unfollow:{},read:{},cleared:{},snooze:{}});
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
function ibUnread(){return ME&&S.loaded?ibItems().list.filter(i=>i.unread).length:0;}
// opening a record reads its updates
function ibOpened(rid){
  if(U.mw==='inbox')for(const row of $$('.ib-row'))row.classList.toggle('ib-on',ibDocked()&&row.dataset.r===rid);
  if(!ME||!IB.st)return;const ev=ibEvents(rid);if(!ev.length)return;
  const z=IB.st.snooze[rid],at=[ev[0].at,z&&z.until<=nowIso()?z.until:''].sort().pop();
  if(at>(IB.st.read[rid]||'')){IB.st.read[rid]=at;ibSave();}
}
// ----- actions -----
function ibSnapshot(rids){const st=ibState();return rids.map(rid=>({rid,read:st.read[rid],cleared:st.cleared[rid],snooze:st.snooze[rid]}));}
function ibRestore(snap){const st=ibState();for(const x of snap)for(const k of ['read','cleared','snooze']){if(x[k]===undefined)delete st[k][x.rid];else st[k][x.rid]=x[k];}ibSave();}
function ibClear(rids){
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
// the update the keys act on: the open record, else the focused row
function ibCurrent(){
  if(ibDocked()&&IB.list.includes(R.rid))return R.rid;
  const f=document.activeElement?.closest?.('.ib-row');return f?.dataset.r||null;
}
// clear (or snooze) one update and move on to the next, like finishing an email
function ibDone(rid,until){
  const L=IB.list,i=L.indexOf(rid),next=L[i+1]||L[i-1]||null,wasOpen=ibDocked()&&R.rid===rid;
  if(until)ibSnooze(rid,until);else ibClear([rid]);
  if(next&&next!==rid){if(wasOpen)ibOpen(next);else setTimeout(()=>$(`.ib-row[data-r="${CSS.escape(next)}"]`)?.focus(),60);}
}
function ibMarkRead(rids){
  if(!rids.length)return;const st=ibState(),now=nowIso(),snap=ibSnapshot(rids);
  for(const rid of rids)st.read[rid]=now;
  ibSave();toast(rids.length>1?`Marked ${rids.length} updates as read`:'Marked as read',{action:'Undo',fn:()=>ibRestore(snap)});
}
// u: read becomes unread (closing it, since an open record counts as read) and unread becomes read
function ibToggleRead(rid){
  const it=ibItems().list.find(i=>i.rid===rid);if(!it)return;
  if(it.unread){ibMarkRead([rid]);return;}
  const st=ibState(),snap=ibSnapshot([rid]);delete st.read[rid];
  if(ibDocked()&&R.rid===rid)closeModal(R.m);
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
  if(k==='st')return x.e.to==null?`${who} cleared ${esc(f.name)}`:`${who} moved this to ${histShow(f,x.e.to)}`;
  return histLine(x.e)||`${who} made a change`;
}
function ibRow(it){
  const x=ibPick(it),sel=ibDocked()&&R.rid===it.rid;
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
// ----- the record beside the list -----
// on wide screens the Inbox has two panes: the list, and the open record docked on the right. The docked record is the
// usual record window placed over the right pane without a backdrop, so everything it does works the same.
const ibWide=()=>innerWidth>900;
function ibDocked(){return !!(R.m&&MODALS.includes(R.m)&&R.m.wrap.classList.contains('rm-dock'));}
function ibDock(){
  const m=R.m&&MODALS.includes(R.m)?R.m:null;if(!m)return;
  const pane=$('.ib-detail');
  if(U.mw!=='inbox'){if(m.wrap.classList.contains('rm-dock'))closeModal(m);return;}
  const was=m.wrap.className;
  if(!pane||!ibWide()){if(m.wrap.classList.contains('rm-dock')){m.wrap.classList.remove('rm-dock','rm-dock-n');m.el.style.cssText='';m.wrap.classList.toggle('rm-as-side',REC_LAYOUT==='side');renderRecord(false);}return;}
  const r=pane.getBoundingClientRect();
  m.wrap.classList.add('rm-dock');m.wrap.classList.remove('rm-as-side');m.wrap.classList.toggle('rm-dock-n',r.width<640);
  if(m.wrap.className!==was)renderRecord(false);// moves Activity to fit
  Object.assign(m.el.style,{left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px'});
}
function ibOpen(rid){
  if(!rid)return;if(IB.unreadOnly)IB.keep.add(rid);openRecord(rid,{list:IB.list});ibDock();
  for(const row of $$('.ib-row'))row.classList.toggle('ib-on',ibDocked()&&row.dataset.r===rid);
  $(`.ib-row[data-r="${CSS.escape(rid)}"]`)?.scrollIntoView({block:'nearest'});
}
function ibStep(d){
  const L=IB.list;if(!L.length)return;const i=ibDocked()?L.indexOf(R.rid):-1;
  const n=L[i<0?(d>0?0:L.length-1):Math.min(L.length-1,Math.max(0,i+d))];
  if(ibWide())ibOpen(n);else $(`.ib-row[data-r="${CSS.escape(n)}"]`)?.focus();
}
function renderInbox(){
  const el=$('#view');VIEW_KEY=null;el.className='view v-mytasks v-inbox';
  if(!S.loaded){setHTML(el,`<div class="loading"><div class="spin"></div><div>Opening…</div></div>`);return;}
  if(!ME){IB.list=[];setHTML(el,`<div class="empty">${ic('inbox','ic-big')}<h2>Inbox</h2><p>Open this base in Claude to see updates on the records you follow.</p></div>`);return;}
  ibStart();
  // with Unread on, what you open here stays listed (it just turned read) until you switch the filter or leave
  const all=ibItems(),its=IB.unreadOnly?all.list.filter(i=>i.unread||IB.keep.has(i.rid)):all.list;
  IB.list=[...its,...(IB.showSnoozed?all.snoozed:[])].map(i=>i.rid);
  // a record that's no longer in the list closes with it
  if(ibDocked()&&!IB.list.includes(R.rid))closeModal(R.m);
  const blank=IB.unreadOnly&&all.list.length
    ?`<div class="ib-blank">${ic('mail-open')}<b>No unread updates</b><button class="ib-link" data-iact="show-all">Show all updates</button></div>`
    :`<div class="ib-blank">${ic('inbox')}<b>You’re all caught up</b><span>Comments, mentions and changes on records you follow show up here.</span></div>`;
  const sz=all.snoozed.length?`<button class="ib-sz" data-iact="toggle-snoozed">${ic(IB.showSnoozed?'chevron-down':'chevron-right')}${all.snoozed.length} snoozed</button>${IB.showSnoozed?`<div class="ib-list">${all.snoozed.map(ibRow).join('')}</div>`:''}`:'';
  const n=all.list.filter(i=>i.unread).length;
  const detail=`<div class="ib-detail"><div class="ib-none">${ic('inbox')}<span>${n?`${n} unread`:'No update selected'}</span></div></div>`;
  setHTML(el,`<div class="ib2"><div class="ib-pane">${its.length?`<div class="ib-list">${its.map(ibRow).join('')}</div>`:blank}${sz}</div>${detail}</div>`);
  ibDock();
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
      e.stopPropagation();const rid=a.closest('.ib-row')?.dataset.r;
      switch(a.dataset.iact){
        case 'show-all':IB.unreadOnly=false;IB.keep.clear();try{localStorage.setItem('tc-inbox-unread','0');}catch{}scheduleRender();return;
        case 'toggle-snoozed':IB.showSnoozed=!IB.showSnoozed;scheduleRender();return;
        case 'clear':if(rid)ibClear([rid]);return;
        case 'unsnooze':if(rid){const st=ibState();delete st.snooze[rid];ibSave();}return;
        case 'snooze':if(rid)togglePop(a,()=>openMenu(a,ibSnoozeTimes().map(o=>({label:o.label,hint:o.hint,fn:()=>ibSnooze(rid,o.d)})),{align:'right'}));return;
      }
      return;
    }
    if(e.target.closest('a'))return;
    const row=e.target.closest('.ib-row');if(row)ibOpen(row.dataset.r);
  });
  view.addEventListener('keydown',e=>{if(U.mw==='inbox'&&e.key==='Enter'&&e.target.matches('.ib-row')){e.preventDefault();ibOpen(e.target.dataset.r);}});
  // up/down or j/k step through the list from anywhere on the page, except while typing or inside the record itself
  addEventListener('keydown',e=>{
    // the page's own keys go first (an open record steps with j / k there), so a key they took is done
    if(U.mw!=='inbox'||e.defaultPrevented||POP||e.metaKey||e.ctrlKey||e.altKey||!ME)return;
    if(e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(MODALS.length&&!(MODALS.length===1&&ibDocked()))return;
    const k=e.key.length===1?e.key.toLowerCase():e.key,inRec=ibDocked()&&R.m.el.contains(e.target);
    const d={ArrowDown:1,j:1,ArrowUp:-1,k:-1}[k];
    if(d){if(inRec)return;/* the record's own arrows handle it */e.preventDefault();ibStep(d);return;}
    const rid=ibCurrent();if(!rid)return;
    if(k==='e'||k==='Backspace'||k==='Delete'){e.preventDefault();ibDone(rid);return;}
    if(k==='h'){e.preventDefault();const row=$(`.ib-row[data-r="${CSS.escape(rid)}"]`);const a=row&&$('[data-iact=snooze],[data-iact=unsnooze]',row);
      if(a?.dataset.iact==='unsnooze'){const st=ibState();delete st.snooze[rid];ibSave();toast('Unsnoozed');}
      else if(a){a.style.display='inline-flex';togglePop(a,()=>openMenu(a,ibSnoozeTimes().map(o=>({label:o.label,hint:o.hint,fn:()=>ibDone(rid,o.d)})),{align:'right'}));}
      return;}
    if(k==='u'){e.preventDefault();ibToggleRead(rid);return;}
  });
  addEventListener('resize',()=>{if(U.mw==='inbox')ibDock();});
}
