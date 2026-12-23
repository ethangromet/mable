const HOST='chatgpt',AGENT_ID='chatgpt',AGENT_NAME='ChatGPT',AGENT_PLACE='ChatGPT',AGENT_APP='ChatGPT';
const AGENT_COLOR='#087d68';
const AGENT_MARK='<svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linejoin="round"><path d="M12 2Q12 12 22 12Q12 12 12 22Q12 12 2 12Q12 12 12 2Z"/></svg>';
const IB_NOTES=[{id:'chatgpt-setup',at:'2026-12-21T00:00:00.000Z',title:'Work with ChatGPT',line:'Assign a task and bring the answer back as a comment'}];
const IB_PROMPTS={
  ask:'Use the Mable Site plugin for '+location.origin+' to list queued tasks. Ask which to work on, then post your result as a comment on that task.',
  auto:'Use the Mable Site plugin to review queued tasks and summarize what needs my attention.'
};
const HELP_BLURB='Mable is a project and task manager on ChatGPT Sites.';
const HELP_COPY='Copied. Paste it into ChatGPT.';
const HOST_HELP=[
  {g:'Share',id:'team',t:'Bring in your team',md:'Use Share in ChatGPT Sites to invite people. After their first visit, they appear under People in Mable. The owner can change a viewer to a contributor there. Site editing lets people change code and is separate from contributing to Mable.'},
  {g:'Share',id:'privacy',t:'Privacy',md:'Everyone admitted to this private Site can read all bases and attachments. Contributors can change shared data. Your inbox state is private. Revoke Site access through Share in ChatGPT.'},
  {g:'ChatGPT',id:'chatgpt',t:'Work with ChatGPT',md:()=>`Assign ChatGPT a task or mention it in a comment. Open ChatGPT with this Site’s plugin connected and ask it to check the queue. Assigning a task alone does not run a model. Contributors can post results through the plugin.

\`\`\`
${IB_PROMPTS.ask}
\`\`\``}
];
function noteHeroHTML(n){
  return `<div class="ibn-hero">${avatar(AGENT_ID,44)}<h2>${esc(n.title)}</h2><p>Assign ChatGPT a task or mention it in a comment. Then use the Mable plugin in ChatGPT to work through your queue.</p></div>
<div class="ibn-card"><b>Ask ChatGPT</b><p>With the Site plugin connected, paste this prompt into ChatGPT.</p>${codeCard('ask',IB_PROMPTS.ask)}</div>`;
}
function jobQueuedHint(){return 'Ask ChatGPT to check your Mable queue with the Site plugin.';}
function commentHintText(){return 'Mention ChatGPT again to queue a follow-up.';}
function recordLinkRef(){return location.href;}
