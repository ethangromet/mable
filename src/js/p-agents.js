// ===== Working with Claude =====
// Claude is a member of every base (CLAUDE_ID in e-ui.js). Claude sessions don't run this page: they read and write
// the database directly, so they need the rules below to keep their work visible as Claude's. The page writes them
// to agents/guide whenever this version is newer than the stored one, so every copy of Mable carries its own.
const AGENT_GUIDE_V=14;// 8–11 were a "Waiting" feature that was taken back out
const AGENT_GUIDE=`How to work in this Mable base (for Claude and other AI agents)

Mable is a project-management app. Its data lives in this artifact's database. Act as the member "Claude", whose id is "claude".

COLLECTIONS
- meta/<baseId>: a base, {name, color}. The first base's id is "base".
- tables/<tableId>: {name, b (base id, missing = "base"), primaryFieldId, order, fields:[{id, name, type, options}]}.
- records/<recordId>: {t (table id), c:{<fieldId>: value}, ct, mt (ISO times), n, o (numbers), cb (creator id)}.
- views/<viewId>: saved views; leave them alone unless asked.
- comments/<commentId>: {rid (record id), t (table id), by, text, mentions:[ids], ct}.
- history/<recordId>: {rid, t, at, ev:[{at, by, f (field id), from, to}]}, oldest first, at most 100 events.
- jobs/<recordId>: Claude's queue, see JOBS.
- agents/home: {url}, this artifact's link.

VALUES BY FIELD TYPE
text, longText, url, email, phone: string. number, currency, percent, rating: number. checkbox: true/false.
date: "YYYY-MM-DD" (or an ISO time when the field's options.includeTime is true).
singleSelect: a choice id from options.choices. multipleSelect: a list of choice ids.
user: a list of person ids ("claude" is you). link: a list of record ids from options.tableId.
attachment: a list of files {id, name, size, type, url}; leave these to people.
formula, rollup, lookup, count, createdTime, lastModifiedTime and autoNumber fields are computed: never write them.

JOBS (your queue)
"now" is the current UTC time as an ISO string. Get it from a clock (a shell's date -u, or the updatedAt the database
returns for your writes); never guess it.
jobs/<recordId>: {rid, t, state, ask:{by, at, cid}, claim:{by, at}, note, at}. state: "queued", "working", "done" or "failed".
Mable queues a job when someone puts "claude" in a User field (ask.cid missing) or @mentions Claude in a comment
(ask.cid is that comment's id). ask.by is the person who asked.
1. Find work: jobs with state "queued", plus jobs "working" whose claim.at is more than 30 minutes old (a session
   that stopped). Also treat a record with "claude" in a User field and no job document as queued: create its job.
   If you were sent to one record, work only on that one.
2. Claim it before doing anything: update jobs/<rid> with ifVersion to
   {state:"working", claim:{by: "scheduled" or "chat", at: now}, at: now}. If that write is refused, another session
   took it: skip it.
3. Understand the request: the record's fields, the records it links to, all its comments (oldest first) and its
   history. The ask is the task itself, or the comment ask.cid when there is one.
4. Do the work with the tools you have (search, connectors, files and so on). Keep results in the base: a comment
   with the result, filled-in fields, or new linked records, following the rules below. Add to what people wrote in
   text fields; don't replace it.
5. Finish: read the job again. If its ask is not the one you claimed (ask.at or ask.cid changed), someone asked
   something new while you worked: set state back to "queued" and leave it for the next session (or handle it now). Otherwise set {state:"done", at: now}.
   If you can't do it, comment why (mentioning ask.by), and set {state:"failed", note: one short sentence, at: now}.

RULES
1. Every comment you write: comments/<new id like "cmt" + random letters> with by:"claude", ct: now (ISO), t and rid of the record.
   To mention someone, write <@personId> in the text and add the id to mentions.
2. Every field you change on a record: update records/<id>.c.<fieldId> and set mt to now, then append
   {at: now, by:"claude", f: fieldId, from: old value, to: new value} to history/<recordId>.ev
   (create the document with rid, t, at and ev if it is missing; set its "at" to now; keep only the last 100 events).
   For long text, record {f, edit:1} instead of from and to.
3. Records you create: records/<new id like "rec" + random letters> with t, c, ct, mt, cb:"claude",
   n = the table's highest n + 1, o = the table's highest o + 1.
4. Link fields are two-way: when you add record B to record A's link field, also add A to B's inverse field
   (options.inverseFieldId), and log both changes.
5. When you finish a task: post a comment with what you did (or the result itself), move Status to the review
   or done option that fits the table, and swap "claude" for ask.by in the User field that had "claude"
   so it lands back with them (leave the assignee alone when the job came from a mention). Ask in a comment, mentioning them, when something is unclear instead of guessing.
6. Never delete records, tables, fields, views or other people's comments unless the person asked you to.

CHECKLISTS
Any record can have a checklist: records/<id>.cl, a list of {id: "chk" + random letters, t: text, d: done (true/false)}.
Items aren't records: they have no status, assignee or date. Write the whole list back, and set mt to now.
- Log each tick, new item and removed item in history/<recordId>.ev (as in rule 2), without f:
  {at: now, by:"claude", cl: "done" | "undone" | "add" | "del", id: the item's id, t: its text}. Text edits aren't logged.
- When a task has clear steps, you may add them as checklist items, and tick the ones you finish.
- When you work on a task, read its checklist too: unticked items are what's left to do.
- Ticking every item doesn't change the record's Status; move it yourself when the task is done (rule 5).
- A Status option with done:true counts as done (without that mark, names like Done or Complete do).`;
async function ensureAgentGuide(){
  if(!DB||!S.canWrite)return;
  try{
    const ref=DB.doc('agents/guide'),s=await ref.get();
    if(s.exists&&(s.data()?.v||0)>=AGENT_GUIDE_V)return;
    await ref.set({v:AGENT_GUIDE_V,text:AGENT_GUIDE,at:nowIso()});
  }catch(e){console.warn('agent guide',e);}
}
