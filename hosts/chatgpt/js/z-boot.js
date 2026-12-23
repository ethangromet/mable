let siteRole;
function memberButton(){
  return `<button class="top-btn" data-act="members" title="People and permissions" aria-label="People and permissions">${ic('users')}</button>`;
}
async function showMembers(){
  const owner=siteRole==='owner';
  const m=openModal(`<div class="dlg site-members"><h3>People and permissions</h3>
    <p>Invite people through Share in ChatGPT Sites. They appear here after their first visit.</p>
    <div class="site-people">Loading…</div>
    <p>Viewers can read all bases. Contributors can also edit shared data. Remove access in ChatGPT Sites.</p>
    <div class="dlg-f"><button class="btn pri">Done</button></div></div>`,{cls:'m-md'});
  $('button',m.el).onclick=()=>closeModal(m);
  const list=$('.site-people',m.el);
  try{
    const {people}=await request('session');
    list.innerHTML=people.map(p=>{
      keepPerson(p);
      const control=owner&&p.role!=='owner'?`<select data-id="${esc(p.id)}" aria-label="Role for ${esc(p.name)}">
        <option value="viewer">Viewer</option><option value="contributor" ${p.role==='contributor'?'selected':''}>Contributor</option></select>`:
        `<span>${esc(p.role)}</span>`;
      return `<div>${avatar(p.id,26)}<strong>${esc(p.name)}${p.isMe?' (you)':''}</strong>${control}</div>`;
    }).join('');
    list.onchange=async e=>{
      const el=e.target;
      el.disabled=true;
      try{await request('role',{id:el.dataset.id,role:el.value});toast('Permissions updated');}
      catch{el.value=el.value==='viewer'?'contributor':'viewer';toast('Could not change permissions');}
      finally{el.disabled=false;}
    };
  }catch{list.textContent='Unable to load people. Reopen to try again.';}
}
async function boot(){
  try{
    const session=await request('session');
    siteRole=session.role;
    bindChrome();
    let last=Date.now();
    connectWeb(session,(batch,people)=>{
      if(batch.role!==siteRole){
        siteRole=batch.role;S.canWrite=siteRole!=='viewer';setSync();scheduleRender();
        toast(S.canWrite?'You can now edit shared data':'You now have read-only access');
      }
      if(Date.now()-last>15000){
        last=Date.now();
        request('directory').then(next=>{
          people.splice(0,people.length,...next);
          next.forEach(keepPerson);
        }).catch(()=>{});
      }
    });
    scheduleRender();
  }catch(e){
    if(e.code==='revoked'){
      banner('Sign in to open Mable. ');
      const link=document.createElement('a');link.href='/signin-with-chatgpt?return_to=%2F';link.target='_top';
      link.textContent='Sign in with ChatGPT';$('#banner').append(link);
    }else banner('Cannot reach Mable. Check your connection and reload.');
  }
}
boot();
