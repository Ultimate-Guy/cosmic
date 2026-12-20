(() => {
  'use strict';
  if (window.CosmicOfflineReports) return;
  const prefix='cosmicOfflineReportV1:';
  const account=()=>{
    try { return JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'{}')||{}; }
    catch (_) { return {}; }
  };
  const userKey=value=>String(value||'').trim().toLowerCase();
  function pending(username){
    const rows=[];
    for(let i=0;i<localStorage.length;i++){
      const key=localStorage.key(i);
      if(!key?.startsWith(prefix))continue;
      try {
        const row=JSON.parse(localStorage.getItem(key));
        if(row?.username===username&&row.id&&row.game)rows.push({key,row});
      }catch (_){}
    }
    return rows.sort((a,b)=>a.row.createdAt-b.row.createdAt);
  }
  let sending, retry;
  function flush(){
    if(navigator.onLine===false)return Promise.resolve();
    if(sending)return sending;
    const run=async()=>{
      const {username}=account();
      const owner=userKey(username);
      if(!owner)return;
      for(const {key,row} of pending(owner)){
        const current=account();
        const token=current.account_token||current.accountToken;
        if(!token||userKey(current.username)!==owner||navigator.onLine===false)break;
        const api=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev':location.origin;
        const response=await fetch(api+'/api/community/reviews',{method:'POST',cache:'no-store',
          signal:AbortSignal.timeout(12000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
          body:JSON.stringify({username:current.username,game:row.game,rating:row.rating,result:row.result,text:row.text,offline_report_id:row.id})});
        if(!response.ok||!(await response.json()).ok)break;
        if(JSON.parse(localStorage.getItem(key)||'null')?.id===row.id)localStorage.removeItem(key);
        document.dispatchEvent(new CustomEvent('cosmic-offline-report-sent',{detail:{id:row.id}}));
      }
    };
    sending=(navigator.locks?.request('cosmic-offline-reports',run)||run()).catch(()=>{}).finally(()=>{
      sending=null;
      clearTimeout(retry);
      try { if(navigator.onLine!==false&&pending(userKey(account().username)).length)retry=setTimeout(flush,60000); }
      catch (_) {}
    });
    return sending;
  }
  function open(pack, container=document.body){
    if(!pack?.name||!/[a-z0-9]/i.test(pack.name))return;
    const prior=document.getElementById('cosmic-offline-report');
    if(prior?.open)return;
    prior?.remove();
    const dialog=document.createElement('dialog');
    dialog.id='cosmic-offline-report';
    dialog.setAttribute('aria-labelledby','cosmic-offline-report-title');
    dialog.style.cssText='width:min(440px,90vw);border:1px solid #2dccff;border-radius:14px;padding:18px;background:#091622;color:#eef8ff;font:14px system-ui';
    dialog.innerHTML=`<form><h2 id="cosmic-offline-report-title" style="margin-top:0">Report this game</h2><p data-report-name></p>
      <p>Report an issue with this offline pack. If you are disconnected, Cosmic will send it when you are back online and signed into the same account.</p>
      <label>How did it run? <select name="result"><option value="broken">Broken</option><option value="partial">Partly works</option><option value="worked">Works</option></select></label>
      <label>Rating <select name="rating"><option value="1">1 / 5</option><option value="2">2 / 5</option><option value="3">3 / 5</option><option value="4">4 / 5</option><option value="5">5 / 5</option></select></label>
      <label style="display:block;margin-top:12px">Describe the issue<textarea name="text" rows="4" maxlength="900" required style="display:block;width:100%;box-sizing:border-box"></textarea></label>
      <p role="status" data-report-status></p><button type="submit">Submit report</button> <button type="button" data-close-report>Close</button></form>`;
    const game=String(pack.name).trim().slice(0,100);
    dialog.querySelector('[data-report-name]').textContent=game;
    const form=dialog.querySelector('form');
    const status=dialog.querySelector('[data-report-status]');
    const send=form.querySelector('[type="submit"]');
    dialog.querySelector('[data-close-report]').onclick=()=>dialog.close();
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    form.addEventListener('submit',event=>{
      event.preventDefault();
      const username=userKey(account().username);
      if(!username||!(account().account_token||account().accountToken)){status.textContent='Sign in to a Cosmic account before saving a report.';return;}
      const data=new FormData(form), text=String(data.get('text')||'').trim();
      if(!text){status.textContent='Describe the issue before submitting.';return;}
      const id=crypto.randomUUID();
      const key=prefix+id;
      const note='[Offline pack'+(pack.packVersion?' v'+Number(pack.packVersion):'')+'] ';
      try{localStorage.setItem(key,JSON.stringify({id,username,game,result:data.get('result'),rating:Number(data.get('rating')),text:note+text,createdAt:Date.now()}));}
      catch(_){status.textContent='Could not save the report. Check your browser storage and try again.';return;}
      send.disabled=true;
      status.textContent='Report saved on this device. Cosmic will send it when connected.';
      const sent=event=>{if(event.detail?.id===id)status.textContent='Report sent for moderator review.';};
      document.addEventListener('cosmic-offline-report-sent',sent);
      dialog.addEventListener('close',()=>document.removeEventListener('cosmic-offline-report-sent',sent),{once:true});
      void flush();
    });
    container.appendChild(dialog);
    dialog.showModal();
  }
  window.CosmicOfflineReports={open,flush};
  window.addEventListener('online',flush);
  window.addEventListener('cosmic-account-authenticated',flush);
  window.addEventListener('storage',event=>{if(event.key==='cosmicCloudAccountV1')void flush();});
  void flush();
})();
