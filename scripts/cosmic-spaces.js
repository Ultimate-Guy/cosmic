(() => {
'use strict';
if(window.__COSMIC_SPACES__)return;window.__COSMIC_SPACES__=true;
const COSMIC_SPACES_FEATURE_API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features':'/api/cosmic-features';
const COSMIC_SPACES_ROOT=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
function readGuideCompanionAccount(){
 try{
  const cloud=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null');
  if(cloud&&cloud.username&&(cloud.account_token||cloud.accountToken))return {username:String(cloud.username),account_token:String(cloud.account_token||cloud.accountToken)};
 }catch(_){}
 try{
  const username=String(localStorage.getItem('cosmicCurrentUserV1')||'').trim();
  const accounts=JSON.parse(localStorage.getItem('cosmicAccountsV1')||'{}');
  const saved=accounts[username.toLowerCase()]||{};
  const token=saved.accountToken||saved.account_token||saved.token;
  if(username&&token)return {username:saved.username||username,account_token:String(token)};
 }catch(_){}
 return null;
}

const css=document.createElement('style');css.textContent=`
#cosmic-spaces{position:fixed;inset:0;z-index:2147483000;background:rgba(2,7,12,.96);display:none;color:#eefaff;font:14px system-ui,sans-serif;overflow:hidden}
#cosmic-spaces.show{display:block}.cs-top{height:46px;display:flex;align-items:center;gap:8px;padding:0 10px;border-bottom:1px solid #163545;background:#06131c;position:relative;z-index:20}
.cs-title{font-weight:900;color:#62dcff;margin-right:auto}.cs-btn{border:1px solid #22566b;background:#091e2a;color:#bceeff;border-radius:8px;padding:6px 9px;cursor:pointer}.cs-btn:hover{background:#0d2a39;color:#fff}.cs-dock{position:absolute;left:0;right:0;bottom:0;height:48px;display:flex;gap:6px;padding:6px 9px;background:#06131c;border-top:1px solid #163545;overflow:auto;z-index:20}.cs-win{position:absolute;border:1px solid #2dccff;border-radius:10px;background:#02090f;box-shadow:0 18px 50px #000;overflow:hidden;resize:both;min-width:220px;min-height:140px}.cs-win.active{box-shadow:0 20px 70px rgba(45,204,255,.25),0 18px 50px #000}.cs-head{height:34px;display:flex;align-items:center;padding:0 7px;background:#081b25;cursor:move;touch-action:none;user-select:none}.cs-name{font-weight:800;font-size:12px;margin-right:auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.cs-frame{width:100%;height:calc(100% - 34px);border:0;background:#000}.cs-hint{font-size:11px;color:#76909a;margin-right:8px}
@media(max-width:600px){#cosmic-spaces .cs-win{min-width:220px}.cs-hint{display:none}}
`;document.head.appendChild(css);

function applyPendingWorkspace(){
 let pending=null;
 try{pending=JSON.parse(localStorage.getItem('cosmicSpacesWorkspacePendingV1')||'null')}catch(_){}
 if(!pending||!pending.layout||!Array.isArray(pending.layout.items)||pending.layout.items.length>12)return false;
 let applied=0;
 for(const item of pending.layout.items){
  if(!item||typeof item!=='object')continue;
  let url;
  try{
   url=new URL(String(item.url||''),location.origin);
   if(!['http:','https:'].includes(url.protocol)||url.username||url.password)continue;
  }catch(_){continue;}
  const id=String(item.id||'').slice(0,100);
  const name=String(item.name||'Cosmic Surface').slice(0,80);
  if(!id||!name)continue;
  const opened=CosmicRuntime.open({id,name,type:String(item.type||'external').slice(0,40),url:url.href});
  if(!opened)continue;
  CosmicRuntime.update(opened,{x:Number(item.x)||0,y:Number(item.y)||46,w:Number(item.w)||720,h:Number(item.h)||480,minimized:!!item.minimized});
  if(item.minimized)CosmicRuntime.minimize(opened,true);
  applied++;
 }
 const active=String(pending.layout.active||'').slice(0,100);
 if(active)CosmicRuntime.activate(active);
 try{localStorage.removeItem('cosmicSpacesWorkspacePendingV1')}catch(_){}
 return applied>0;
}
function boot(){
 let root=document.getElementById('cosmic-spaces');
 if(!root){root=document.createElement('div');root.id='cosmic-spaces';document.body.appendChild(root)}
 const applied=applyPendingWorkspace();
 if(applied)root.classList.add('show');
 render();
}
function persistBounds(id,w){CosmicRuntime.update(id,{x:parseInt(w.style.left)||0,y:parseInt(w.style.top)||46,w:w.offsetWidth,h:w.offsetHeight})}
function loadVisibleFrames(){
 const root=document.getElementById('cosmic-spaces');
 if(!root||!root.classList.contains('show'))return;
 root.querySelectorAll('iframe.cs-frame[data-cosmic-src]').forEach(frame=>{
  if(frame.dataset.cosmicLoaded==='1')return;
  const url=frame.dataset.cosmicSrc;
  if(!url)return;
  frame.dataset.cosmicLoaded='1';
  frame.src=url;
 });
}
function render(){
 const root=document.getElementById('cosmic-spaces'),s=CosmicRuntime.save();
 root.innerHTML='<div class="cs-top"><span class="cs-title">Cosmic Spaces</span><span class="cs-hint">Drag, resize, minimize, or switch surfaces</span><button class="cs-btn" id="cs-close">Close</button></div>';
 s.items.filter(x=>!x.minimized).forEach(x=>{
  const w=document.createElement('section');w.className='cs-win'+(s.active===x.id?' active':'');w.dataset.id=x.id;
  w.style.left=x.x+'px';w.style.top=x.y+'px';w.style.width=x.w+'px';w.style.height=x.h+'px';
  w.innerHTML='<div class="cs-head"><span class="cs-name"></span><button class="cs-btn" data-min aria-label="Minimize">—</button><button class="cs-btn" data-close aria-label="Close">×</button></div><iframe class="cs-frame" allow="fullscreen"></iframe>';
  w.querySelector('.cs-name').textContent=x.name;
  const frame=w.querySelector('.cs-frame');frame.dataset.cosmicSrc=x.url;
  const focus=()=>{CosmicRuntime.activate(x.id);root.querySelectorAll('.cs-win').forEach(el=>el.classList.remove('active'));w.classList.add('active')};
  w.addEventListener('pointerdown',focus,{passive:true});
  w.querySelector('[data-close]').onclick=()=>{CosmicRuntime.close(x.id);render()};
  w.querySelector('[data-min]').onclick=e=>{e.stopPropagation();CosmicRuntime.minimize(x.id,true);render()};
  let dragging=false,sx=0,sy=0,ox=0,oy=0;
  const head=w.querySelector('.cs-head');
  head.onpointerdown=e=>{
    if(e.target.closest('button'))return;
    focus();dragging=true;sx=e.clientX;sy=e.clientY;ox=parseInt(w.style.left)||0;oy=parseInt(w.style.top)||46;
    try{head.setPointerCapture(e.pointerId)}catch(_){}
  };
  head.onpointermove=e=>{
    if(!dragging)return;
    const maxX=Math.max(0,(innerWidth||1280)-w.offsetWidth);
    const maxY=Math.max(46,(innerHeight||720)-w.offsetHeight-48);
    w.style.left=Math.max(0,Math.min(maxX,ox+e.clientX-sx))+'px';
    w.style.top=Math.max(46,Math.min(maxY,oy+e.clientY-sy))+'px';
  };
  const finishDrag=()=>{if(!dragging)return;dragging=false;persistBounds(x.id,w)};
  head.onpointerup=finishDrag;head.onpointercancel=finishDrag;
  if(window.ResizeObserver){const ro=new ResizeObserver(()=>{if(document.body.contains(w))persistBounds(x.id,w)});ro.observe(w);w._cosmicResizeObserver=ro}
  w.querySelector('.cs-frame').addEventListener('load',focus,{once:true});
  root.appendChild(w);
 });
 const dock=document.createElement('div');dock.className='cs-dock';
 s.items.forEach(x=>{const b=document.createElement('button');b.className='cs-btn';b.textContent=(x.minimized?'↗ ':'')+x.name;b.title=x.minimized?'Restore '+x.name:'Focus '+x.name;b.onclick=()=>{CosmicRuntime.activate(x.id);render()};dock.appendChild(b)});
 root.appendChild(dock);
 loadVisibleFrames();
 root.querySelector('#cs-close').onclick=()=>root.classList.remove('show');
}
window.CosmicSpaces={
  open:x=>{CosmicRuntime.open(x);const root=document.getElementById('cosmic-spaces');root?.classList.add('show');render()},
  show:()=>{const root=document.getElementById('cosmic-spaces');if(!root)return;root.classList.add('show');loadVisibleFrames()},
  hide:()=>document.getElementById('cosmic-spaces')?.classList.remove('show'),
  
  // Play With Guide - opens game and guide side-by-side
  async playWithGuide(guideId){
    try{
      const account=readGuideCompanionAccount();
      if(!account)throw new Error('Sign in to use Guide Companion.');
      const response=await fetch(COSMIC_SPACES_FEATURE_API,{
        method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',
        body:JSON.stringify({action:'guide_companion_launch',guide_id:String(guideId||''),...account})
      });
      const data=await response.json().catch(()=>({ok:false,error:'invalid-response'}));
      if(!response.ok||!data.ok)throw new Error(data.error||'Guide launch could not be verified.');
      const base=location.origin+COSMIC_SPACES_ROOT;
      const resolveUrl=value=>/^https?:\/\//i.test(String(value||''))?String(value):new URL(String(value||'').replace(/^\/+/,''),base).href;
      const gameUrl=resolveUrl(data.game_url);
      const guideUrl=resolveUrl(data.guide_url);
      const gameWindowId=CosmicRuntime.open({id:'game-'+crypto.randomUUID(),name:data.game_name||'Cosmic Game',type:'game',url:gameUrl});
      const guideWindowId=CosmicRuntime.open({id:'guide-'+crypto.randomUUID(),name:(data.guide_name||'Game Guide')+' (Guide)',type:'guide',url:guideUrl});
      const root=document.getElementById('cosmic-spaces');
      if(!root)throw new Error('Cosmic Spaces could not open.');
      root.classList.add('show');
      const spacing=20,isMobile=innerWidth<768;
      if(isMobile){
        const height=Math.max(180,Math.min(400,(innerHeight-120)/2));
        CosmicRuntime.update(gameWindowId,{x:10,y:56,w:innerWidth-20,h:height});
        CosmicRuntime.update(guideWindowId,{x:10,y:56+height+spacing,w:innerWidth-20,h:height});
      }else{
        const halfWidth=Math.max(260,(innerWidth-spacing*3)/2);
        CosmicRuntime.update(gameWindowId,{x:spacing,y:56,w:halfWidth,h:Math.max(220,innerHeight-120)});
        CosmicRuntime.update(guideWindowId,{x:spacing*2+halfWidth,y:56,w:halfWidth,h:Math.max(220,innerHeight-120)});
      }
      CosmicRuntime.activate(gameWindowId);
      render();
      return {ok:true,game_id:gameWindowId,guide_id:guideWindowId};
    }catch(error){
      console.error('Play With Guide failed:',error);
      return {ok:false,error:error.message||'Guide Companion could not launch.'};
    }
  }
};

if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot);else boot();
})();