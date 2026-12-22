// ===== Global keys, paste, boot =====
document.addEventListener('keydown',e=>{
  const tg=e.target;const typing=!!tg.matches?.('input,textarea,select,[contenteditable="true"]');
  const mod=e.metaKey||e.ctrlKey;const k=e.key.length===1?e.key.toLowerCase():e.key;
  if(e.key==='Escape'){
    if(tg.closest?.('.g-ed'))return;
    if(POP){e.preventDefault();closePop();return;}
    if(MODALS.length){e.preventDefault();closeModal();return;}
    if(typing){tg.blur();return;}
    if(U.sel.size){U.sel.clear();scheduleRender();return;}
  }
  // ⌘K works from anywhere, even while typing, and closes the palette again
  if(mod&&!e.altKey&&!e.shiftKey&&k==='k'&&(CMD.m||!MODALS.length||MODALS.at(-1)===R.m)){e.preventDefault();openPalette();return;}
  if(mod&&!e.altKey&&k==='z'&&!typing&&!POP){e.preventDefault();e.shiftKey?redo():undo();return;}
  if(mod&&!e.altKey&&k==='y'&&!typing&&!POP){e.preventDefault();redo();return;}
  if(mod&&!e.altKey&&k==='f'&&!MODALS.length&&!U.mw&&curView()){e.preventDefault();$('.search')?.classList.add('open');$('#search-in')?.focus();return;}
  if(e.key==='?'&&!typing&&!MODALS.length&&!POP){showHelp();return;}
  // an open record steps to the previous / next one with the arrow keys (or j / k), wherever focus is, unless you're typing
  // (the record panel's own handler already took the key when focus was inside it)
  if(!e.defaultPrevented&&!typing&&!POP&&!mod&&!e.altKey&&R.m&&MODALS.at(-1)===R.m){
    // Space opens a record from the views, so it closes it too (a focused button, link card or picker keeps its own Space)
    if(e.key===' '&&!(R.m.el.contains(tg)&&tg.closest('button,a,[role=button],[tabindex],.rf-box,.lcard'))){e.preventDefault();closeModal(R.m);return;}
    const dir=e.key==='ArrowDown'||e.key==='j'?'next':e.key==='ArrowUp'||e.key==='k'?'prev':null;
    if(dir){e.preventDefault();const b=$(`[data-act=rec-${dir}]`,R.m.el);if(b&&!b.disabled)b.click();return;}
  }
  if(MODALS.length||POP||typing)return;
  if((e.key===' '||e.key==='Enter')&&!mod&&!e.altKey&&!e.shiftKey&&U.mw!=='inbox'){
    const el=hoverRow(),ctl=tg.closest?.('button,a,select,[role=button]');
    if(el&&!(ctl&&!ctl.dataset.r)&&!(e.key==='Enter'&&el.matches('.g-row'))&&openRow(el)){e.preventDefault();return;}
  }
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
// the icon of the desktop app people can install this page as; does nothing in a browser
async function dockIcon(){
  try{
    const dock=(await window.claude.use('desktop'))?.app?.dock;if(!dock)return;
    const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');
    g.scale(.5,.5);g.fillStyle='#1D1F26';g.beginPath();g.roundRect(100,100,824,824,185);g.fill();
    g.translate(100,100);g.scale(43.3684,43.3684);g.fillStyle='#fff';
    g.beginPath();g.roundRect(3,8.127,8.325,3.874,1.937);g.roundRect(3,2.906,12.341,3.874,1.937);g.fill();
    await dock.setIcon(c.toDataURL('image/png'));
  }catch(e){console.warn('dock icon',e);}
}
async function boot(){
  bindChrome();
  scheduleRender();
  const api=window.claude;
  if(!api||typeof api.use!=='function'){startLocal('Preview: changes are not saved. Open this page as a Claude artifact to save them.');return;}
  // use() gives null when a visitor isn't signed in or the page never declared the capability (it can't tell which), and throws when the database can't be reached
  let DB_OFF=false;try{DB=await api.use('db');DB_OFF=!DB;}catch(e){console.warn('db unavailable',e);DB=null;}
  try{USER=await api.use('user');}catch{USER=null;}
  try{ASSETS=await api.use('assets');}catch{ASSETS=null;}
  try{DL=await api.use('downloads');}catch{DL=null;}
  dockIcon();
  try{ME=USER?(await USER.id())||null:null;}catch{ME=null;}
  try{if(USER&&typeof USER.can==='function'){const ok=await USER.can('data.write');CAN_KNOWN=ok===true||ok===false;if(ok===false)S.canWrite=false;}}catch{}
  if(DB)startDb();
  else startLocal(DB_OFF?'This is a preview, so changes aren’t saved. Sign in and choose Duplicate to make your own. Already yours? Ask Claude: “Turn on the db, assets, downloads and user capabilities for my Mable artifact.”':'This base can’t reach its database right now, so you’re looking at sample data and changes are not saved.');
}
boot();
