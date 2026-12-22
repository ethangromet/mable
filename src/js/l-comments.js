// ===== Comments on records =====
// Each comment is its own document in the comments collection: {rid, t, by, text, mentions, ct, et?}.
// A mention is stored in the text as <@personId>, so it always shows the person's current name.
// Comments stay out of undo (JOURNAL_SKIP), and a deleted record keeps its comments so undoing the delete brings them back.
let CMT_IDX=null;
// comments being written, by record: closing the record or moving to another keeps them for when it's opened again
const CMT_DRAFTS=new Map();
function cmtIndex(){
  if(CMT_IDX)return CMT_IDX;const m=new Map();
  for(const c of S.comments.values()){if(!c.rid)continue;let a=m.get(c.rid);if(!a)m.set(c.rid,a=[]);a.push(c);}
  for(const a of m.values())a.sort((x,y)=>String(x.ct||'').localeCompare(String(y.ct||'')));
  return CMT_IDX=m;
}
const commentsOf=rid=>cmtIndex().get(rid)||[];
const cmtCount=rid=>commentsOf(rid).length;
const MENTION_RE=/<@([^>\s]+)>/g;
const isMine=c=>S.mode==='local'||(!!ME&&c.by===ME);
// escaped text with https links made clickable
// links read as chips: a link to a record in this base shows its name and whether it's done, and opens it here;
// any other link shows its site and the end of its path
const unesc=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'");
function linkRec(url){
  const h=url.split('#')[1];if(!h)return null;
  let rid='';try{rid=decodeURIComponent(h.split('/').pop()||'');}catch{}
  return S.records.get(rid)||null;
}
function linkChip(u){
  const url=unesc(u),r=linkRec(url);
  if(r){
    const t=S.tables.get(r.t),done=!!t&&mwIsDone(r,mwTableInfo(t)),name=primaryText(r)||'Untitled record';
    return `<a class="lk lk-rec${done?' is-done':''}" href="${esc(url)}" data-lr="${esc(r.id)}" data-tip="${esc(name+(done?' · Done':''))}">${ic(done?'circle-check':'circle-dashed')}<span>${esc(name)}</span></a>`;
  }
  let host=url,tail='';
  try{const p=new URL(url);host=p.hostname.replace(/^www\./,'');const seg=p.pathname.split('/').filter(Boolean);while(seg.length>1&&/^(edit|view|preview|index\.html?)$/i.test(seg.at(-1)))seg.pop();tail=seg.pop()||'';}catch{}
  if(tail.length>28)tail=tail.slice(0,27)+'…';
  return `<a class="lk" href="${esc(url)}" target="_blank" rel="noopener noreferrer" data-tip="${esc(url)}">${ic('link')}<span>${esc(host)}${tail?`<span class="lk-p">/${esc(tail)}</span>`:''}</span></a>`;
}
const linkify=h=>h.replace(/https:\/\/[^\s<]+[^\s<.,;:!?)'"]/g,linkChip);
function cmtBodyHTML(text){
  text=String(text||'');let out='',last=0;
  for(const m of text.matchAll(MENTION_RE)){
    out+=linkify(esc(text.slice(last,m.index)));
    out+=`<span class="cm-at${m[1]===ME?' me':''}">@${esc(personName(m[1]))}</span>`;
    last=m.index+m[0].length;
  }
  return (out+linkify(esc(text.slice(last)))).replace(/\n/g,'<br>');
}
// the stored text as it reads in the composer, and the people it mentions by the name shown
function cmtDraft(text){const people=new Map();const s=String(text||'').replace(MENTION_RE,(_,id)=>{const n=personName(id);people.set(n,id);return '@'+n;});return {s,people};}
function cmtHTML(c){
  const who=c.by?personName(c.by):'You';const d=parseDate(c.ct);
  return `<div class="cm" data-cid="${esc(c.id)}">${c.by?avatar(c.by,26):'<span class="uav cm-anon" style="width:26px;height:26px"></span>'}<div class="cm-m"><div class="cm-h"><span class="cm-who">${esc(who)}</span><span class="cm-time" title="${d?esc(d.toLocaleString()):''}">${esc(relTime(c.ct))}${c.et?' · edited':''}</span>${S.canWrite&&isMine(c)?`<button class="ibtn cm-more" data-cact="more" aria-label="Comment options">${ic('ellipsis')}</button>`:''}</div><div class="cm-t">${cmtBodyHTML(c.text)}</div></div></div>`;
}
// Claude doesn't chat here: under its comment, say where to go on with it
const claudeLast=rid=>commentsOf(rid).at(-1)?.by===CLAUDE_ID;
// the comments box lives beside the fields in the pop-up, and under them in the side panel
function cmtBox(m){
  if(m._cmt)return m._cmt;
  const box=document.createElement('div');box.className='rm-cmt';
  box.innerHTML=`<div class="cm-head"></div><div class="cm-list"></div><div class="cm-new"><div class="cm-hint" hidden>To continue, ask in the Claude app, or @mention Claude in a comment for a scheduled task to read.</div><div class="cm-editing" hidden><span>Editing comment</span><button class="cm-cancel" data-cact="cancel">Cancel</button></div><div class="cm-box"><textarea class="cm-in" rows="1" placeholder="Add a comment" aria-label="Add a comment"></textarea><button class="cm-send" data-cact="send" aria-label="Send comment" disabled>${ic('arrow-up')}</button></div></div>`;
  box._open=new Set();// runs of changes opened by "N more changes"
  m._cmt=box;bindComments(box);return box;
}
function renderComments(m,rec){
  const box=cmtBox(m);
  const side=REC_LAYOUT==='side';const host=side?$('.rm-fields',m.el):$('.rm-b',m.el);
  if(host&&box.parentNode!==host)host.appendChild(box);
  box.classList.toggle('in-side',side);
  if(box._rid!==rec.id)box._stick=true;
  box._show(rec.id);
  histWatch(rec.id);
  setHTML($('.cm-head',box),'<span>Activity</span>');
  const le=$('.cm-list',box);const atEnd=le.scrollHeight-le.scrollTop-le.clientHeight<24;
  setHTML(le,activityHTML(rec,box,histOf(rec.id)));
  if(!side&&(box._stick||atEnd))le.scrollTop=le.scrollHeight;
  box._stick=false;
  $('.cm-hint',box).hidden=!claudeLast(rec.id);
  $('.cm-new',box).hidden=!S.canWrite;
}
// a record's comments and changes in one timeline, oldest first, under a line for when the record was made.
// newAfter (Inbox): other people's activity after this time sits under a "New" line, unfolded
function activityHTML(rec,box,hist,newAfter){
  const items=commentsOf(rec.id).map(c=>({at:c.ct,id:c.id,by:c.by,h:cmtHTML(c)}));
  for(const g of histGroups(hist)){const h=histHTML(g);if(h)items.push({at:g.at,by:g.by,h,ev:1});}
  items.sort((a,b)=>String(a.at||'').localeCompare(String(b.at||'')));
  const isNew=x=>newAfter!=null&&String(x.at||'')>newAfter&&x.by!==ME;
  let newShown=false;
  const mark=x=>{if(!newShown&&isNew(x)){newShown=true;return '<div class="ev-new" role="separator"><span>New</span></div>';}return '';};
  // a run of 3 or more changes between comments folds to its latest change, under a "N more changes" line
  // a run is named by the comment above it, so an opened run stays open as new changes join it
  const out=[];let run=[],after='top';
  const flush=()=>{
    const fresh=run.findIndex(isNew);
    if(run.length>=3&&!box._open.has(after)&&(fresh<0||newShown)){out.push(`<button class="ev-more" data-cact="expand" data-k="${esc(after)}"><span class="ev-ic">${ic('history')}</span>${run.length-1} more changes</button>`,run.at(-1).h);}
    else for(const x of run)out.push(mark(x)+x.h);
    run=[];
  };
  for(const x of items){if(x.ev)run.push(x);else{flush();out.push(mark(x)+x.h);after=x.id;}}
  flush();
  const made=rec.ct?`<div class="ev ev-made">${rec.cb?avatar(rec.cb,18):`<span class="ev-ic">${ic('plus')}</span>`}<div class="ev-t">${rec.cb?`<span class="ev-who">${esc(personName(rec.cb))}</span> created this record`:'Record created'}<span class="ev-time" title="${esc(parseDate(rec.ct)?.toLocaleString()||'')}"> · ${esc(relTime(rec.ct))}</span></div></div>`:'';
  return made+(out.length?out.join(''):`<div class="cm-empty">No comments yet</div>`)+jobHTML(rec);
}
function bindComments(box){
  const ta=$('.cm-in',box),send=$('.cm-send',box),bar=$('.cm-editing',box);
  let people=new Map(),edit=null,mq=null,hits=[],kb=0,seq=0;
  const grow=()=>{ta.style.height='auto';ta.style.height=Math.min(ta.scrollHeight,180)+'px';send.disabled=!ta.value.trim();};
  const setEdit=id=>{edit=id;bar.hidden=!id;box.classList.toggle('editing',!!id);};
  box._reset=()=>{ta.value='';people=new Map();setEdit(null);closeM();grow();};
  const keep=()=>{if(edit)return;const s=ta.value;if(s.trim())CMT_DRAFTS.set(box._rid,{s,people:new Map(people)});else CMT_DRAFTS.delete(box._rid);};
  // show a record's box with what was being written there
  box._show=rid=>{
    const same=box._rid===rid,d=CMT_DRAFTS.get(rid);
    if(same&&(edit||document.activeElement===ta||ta.value===(d?.s||'')))return;
    if(!same)setEdit(null);
    box._rid=rid;closeM();ta.value=d?.s||'';people=new Map(d?.people);grow();
  };
  box._edit=c=>{const d=cmtDraft(c.text);ta.value=d.s;people=d.people;setEdit(c.id);grow();ta.focus();ta.setSelectionRange(ta.value.length,ta.value.length);};
  // leave an edit (or a sent comment): back to the draft that was there, if any
  const back=()=>{box._reset();const d=CMT_DRAFTS.get(box._rid);if(d){ta.value=d.s;people=new Map(d.people);grow();}};
  // ----- @mention picker -----
  const mOpen=()=>!!(POP&&POP.el._mention&&POP.anchor===ta);
  function closeM(){if(mOpen())closePop();mq=null;}
  const tokenAt=()=>{const pre=ta.value.slice(0,ta.selectionStart);const m=/(^|\s)@([^\s@<>]{0,30})$/.exec(pre);return m?{q:m[2],start:pre.length-m[2].length-1,end:pre.length}:null;};
  const paintM=()=>{
    if(!mOpen())return;kb=clamp(kb,0,Math.max(0,hits.length-1));
    $('.cm-ml',POP.el).innerHTML=hits.length?hits.map((p,i)=>`<button class="se-opt up-opt${i===kb?' hl':''}" data-uid="${esc(p.id)}">${avatar(p.id,24)}<span class="up-n">${esc(p.name)}${aiTag(p.id)}</span></button>`).join('')
      :`<div class="se-empty">${mq?.q?'No one matches':USER?'No people yet':'People show up when this base is opened in Claude.'}</div>`;
    repositionPop();$('.se-opt.hl',POP.el)?.scrollIntoView({block:'nearest'});
  };
  const findM=async()=>{
    const my=++seq;let r=[];
    if(USER){try{r=await USER.search(mq.q.trim())||[];}catch{}}
    if(my!==seq||!mq)return;
    for(const p of r)keepPerson(p);
    hits=[...claudeHit(mq.q),...r.filter(p=>p.id&&p.name&&p.id!==ME&&p.id!==CLAUDE_ID)].slice(0,8);kb=0;
    if(!mOpen()){const el=openPop(ta,'<div class="se-list cm-ml"></div>',{minWidth:240});el._mention=true;
      el.addEventListener('mousedown',e=>e.preventDefault());// keep the caret in the comment
      el.addEventListener('click',e=>{const o=e.target.closest('[data-uid]');if(o)pickM(o.dataset.uid);});}
    paintM();
  };
  const pickM=id=>{
    const t=tokenAt();const p=person(id);if(!t||!p){closeM();return;}
    const ins='@'+p.name+' ';people.set(p.name,id);
    ta.value=ta.value.slice(0,t.start)+ins+ta.value.slice(t.end);
    const at=t.start+ins.length;ta.setSelectionRange(at,at);closeM();grow();keep();ta.focus();
  };
  const watchM=()=>{const t=tokenAt();if(!t){closeM();return;}if(mq&&mq.q===t.q&&mOpen())return;mq=t;findM();};
  // ----- send -----
  const submit=()=>{
    let text=ta.value.trim();const rec=S.records.get(box._rid);if(!text||!rec||!S.canWrite)return;
    const ids=new Set();
    for(const [name,id] of [...people].sort((a,b)=>b[0].length-a[0].length)){const tok='@'+name;if(text.includes(tok)){text=text.split(tok).join(`<@${id}>`);ids.add(id);}}
    if(edit){const c=S.comments.get(edit);if(c)patch('comments',c.id,{text,mentions:[...ids],et:nowIso()});}
    else{const cid=uid('cmt');put('comments',cid,{rid:rec.id,t:rec.t,by:ME||null,text,mentions:[...ids],ct:nowIso()});box._stick=true;if(ids.has(CLAUDE_ID))jobQueue(rec,cid);}
    if(!edit)CMT_DRAFTS.delete(box._rid);
    back();ta.focus();
  };
  ta.addEventListener('input',()=>{grow();keep();watchM();});
  ta.addEventListener('click',watchM);
  ta.addEventListener('blur',()=>setTimeout(()=>{if(document.activeElement!==ta)closeM();},120));
  ta.addEventListener('keydown',e=>{
    if(mOpen()){
      if(e.key==='ArrowDown'){e.preventDefault();kb=Math.min(hits.length-1,kb+1);paintM();return;}
      if(e.key==='ArrowUp'){e.preventDefault();kb=Math.max(0,kb-1);paintM();return;}
      if((e.key==='Enter'||e.key==='Tab')&&hits[kb]){e.preventDefault();pickM(hits[kb].id);return;}
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeM();return;}
    }
    if(e.key==='Escape'&&edit){e.preventDefault();e.stopPropagation();back();return;}
    if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submit();}
  });
  box.addEventListener('click',async e=>{
    const lr=e.target.closest('[data-lr]');
    if(lr&&!e.metaKey&&!e.ctrlKey){e.preventDefault();if(R.m&&MODALS.includes(R.m))recGo(lr.dataset.lr,true);else openRecord(lr.dataset.lr);return;}
    const b=e.target.closest('[data-cact]');if(!b)return;
    switch(b.dataset.cact){
      case 'send':submit();return;
      case 'cancel':back();return;
      case 'job-retry':{const rec=S.records.get(box._rid);if(rec)jobQueue(rec);return;}
      case 'expand':box._open.add(b.dataset.k);scheduleRender();return;
      case 'more':{const c=S.comments.get(b.closest('[data-cid]')?.dataset.cid);if(!c)return;
        togglePop(b,()=>openMenu(b,[
          {icon:'pencil',label:'Edit comment',fn:()=>box._edit(c)},
          {icon:'trash-2',label:'Delete comment',danger:true,fn:async()=>{if(await confirmDialog({title:'Delete this comment?',ok:'Delete',danger:true})){remove('comments',c.id);if(edit===c.id)back();}}},
        ],{align:'right'}));return;}
    }
  });
}
// a small speech bubble with the count, on grid rows and cards
const cmtBadge=rid=>{const n=cmtCount(rid);return n?`<span class="cm-badge" title="${n} comment${n>1?'s':''}">${ic('message-circle')}${n}</span>`:'';};
