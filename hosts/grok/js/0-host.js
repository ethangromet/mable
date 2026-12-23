// ===== Grok Bot App host =====
const HOST='grok';
const AGENT_ID='grok';
const AGENT_NAME='Grok';
const AGENT_COLOR='#17191e';
const AGENT_PLACE='Grok';
const AGENT_APP='Grok Bot';
const AGENT_MARK='<svg viewBox="0 0 1024 1024" aria-hidden="true"><path fill="#fff" d="M395.479 633.828 735.91 381.105c16.689-12.39 40.544-7.557 48.496 11.687 41.854 101.493 23.155 223.461-60.118 307.204s-199.137 102.108-305.041 60.281l-115.691 53.866c165.934 114.059 367.431 85.852 493.345-40.861 99.875-100.439 130.807-237.345 101.884-360.806l.262.263C857.105 231.37 909.358 158.874 1016.4 10.633c2.53-3.515 5.07-7.03 7.6-10.633L883.144 141.651v-.439L395.392 633.916m-70.166 61.335c-119.098-114.411-98.564-291.475 3.059-393.583 75.146-75.571 198.264-106.414 305.741-61.072l115.428-53.602c-20.797-15.114-47.447-31.371-78.03-42.794-138.234-57.206-303.731-28.735-416.101 84.182-108.089 108.699-142.079 275.833-83.71 418.451 43.603 106.59-27.874 181.985-99.874 258.083C46.224 931.893 20.622 958.87 0 987.429l325.139-292.09"/></svg>';
const GROK_ID=AGENT_ID;
const GROK_MARK=AGENT_MARK;
let BOT_READY=false;
const IB_NOTES=[{id:'grok-setup',at:'2026-12-21T00:00:00.000Z',title:'Work with Grok',line:'Hand Grok tasks here, and it does them from Grok Bot'}];
const botRequest='Send the configured Grok Build app key in x-cursor-app-token and Mable bot key in x-mable-key only to this app. GET '+location.origin+'/api/agents/guide and follow it for queued Mable tasks. Never print keys.';
const IB_PROMPTS={
  ask:botRequest,
  auto:'Set up a routine every hour to check jobs at '+location.origin+'/api/jobs with the same headers. Stop if empty. Otherwise '+botRequest,
};
const HELP_BLURB='Mable is a project and task manager that runs as a Grok Bot App.';
const HELP_COPY='Copied. Paste it into Grok.';
const HOST_HELP=[
  {g:'Share',id:'copy',t:'Make your own Mable',md:'Ask Grok Bot to set up Mable for you from this repository. Follow the repository setup instructions.'},
  {g:'Share',id:'team',t:'Bring in your team',md:'Invite teammates through Access in the Grok Build Apps dashboard. Signed-in Grok Build users are identified automatically and can change shared data. Inbox state stays private to each account. Only give app Editor access to trusted developers.'},
  {g:'Share',id:'privacy',t:'Privacy',md:'Every signed-in Mable user can read every base in this copy. Keep the app private. Inbox state is private to each account.'},
  {g:'Grok',id:'grok',t:'Work with Grok',md:()=>`Assign Grok a task, or @mention it in a comment. Signed-in Grok Build users are identified automatically. Grok Bot uses the app bot key with full access to read, create, update, and delete workspace data. The work happens in Grok Bot, so Mable doesn’t start Grok by itself. There are two ways to have it done.

### Set a scheduled task

Best if you hand Grok work often. Paste this into Grok Bot once, and change “every hour” to suit you:

\`\`\`
${IB_PROMPTS.auto}
\`\`\`

### Just ask

Paste this into Grok Bot whenever you want your assigned tasks done:

\`\`\`
${IB_PROMPTS.ask}
\`\`\``},
];
function noteHeroHTML(n){
  return `<div class="ibn-hero">${avatar(AGENT_ID,44)}<h2>${esc(n.title)}</h2><p>${BOT_READY?'Assign Grok a task or mention it in a comment, then ask Grok Bot to run it. Signed-in teammates are identified automatically.':'Grok Bot access is waiting on the app bot key. Assign Grok a task or mention it in a comment; queued work stays until that key is set.'}</p></div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">1</span><b>Set scheduled tasks</b><span class="ibn-chip c-blue">Preferred</span></div><p>Paste this into Grok Bot once. Change “every hour” to suit you.</p>${codeCard('auto',IB_PROMPTS.auto)}<p>Then assign Grok a task or @mention it. Grok does it on the next run.</p></div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">2</span><b>Just ask Grok</b></div><p>Paste this into Grok Bot whenever you want your assigned tasks done.</p>${codeCard('ask',IB_PROMPTS.ask)}</div>`;
}
function jobQueuedHint(){return BOT_READY?'Ask Grok Bot to work on your Mable tasks':'Queued until the owner configures Grok Bot access';}
function commentHintText(){return 'To continue, ask in Grok Bot, or @mention Grok in a comment for a scheduled task to read.';}
function recordLinkRef(){return location.href;}
