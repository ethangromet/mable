// ===== Global keys and paste =====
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
  if(e.key==='?'&&!typing&&!MODALS.length&&!POP){showKeys();return;}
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
