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
  // use() gives null when a visitor isn't signed in or the page never declared the capability (startPreview asks who is looking), and throws when the database can't be reached
  let DB_OFF=false;try{DB=await api.use('db');DB_OFF=!DB;}catch(e){console.warn('db unavailable',e);DB=null;}
  try{USER=await api.use('user');}catch{USER=null;}
  try{ASSETS=await api.use('assets');}catch{ASSETS=null;}
  try{DL=await api.use('downloads');}catch{DL=null;}
  dockIcon();
  try{ME=USER?(await USER.id())||null:null;}catch{ME=null;}
  try{if(USER&&typeof USER.can==='function'){const ok=await USER.can('data.write');CAN_KNOWN=ok===true||ok===false;if(ok===false)S.canWrite=false;}}catch{}
  if(DB)startDb();
  else if(DB_OFF)startPreview();
  else startLocal('This base can’t reach its database right now, so you’re looking at sample data and changes are not saved.');
}
boot();
