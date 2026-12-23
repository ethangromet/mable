async function boot(){
  try{
    const session=await request('session');
    bindChrome();
    connectGrok(session);
    scheduleRender();
  }catch(e){
    banner(e.code==='revoked'?'Open Mable from Grok Build to continue.':'Cannot reach Mable. Check your connection and reload.');
  }
}
boot();
