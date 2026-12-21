// ===== Claude's queue =====
// Mable organizes the work; native Claude does it. Putting Claude in a User field, or @mentioning Claude in a comment,
// queues a job in jobs/<recordId>. Mable runs nothing itself: a person asks Claude in the Claude app (or sets up their own
// scheduled task), and that session claims the job, works with its own tools, and reports back as Claude (see p-agents.js).
//   jobs/<rid>: {rid, t, state:'queued'|'working'|'done'|'failed', ask:{by, at, cid?}, claim?:{by, at}, note?, at}
const JOBS=new Map();
function jobsStart(){
  if(!DB)return;
  try{
    DB.collection('jobs').onSnapshot(snap=>{for(const ch of snap.docChanges()){if(ch.type==='removed')JOBS.delete(ch.doc.id);else JOBS.set(ch.doc.id,ch.doc.data());}scheduleRender();},e=>console.warn('jobs',e));
  }catch(e){console.warn(e);}
}
function jobWrite(rid,body){
  if(body)JOBS.set(rid,body);else JOBS.delete(rid);scheduleRender();
  if(!DB)return;
  const ref=DB.doc('jobs/'+rid);
  enqueue('jobs/'+rid,()=>body?ref.set(body):ref.delete(),'job');
}
function jobQueue(rec,cid){
  if(!S.canWrite||!rec)return;
  const now=nowIso(),cur=JOBS.get(rec.id);
  jobWrite(rec.id,{rid:rec.id,t:rec.t,state:'queued',ask:{by:ME||null,at:now,...(cid?{cid}:{})},...(cur?.state==='working'&&cur.claim?{claim:cur.claim}:{}),at:now});
}
const hasClaude=v=>Array.isArray(v)?v.includes(CLAUDE_ID):v===CLAUDE_ID;
// called by the store before a record changes on this device
function jobsRecordWrite(rid,before,after){
  if(HIST_OFF||!after?.c)return;
  const t=S.tables.get(after.t||before?.t);if(!t)return;
  let added=false,still=false;
  for(const f of fieldsOf(t)){
    if(f.type!=='user')continue;
    const b=before?.c?.[f.id]??null,a=f.id in after.c?after.c[f.id]:b;
    if(hasClaude(a)){still=true;if(!hasClaude(b))added=true;}
  }
  const rec={id:rid,t:t.id};
  if(added)jobQueue(rec);
  // taking Claude off a task it hasn't started cancels the job
  else if(!still&&JOBS.get(rid)?.state==='queued'&&before&&fieldsOf(t).some(f=>f.type==='user'&&hasClaude(before.c?.[f.id])))jobWrite(rid,null);
}
// ----- on the record -----
function jobHTML(rec){
  const j=JOBS.get(rec.id);if(!j||j.state==='done')return '';
  const av=avatar(CLAUDE_ID,22);
  if(j.state==='working')return `<div class="job job-w">${av}<div class="job-t"><b>Claude is working on this</b><span>Started ${esc(relTime(j.claim?.at||j.at))}</span></div><span class="spin job-spin"></span></div>`;
  if(j.state==='failed')return `<div class="job job-f">${av}<div class="job-t"><b>Claude couldn’t finish</b><span>${esc(j.note||'See the comments for details.')}</span></div>${S.canWrite?`<button class="btn" data-cact="job-retry">Try again</button>`:''}</div>`;
  return `<div class="job job-q">${av}<div class="job-t"><b>For Claude</b><span>Ask Claude to work on your Mable tasks</span></div></div>`;
}
