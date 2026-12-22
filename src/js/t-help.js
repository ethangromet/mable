// ===== Help: a full docs page over the app, and the same text copied as Markdown =====
// The text is Markdown and both use it, so they can't drift apart. Name things as the app does, and keep each section short.
const HELP=[
  {g:'Start here',id:'start',t:'Get started',md:`Mable is built from four things:

- A **base** holds one area of work, like Product or Sales.
- A **table** is a list inside a base, like Tasks or Projects. Tables are the tabs across the top.
- A **record** is one row in a table. Open it to see all its details, comments and history.
- A **view** is one way of looking at a table, like a kanban board or a calendar.

### Start from a template

On Home, open a template’s menu and choose **Use template**. You get your own base to change, and the template stays as it was. To start empty instead, use the **+** button on Home.`},
  {g:'Basics',id:'views',t:'Views',md:`Every view of a table shows the same records, so a change in one shows up in all of them.

- **Grid:** edit many records quickly, like a spreadsheet.
- **Kanban:** move cards between columns, such as To do and Done.
- **Calendar:** see what falls on each day.
- **Timeline:** see how work overlaps from start to finish.
- **Gallery:** browse records by their images.

To switch views or add one, open the views list at the left of the toolbar. Filters, sorting, grouping and colors are saved in the view, so everyone who opens it sees the same thing.`},
  {g:'Basics',id:'fields',t:'Fields and links',md:`Fields are a table’s columns. Add one with the **+** at the right end of a grid’s header, and choose its type: text, date, select, user, attachment and more.

### Connect two tables

Add a **Link to another record** field to connect tables, such as tasks to their project. Links work both ways: link a task to a project, and the project lists that task.

Once tables are linked, a **Lookup** shows a field from the linked records, a **Rollup** sums one up, like a total, and a **Count** counts them.`},
  {g:'Basics',id:'updates',t:'My tasks and Inbox',md:`Both are at the top of the views list.

- **My tasks** lists everything assigned to you, across every base.
- **Inbox** shows comments, @mentions and changes on the records you follow. You can follow or unfollow any record from its toolbar.`},
  {g:'Basics',id:'data',t:'Import and export',md:`**Bring data in:** copy rows from a spreadsheet, select a cell in a grid and paste. It fills down and to the right from that cell, replacing what’s there, and extra rows become new records.

**Take data out:** open a view’s menu and choose **Download CSV**. It includes the records and fields that view shows.`},
  {g:'Share',id:'copy',t:'Make your own Mable',md:`Open Mable on claude.ai, sign in and choose **Duplicate**. Your copy is private until you share it, and it keeps its own data.

If your copy says changes aren’t being saved, paste the message it shows into Claude.`},
  {g:'Share',id:'team',t:'Bring in your team',md:`Choose **Share** on your Mable’s page on claude.ai. People who should make changes need this access:

- **Team and Enterprise plans:** Contributor
- **Pro, Max and Ultra plans:** Editor, which also lets them change the app itself

Then assign work and @mention people by name.`},
  {g:'Share',id:'privacy',t:'Privacy',md:'If you make your Mable public, anyone signed in to Claude who has the link can read everything in it. Keep private work in a Mable you haven’t made public.'},
  {g:'Claude',id:'claude',t:'Work with Claude',md:()=>`Assign Claude a task, or @mention it in a comment. The work happens in the Claude app, so Mable doesn’t start Claude by itself. There are two ways to have it done.

### Set a scheduled task

Best if you hand Claude work often. Paste this into the Claude app once, and change “every hour” to suit you:

\`\`\`
${IB_PROMPTS.auto}
\`\`\`

### Just ask

Paste this into the Claude app whenever you want your assigned tasks done:

\`\`\`
${IB_PROMPTS.ask}
\`\`\``},
];
const helpText=s=>typeof s.md==='function'?s.md():s.md;
function helpMd(){
  return ['# Mable help','Mable is a project and task manager that runs as a Claude artifact.',
    ...HELP.flatMap(s=>['## '+s.t,helpText(s)])].join('\n\n')+'\n';
}
function helpBody(s){
  // blank lines only separate blocks in the source; the page spaces them with CSS
  return mdToHtml(helpText(s).replace(/\n{2,}/g,'\n')).replace(/<pre>/g,`<div class="doc-code"><button class="btn" data-a="code">${ic('copy')}<span>Copy</span></button><pre>`).replace(/<\/pre>/g,'</pre></div>');
}
// Closing it leaves you exactly where you were in the app
function showHelp(){
  const secs=HELP;
  const groups=[...new Set(secs.map(s=>s.g))];
  const m=openModal(`<header class="doc-top"><button class="doc-logo" data-a="x" aria-label="Back to Mable" title="Back to Mable">${lockupSVG()}</button><span class="doc-name">Help</span><span class="top-sp"></span><button class="btn ghost" data-a="x">${ic('x')}<span>Close</span></button></header>
<button class="doc-jump" data-a="jump" aria-label="Jump to a section"><span></span>${ic('chevron-down')}</button>
<div class="doc-in"><nav class="doc-nav" aria-label="Help sections">${groups.map(g=>`<div class="doc-g">${esc(g)}</div>${secs.filter(s=>s.g===g).map(s=>`<button data-go="${s.id}">${esc(s.t)}</button>`).join('')}`).join('')}</nav>
<div class="doc-main" tabindex="-1"><article class="doc-page"><div class="doc-h"><h1>Help</h1><button class="btn" data-a="copy">${ic('copy')}<span>Copy as Markdown</span></button></div>
${secs.map(s=>`<section data-s="${s.id}"><h2>${esc(s.t)}</h2><div class="rt">${helpBody(s)}</div></section>`).join('')}</article></div></div>`,{cls:'m-doc'});
  m.wrap.classList.add('doc-wrap');
  const main=$('.doc-main',m.el),all=[...main.querySelectorAll('[data-s]')];let cur='',hold=0;
  const mark=id=>{
    if(id===cur)return;cur=id;
    for(const b of m.el.querySelectorAll('[data-go]')){const on=b.dataset.go===id;b.classList.toggle('on',on);if(on){b.setAttribute('aria-current','true');b.scrollIntoView({block:'nearest'});}else b.removeAttribute('aria-current');}
    $('.doc-jump span',m.el).textContent=secs.find(s=>s.id===id)?.t||'';
  };
  // the section you're reading: the last one whose heading has passed the top, or the last of all at the very end
  const spy=()=>{
    if(Date.now()<hold)return;
    const top=main.getBoundingClientRect().top+96;let id=all[0]?.dataset.s;
    for(const s of all)if(s.getBoundingClientRect().top<=top)id=s.dataset.s;
    if(main.scrollTop>0&&main.scrollTop+main.clientHeight>=main.scrollHeight-2)id=all.at(-1)?.dataset.s;
    mark(id);
  };
  // the picked section stays marked while the page glides to it, even when it's too near the end to reach the top
  const goTo=id=>{
    const s=all.find(x=>x.dataset.s===id);if(!s)return;
    const glide=!matchMedia('(prefers-reduced-motion:reduce)').matches;hold=Date.now()+(glide?900:150);mark(id);
    main.scrollTo({top:id===secs[0].id?0:main.scrollTop+s.getBoundingClientRect().top-main.getBoundingClientRect().top-24,behavior:glide?'smooth':'auto'});
  };
  main.addEventListener('scroll',spy,{passive:true});
  mark(secs[0].id);
  main.focus({preventScroll:true});
  const copy=(text,box,said)=>{
    const stuck=()=>{const s=getSelection(),r=document.createRange();r.selectNodeContents(box);s.removeAllRanges();s.addRange(r);toast(`Selected: press ${MOD}C to copy`);};
    try{navigator.clipboard.writeText(text).then(()=>toast(said),stuck);}catch{stuck();}
  };
  m.el.addEventListener('click',e=>{
    const go=e.target.closest('[data-go]');if(go){goTo(go.dataset.go);return;}
    const b=e.target.closest('[data-a]'),a=b?.dataset.a;
    if(a==='x')closeModal(m);
    else if(a==='jump')togglePop(b,()=>openMenu(b,secs.map(s=>({label:s.t,checked:s.id===cur,fn:()=>goTo(s.id)}))));
    else if(a==='copy')copy(helpMd(),$('.doc-page',m.el),'Copied. Paste it into Claude.');
    else if(a==='code'){const p=b.parentNode.querySelector('pre');copy(p.textContent,p,'Copied');}
  });
}
