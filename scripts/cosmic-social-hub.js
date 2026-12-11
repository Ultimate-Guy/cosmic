(()=>{'use strict';if(window.__COSMIC_SOCIAL_HUB__)return;window.__COSMIC_SOCIAL_HUB__=true;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features':'/api/cosmic-features',KEY='cosmicCloudAccountV1';
const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function account(){try{const x=JSON.parse(localStorage.getItem(KEY)||'null');return x?.username&&(x.account_token||x.accountToken)?{username:x.username,account_token:x.account_token||x.accountToken}:null}catch(_){return null}}
async function load(){
 const host=document.getElementById('cosmic-friends-activity-items');if(!host)return;
 const a=account();if(!a){host.textContent='Sign in to a Cosmic account to view your friends’ opt-in activity.';return;}
 host.textContent='Loading activity…';
 try{
  const r=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'social_activity_feed',limit:12,...a})}),d=await r.json();
  if(!r.ok||!d.ok)throw Error(d.error||'Could not load activity');
  host.replaceChildren();
  if(!(d.items||[]).length){host.textContent='No friend activity is visible right now. Sharing is off by default.';return;}
  d.items.forEach(row=>{
   const card=document.createElement('article');card.className='cosmic-friend-activity-item';
   const details=row.details||{},name=row.display_name||row.username;
   const text=row.event_type==='game_played'?'played '+(details.game_name||'a game'):row.event_type==='achievement_unlocked'?'unlocked '+(details.title||'an achievement'):'published '+(details.title||'community content');
   const title=document.createElement('strong');title.textContent=name+' '+text;
   const time=document.createElement('small');time.textContent=new Date(Number(row.created_at)||0).toLocaleString();
   const hide=document.createElement('button');hide.type='button';hide.textContent='Hide';hide.addEventListener('click',async()=>{hide.disabled=true;try{const r=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'social_activity_hide',activity_id:row.id,...a})});const d=await r.json();if(!r.ok||!d.ok)throw Error(d.error||'Could not hide activity');load();}catch(e){host.textContent=e.message}});
   card.append(title,time,hide);host.appendChild(card);
  });
 }catch(error){host.textContent=error.message;}
}
function init(){
 const main=document.querySelector('main');if(!main||document.getElementById('cosmic-friends-activity'))return;
 const box=document.createElement('section');box.id='cosmic-friends-activity';box.className='cosmic-filters';box.style.cssText='margin:14px 0;padding:14px;border:1px solid rgba(45,204,255,.28);border-radius:14px;background:rgba(8,22,32,.85)';
 const heading=document.createElement('div');heading.className='cosmic-activity-heading';heading.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap';
 const title=document.createElement('strong');title.textContent='✦ Friends Activity';
 const actions=document.createElement('div');actions.className='cosmic-activity-actions';const refresh=document.createElement('button');refresh.type='button';refresh.textContent='Refresh';refresh.className='cosmic-tool';refresh.addEventListener('click',load);
 const link=document.createElement('a');link.href=(location.hostname.endsWith('.github.io')?'/cosmic/':'/')+'cosmic-features.html#social-activity';link.textContent='Sharing settings';link.className='cosmic-tool';actions.append(refresh,link);heading.append(title,actions);
 const items=document.createElement('div');items.id='cosmic-friends-activity-items';box.append(heading,items);main.insertBefore(box,main.firstChild);load();
 const style=document.createElement('style');style.textContent='#cosmic-friends-activity-items{display:grid;gap:8px;margin-top:10px}#cosmic-friends-activity .cosmic-friend-activity-item{padding:10px;border:1px solid rgba(45,204,255,.16);border-radius:9px;background:rgba(2,12,20,.45);display:grid;gap:4px}#cosmic-friends-activity small{opacity:.65;font-size:11px}';document.head.appendChild(style);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
window.addEventListener('cosmic-account-changed',load);
})();