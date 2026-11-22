// cosmic-reliability.js — fetch wrapper with retry, timeout, and offline queue
(function(){
  const QUEUE_KEY='cosmicReliabilityQueueV1';
  function loadQueue(){try{return JSON.parse(localStorage.getItem(QUEUE_KEY)||'[]')}catch{return[]}}
  function saveQueue(q){try{localStorage.setItem(QUEUE_KEY,JSON.stringify(q.slice(-50)))}catch{}}
  async function sleep(ms){return new Promise(r=>setTimeout(r,ms))}
  async function resilientFetch(url,opts={},cfg={}){
    const retries=cfg.retries??2, timeout=cfg.timeout??15000;
    let lastErr;
    for(let i=0;i<=retries;i++){
      const ctrl=new AbortController();
      const t=setTimeout(()=>ctrl.abort(),timeout);
      try{
        const r=await fetch(url,{...opts,signal:ctrl.signal});
        clearTimeout(t);
        if(r.ok||r.status<500) return r;
        lastErr=new Error('HTTP '+r.status);
      }catch(e){clearTimeout(t);lastErr=e}
      if(i<retries) await sleep(300*Math.pow(2,i));
    }
    // offline queue for POST/PUT mutations
    if((opts.method||'GET').toUpperCase()!=='GET' && !navigator.onLine){
      const q=loadQueue();q.push({url,opts,ts:Date.now()});saveQueue(q);
    }
    throw lastErr||new Error('request-failed');
  }
  async function flushQueue(){
    if(!navigator.onLine) return;
    const q=loadQueue(); const remaining=[];
    for(const item of q){
      try{ await fetch(item.url,item.opts) }catch{ remaining.push(item) }
    }
    saveQueue(remaining);
  }
  window.addEventListener('online',flushQueue);
  window.cosmicReliability={fetch:resilientFetch,flushQueue,queueSize:()=>loadQueue().length};
})();
