// ===== Claude artifact host =====
const HOST='claude';
const AGENT_ID='claude';
const AGENT_NAME='Claude';
const AGENT_COLOR='#D97757';
const AGENT_PLACE='Claude';
const AGENT_APP='the Claude app';
const AGENT_MARK='<svg viewBox="0 0 24 24" fill="#fff"><path d="m4.7144 15.9555 4.7174-2.6471.079-.2307-.079-.1275h-.2307l-.7893-.0486-2.6956-.0729-2.3375-.0971-2.2646-.1214-.5707-.1215-.5343-.7042.0546-.3522.4797-.3218.686.0608 1.5179.1032 2.2767.1578 1.6514.0972 2.4468.255h.3886l.0546-.1579-.1336-.0971-.1032-.0972L6.973 9.8356l-2.55-1.6879-1.3356-.9714-.7225-.4918-.3643-.4614-.1578-1.0078.6557-.7225.8803.0607.2246.0607.8925.686 1.9064 1.4754 2.4893 1.8336.3643.3035.1457-.1032.0182-.0728-.164-.2733-1.3539-2.4467-1.445-2.4893-.6435-1.032-.17-.6194c-.0607-.255-.1032-.4674-.1032-.7285L6.287.1335 6.6997 0l.9957.1336.419.3642.6192 1.4147 1.0018 2.2282 1.5543 3.0296.4553.8985.2429.8318.091.255h.1579v-.1457l.1275-1.706.2368-2.0947.2307-2.6957.0789-.7589.3764-.9107.7468-.4918.5828.2793.4797.686-.0668.4433-.2853 1.8517-.5586 2.9021-.3643 1.9429h.2125l.2429-.2429.9835-1.3053 1.6514-2.0643.7286-.8196.85-.9046.5464-.4311h1.0321l.759 1.1293-.34 1.1657-1.0625 1.3478-.8804 1.1414-1.2628 1.7-.7893 1.36.0729.1093.1882-.0183 2.8535-.607 1.5421-.2794 1.8396-.3157.8318.3886.091.3946-.3278.8075-1.967.4857-2.3072.4614-3.4364.8136-.0425.0304.0486.0607 1.5482.1457.6618.0364h1.621l3.0175.2247.7892.522.4736.6376-.079.4857-1.2142.6193-1.6393-.3886-3.825-.9107-1.3113-.3279h-.1822v.1093l1.0929 1.0686 2.0035 1.8092 2.5075 2.3314.1275.5768-.3218.4554-.34-.0486-2.2039-1.6575-.85-.7468-1.9246-1.621h-.1275v.17l.4432.6496 2.3436 3.5214.1214 1.0807-.17.3521-.6071.2125-.6679-.1214-1.3721-1.9246L14.38 17.959l-1.1414-1.9428-.1397.079-.674 7.2552-.3156.3703-.7286.2793-.6071-.4614-.3218-.7468.3218-1.4753.3886-1.9246.3157-1.53.2853-1.9004.17-.6314-.0121-.0425-.1397.0182-1.4328 1.9672-2.1796 2.9446-1.7243 1.8456-.4128.164-.7164-.3704.0667-.6618.4008-.5889 2.386-3.0357 1.4389-1.882.929-1.0868-.0062-.1579h-.0546l-6.3385 4.1164-1.1293.1457-.4857-.4554.0608-.7467.2307-.2429 1.9064-1.3114Z"/></svg>';
const CLAUDE_ID=AGENT_ID;
const CLAUDE_MARK=AGENT_MARK;
let BOT_READY=true;
const IB_NOTES=[{id:'claude-setup',at:'2026-12-21T00:00:00.000Z',title:'Work with Claude',line:'Hand Claude tasks here, and it does them from the Claude app'}];
const IB_PROMPTS={
  ask:'Open my Mable artifact. Read agents/guide in its database and follow it, then do the tasks assigned to Claude.',
  auto:'Set up a scheduled task that runs every hour. Each run: open my Mable artifact and check jobs in its database. If none are queued or working, stop and reply "Nothing to do." Otherwise read agents/guide there and follow it.',
};
const HELP_BLURB='Mable is a project and task manager that runs as a Claude artifact.';
const HELP_COPY='Copied. Paste it into Claude.';
const HOST_HELP=[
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
function noteHeroHTML(n){
  return `<div class="ibn-hero">${avatar(AGENT_ID,44)}<h2>${esc(n.title)}</h2><p>Claude is a member of every base. Hand it tasks here, and it does them from the Claude app.</p></div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">1</span><b>Set scheduled tasks</b><span class="ibn-chip c-blue">Preferred</span></div><p>Paste this into the Claude app once. Change “every hour” to suit you.</p>${codeCard('auto',IB_PROMPTS.auto)}<p>Then assign Claude a task or @mention it. Claude does it on the next run.</p></div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">2</span><b>Just ask Claude</b></div><p>Paste this into the Claude app whenever you want your assigned tasks done.</p>${codeCard('ask',IB_PROMPTS.ask)}</div>`;
}
function jobQueuedHint(){return 'Ask Claude to work on your Mable tasks';}
function commentHintText(){return 'To continue, ask in the Claude app, or @mention Claude in a comment for a scheduled task to read.';}
function recordLinkRef(){return document.referrer&&/\/artifact\//.test(document.referrer)?document.referrer:location.href;}
