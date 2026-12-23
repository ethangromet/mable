const HOST='chatgpt',AGENT_ID='chatgpt',AGENT_NAME='ChatGPT',AGENT_PLACE='ChatGPT',AGENT_APP='ChatGPT';
const AGENT_COLOR='#000';
// Official standalone Blossom, OAI_OpenAI-Blossom_White.svg from https://openai.com/brand/
const AGENT_MARK=`<svg width="716" height="716" viewBox="0 0 716 716" fill="none" xmlns="http://www.w3.org/2000/svg">
<path d="M508.749 317.399C516.777 287.314 508.991 253.884 485.389 230.282C461.788 206.681 428.36 198.895 398.273 206.923C376.231 184.928 343.39 174.956 311.148 183.596C278.906 192.234 255.45 217.292 247.36 247.361C217.291 255.451 192.233 278.91 183.595 311.149C174.957 343.391 184.927 376.232 206.924 398.274C198.896 428.359 206.683 461.789 230.284 485.391C253.885 508.992 287.313 516.779 317.401 508.75C339.442 530.745 372.286 540.717 404.525 532.079C436.767 523.441 460.223 498.384 468.313 468.315C498.383 460.224 523.44 436.766 532.078 404.526C540.716 372.285 530.747 339.443 508.749 317.402V317.399ZM470.899 244.776C486.892 260.77 493.488 282.601 490.687 303.412L415.577 260.046C412.411 258.218 408.509 258.218 405.345 260.046L317.401 310.82V277.526C317.401 275.191 318.652 273.005 320.676 271.837L387.644 233.174C414.178 218.353 448.346 222.223 470.901 244.776H470.899ZM357.837 311.144L398.275 334.491V381.185L357.837 404.532L317.398 381.185V334.491L357.837 311.144ZM264.776 269.693C265.207 239.305 285.644 211.649 316.453 203.393C338.3 197.54 360.505 202.744 377.127 215.573L302.014 258.937C298.848 260.764 296.898 264.144 296.898 267.798V369.346L268.065 352.699C266.043 351.531 264.776 349.353 264.776 347.017V269.691V269.693ZM203.391 316.454C209.244 294.608 224.854 277.978 244.276 269.999V356.73C244.276 360.384 246.226 363.763 249.392 365.591L337.337 416.365L308.503 433.013C306.481 434.181 303.961 434.188 301.939 433.02L234.971 394.357C208.868 378.789 195.138 347.261 203.391 316.454ZM244.775 470.9C228.781 454.906 222.186 433.075 224.986 412.264L300.096 455.63C303.263 457.457 307.164 457.457 310.328 455.63L398.273 404.856V438.149C398.273 440.485 397.022 442.671 394.997 443.839L328.029 482.502C301.495 497.322 267.327 493.452 244.772 470.9H244.775ZM450.897 445.982C450.466 476.371 430.029 504.027 399.22 512.283C377.373 518.136 355.168 512.932 338.547 500.102L413.659 456.738C416.826 454.911 418.775 451.532 418.775 447.877V346.329L447.609 362.977C449.631 364.145 450.897 366.323 450.897 368.659V445.985V445.982ZM512.282 399.221C506.429 421.068 490.819 437.697 471.397 445.676V358.946C471.397 355.292 469.448 351.912 466.281 350.085L378.336 299.311L407.17 282.663C409.192 281.495 411.712 281.487 413.734 282.655L480.702 321.318C506.805 336.887 520.536 368.415 512.282 399.221Z" fill="white"/>
</svg>
`;
const IB_NOTES=[{id:'chatgpt-setup',at:'2026-12-21T00:00:00.000Z',title:'Work with ChatGPT',line:'Ask ChatGPT to build a project, update records or work through tasks'}];
const queuePrompt='Use the Mable Site plugin for '+location.origin+' to check the queue for ChatGPT assignments and @ChatGPT mentions. If empty, stop. For each request, do the work in Mable and post the result with answer_task. Ask me before deleting data or changing access.';
const IB_PROMPTS={
  auto:'Schedule this task to run every hour. '+queuePrompt,
  ask:queuePrompt
};
const HELP_BLURB='Mable is a project and task manager on ChatGPT Sites.';
const HELP_COPY='Copied. Paste it into ChatGPT.';
const HOST_HELP=[
  {g:'Share',id:'team',t:'Bring in your team',md:'Use Share in ChatGPT Sites to invite people. After their first visit, they appear under People in Mable. The owner can change a viewer to a contributor there. Site editing lets people change code and is separate from contributing to Mable.'},
  {g:'Share',id:'privacy',t:'Privacy',md:'Everyone admitted to this private Site can read all bases and attachments. Contributors can change shared data. Your inbox state is private. Revoke Site access through Share in ChatGPT.'},
  {g:'ChatGPT',id:'chatgpt',t:'Work with ChatGPT',md:()=>`Connect the Mable Site plugin in ChatGPT. Ask it to find records, build a project, change fields, organize views or manage attachments. You can work on any base without assigning a task first.

ChatGPT uses your Mable role. Viewers can read shared work and manage their own inbox. Contributors can create, edit and delete shared data. The owner can also change member roles. Site invitations stay in ChatGPT Sites.

To queue work for later, assign a task to ChatGPT or mention @ChatGPT in a comment. Open “Work with ChatGPT” in your Inbox to copy a prompt for an hourly check or a one-time check. For recurring checks, paste the prompt into ChatGPT and confirm the schedule there.

\`\`\`
${IB_PROMPTS.ask}
\`\`\`

ChatGPT and the Blossom logo are trademarks of OpenAI.`}
];
function noteHeroHTML(n){
  return `<div class="ibn-hero">${avatar(AGENT_ID,44)}<h2>${esc(n.title)}</h2><p>Connect the Mable Site plugin in ChatGPT. Assign a task to ChatGPT or mention @ChatGPT in a comment to add it to the queue. ChatGPT uses your Mable permissions.</p></div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">1</span><b>Set scheduled tasks</b><span class="ibn-chip c-blue">Preferred</span></div><p>Paste this into ChatGPT and confirm the schedule there. You can change “every hour” before sending.</p>${codeCard('auto',IB_PROMPTS.auto)}</div>
<div class="ibn-card"><div class="ibn-h"><span class="ibn-n">2</span><b>Just ask ChatGPT</b></div><p>Paste this into ChatGPT to work through the queue once.</p>${codeCard('ask',IB_PROMPTS.ask)}</div>`;
}
function jobQueuedHint(){return 'Ask ChatGPT to check your Mable queue with the Site plugin.';}
function commentHintText(){return 'Mention ChatGPT again to queue a follow-up.';}
function recordLinkRef(){return location.href;}
