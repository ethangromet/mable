// ===== Global keys, paste, boot =====
document.addEventListener('keydown',e=>{
  const tg=e.target;const typing=!!tg.matches?.('input,textarea,select,[contenteditable="true"]');
  const mod=e.metaKey||e.ctrlKey;const k=e.key.length===1?e.key.toLowerCase():e.key;
  if(e.key==='Escape'){
    if(tg.matches?.('.g-ed'))return;
    if(POP){e.preventDefault();closePop();return;}
    if(MODALS.length){e.preventDefault();closeModal();return;}
    if(typing){tg.blur();return;}
    if(U.sel.size){U.sel.clear();scheduleRender();return;}
  }
  if(mod&&!e.altKey&&k==='z'&&!typing&&!POP){e.preventDefault();e.shiftKey?redo():undo();return;}
  if(mod&&!e.altKey&&k==='y'&&!typing&&!POP){e.preventDefault();redo();return;}
  if(mod&&!e.altKey&&k==='f'&&!MODALS.length&&curView()&&curView().type!=='form'){e.preventDefault();$('.search')?.classList.add('open');$('#search-in')?.focus();return;}
  if(e.key==='?'&&!typing&&!MODALS.length&&!POP){showHelp();return;}
  if(MODALS.length||POP||typing)return;
  if(curView()?.type==='grid'&&gridKey(e))e.preventDefault();
});
// clicking anywhere outside the grid (sidebar, toolbar, empty space) deselects the active cell
document.addEventListener('pointerdown',e=>{
  if(!U.active)return;
  // composedPath is fixed at dispatch, so it still holds the grid even if the grid repainted and detached the target
  if(e.composedPath().some(n=>n.matches?.('.g-sc,#layer,#layer-modal,.g-ed')))return;
  if(G.ed)commitEditor(true);clearActive();
});
document.addEventListener('paste',e=>{
  const tg=e.target;if(tg.matches?.('input,textarea,[contenteditable="true"]')||MODALS.length||POP)return;
  if(curView()?.type!=='grid'||!U.active)return;
  const text=e.clipboardData?.getData('text/plain');if(text==null||text==='')return;
  e.preventDefault();pasteGrid(text);
});
async function boot(){
  bindChrome();
  scheduleRender();
  const api=window.claude;
  if(!api||typeof api.use!=='function'){startLocal('Preview: changes are not saved. Open this page as a Claude artifact to save them.');return;}
  // use() gives null when the page never declared the capability, and throws when the database can't be reached
  let DB_OFF=false;try{DB=await api.use('db');DB_OFF=!DB;}catch(e){console.warn('db unavailable',e);DB=null;}
  try{USER=await api.use('user');}catch{USER=null;}
  try{ASSETS=await api.use('assets');}catch{ASSETS=null;}
  try{DL=await api.use('downloads');}catch{DL=null;}
  try{ME=USER?(await USER.id())||null:null;}catch{ME=null;}
  try{if(USER&&typeof USER.can==='function'){const ok=await USER.can('data.write');if(ok===false)S.canWrite=false;}}catch{}
  if(DB)startDb();
  else startLocal(DB_OFF?'This copy of Mable doesn’t have its database turned on yet, so changes are not saved. Ask Claude: “Turn on the db, assets, downloads and user capabilities for my Mable artifact.”':'This base can’t reach its database right now, so you’re looking at sample data and changes are not saved.');
}
boot();
