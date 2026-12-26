(() => {
'use strict';
if(window.__COSMIC_COMMAND_CENTER__) return;
window.__COSMIC_COMMAND_CENTER__=true;

const BASE=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
const COMMAND_CENTER_CATALOG_BUILD='catalog-v1';
const SESSION='cosmicCurrentUserV1';
const CLOAK_SHELL_PARAM='cosmicCloakShell';
const CLOAK_MODE_PARAM='cosmicCloakMode';
let directCloakId=null,directCloakGeneration=0;
function resolveCommandCenterCloak(id){
 const svgIcon=(bg,body)=>'data:image/svg+xml;charset=UTF-8,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="'+bg+'"/>'+body+'</svg>');
 const googlePng='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAA10lEQVR42u2XMQ7CMAxFu/RGcIFyBM7EXTgEp2GqOjGwMYBgiiLH/na+pVTC0t+qvpc0TZxp2lPd18cbSSrYKqqIB0wXiYJbIjT4djqq6ZZowS2wJQJJsOBhCSZck4BHz4ars+CBtwp5RpwFafSv2/wLCi8l3L9mC14GebF3f3AJsIsmsFyecP4C+xU4XM/uRdYt8IXW6YGbArWEJIBIoHBxN0QENInQ94/MQpnI4lNPxLp6BeDjWGtIogLUrsgrkNIXSiIWOKUzTm/Lh7iYDHE1G+Zymlkf5WK0v7YyhmQAAAAASUVORK5CYII=';
 const presets={
  google:{title:'Google Search',fallbackIcon:googlePng,accent:'#4285f4'},
  classroom:{title:'Home',fallbackIcon:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAcElEQVR42mNgGAU4wJctDP+piQfMYpIcQmvLCToCpoB/bgRNMF4HILuQ1g7A6ohRB5DjAGRAdwdgA3RzAD4w6oCRkQZGdi4gBtDMAaQAqjuAHDDqgNHqeGQ6AF96INgwpZcDBm+zfMA7JoOiazbiAAAXWnPTc/ffOwAAAABJRU5ErkJggg==',accent:'#1967d2'},
  drive:{title:'Home- Google Drive',fallbackIcon:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAoElEQVR42t3Xuw2AMAxAwTTU7MQULMQYbMJYdBRBFKAUjok/ODaWXKJ3AoFISp4nK02XKAuTjaZrvIoICTi24VkRQBoXI6gXjusMAqiImIArfq8UEQ9QxjUQJAAUxwAtCBVA7ZVUBWBx7LvwhogBaIlzEf4BlDgHgQJqcS4AQqCAadnVtxnwRRxC+AWYPwKru/C/n9KwZwO/RzMXh1PrOQGJzrG2AYv27wAAAABJRU5ErkJggg==',accent:'#0f9d58'},
  mail:{title:'Google',fallbackIcon:googlePng,accent:'#4285f4'},
  canvas:{title:'Canvas LMS',fallbackIcon:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAAvklEQVR42tWXwQ2AIAxF2cch3H8MPXl0A01MSIzS9ltK+iXhIEH+o6WllPKntm77gfShwlYLBUFFLZhh4ss8XT0cAtl1FUcgKkiYuAcAgmiZXRLRAKRx0x2a+HNBdLwFAZveWgxxTeufJsQXAGnXbgAt5DQzW9+SxV5noSfZ9CQpV9xHzVMBEL8jAHA03AE8J98TEbwA6S6gOIQpYZiaiNJTMcVllH4dUxQk6SUZRVFKUZZTPEwonmY0j9OR7QS9vAxDOfgXjgAAAABJRU5ErkJggg==',accent:'#e66000'},
  clever:{title:'Clever | Portal',fallbackIcon:svgIcon('#2563eb','<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="38" font-weight="800" fill="#fff">C</text>'),accent:'#2563eb'},
  khan:{title:'Dashboard | Khan Academy',fallbackIcon:svgIcon('#0a2a66','<path d="M32 14c9 5 14 14 14 24 0 6-5 12-14 12s-14-6-14-12c0-10 5-19 14-24z" fill="#14bf96"/><circle cx="32" cy="24" r="4.5" fill="#fff"/>'),accent:'#14bf96'},
  docs:{title:'Untitled document - Google Docs',fallbackIcon:svgIcon('#4285f4','<rect x="18" y="20" width="28" height="4" rx="2" fill="#fff"/><rect x="18" y="30" width="28" height="4" rx="2" fill="#fff"/><rect x="18" y="40" width="20" height="4" rx="2" fill="#fff"/>'),accent:'#4285f4'},
  slides:{title:'Untitled presentation - Google Slides',fallbackIcon:svgIcon('#f4b400','<rect x="14" y="18" width="36" height="28" rx="4" fill="none" stroke="#fff" stroke-width="4"/><rect x="20" y="25" width="24" height="14" rx="2" fill="#fff"/>'),accent:'#f4b400'},
  sheets:{title:'Untitled spreadsheet - Google Sheets',fallbackIcon:svgIcon('#0f9d58','<rect x="15" y="17" width="34" height="30" rx="3" fill="none" stroke="#fff" stroke-width="4"/><line x1="15" y1="27" x2="49" y2="27" stroke="#fff" stroke-width="3.5"/><line x1="15" y1="37" x2="49" y2="37" stroke="#fff" stroke-width="3.5"/><line x1="29" y1="17" x2="29" y2="47" stroke="#fff" stroke-width="3.5"/>'),accent:'#0f9d58'},
  desmos:{title:'Desmos | Graphing Calculator',fallbackIcon:svgIcon('#1a73e8','<path d="M12 44 Q24 14 34 32 T52 18" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>'),accent:'#2f72dc'},
  edpuzzle:{title:'Edpuzzle',fallbackIcon:svgIcon('#2563eb','<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="800" fill="#fff">e</text>'),accent:'#2563eb'},
  ixl:{title:'IXL | Math, Language Arts, Science',fallbackIcon:svgIcon('#54b728','<text x="32" y="41" text-anchor="middle" font-family="Arial,sans-serif" font-size="24" font-weight="900" fill="#fff">IXL</text>'),accent:'#54b728'},
  schoology:{title:'Home | Schoology',fallbackIcon:svgIcon('#0284c7','<circle cx="32" cy="32" r="21" fill="none" stroke="#fff" stroke-width="3.5"/><text x="32" y="42" text-anchor="middle" font-family="Arial,sans-serif" font-size="29" font-weight="800" fill="#fff">S</text>'),accent:'#0284c7'},
  wikipedia:{title:'Wikipedia, the free encyclopedia',fallbackIcon:svgIcon('#f8fafc','<rect x="2" y="2" width="60" height="60" rx="12" fill="none" stroke="#cbd5e1" stroke-width="3"/><text x="32" y="44" text-anchor="middle" font-family="Georgia,serif" font-size="34" font-weight="700" fill="#0f172a">W</text>'),accent:'#3366cc'},
  brainly:{title:'Brainly - Homework Help',fallbackIcon:svgIcon('#0f172a','<text x="32" y="44" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="900" fill="#4ade80">B</text>'),accent:'#0ea5e9'},
  gimkit:{title:'Gimkit - live learning game show',fallbackIcon:svgIcon('#1e1b4b','<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="800" fill="#a5b4fc">G</text>'),accent:'#4f46e5'},
  blooket:{title:'Blooket',fallbackIcon:svgIcon('#0bc2cf','<text x="32" y="45" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="900" fill="#fff">B</text>'),accent:'#0891b2'},
  quizlet:{title:'Quizlet: Study Tools & Flashcards',fallbackIcon:svgIcon('#4255ff','<text x="32" y="44" text-anchor="middle" font-family="Arial,sans-serif" font-size="36" font-weight="800" fill="#fff">Q</text>'),accent:'#4255ff'}
 };
 const preset=Object.hasOwn(presets,id)?presets[id]:null;
 return preset?{...preset,icon:new URL(BASE+'imgs/tab-icons/'+id+'.png',location.origin).href}:null;
}
function replyToCloakShellRequest(event){
 if(window.top===window||event.source!==window.top||event.origin!==location.origin||
    event.data?.type!=='cosmic-request-tab-cloak'||window.CosmicSettings?.applyCloak)return;
 const preset=resolveCommandCenterCloak(localStorage.getItem('savedCloak')||'none');
 event.source.postMessage({type:'cosmic-tab-cloak',enabled:!!preset,title:preset?.title||'Cosmic',
   icon:preset?.icon||'',fallbackIcon:preset?.fallbackIcon||''},event.origin);
}
window.addEventListener('message',replyToCloakShellRequest);
function applyCommandCenterCloak(){
 const originalTitle='Learn Calculus';
 if(window.top!==window){
  try{replyToCloakShellRequest({source:window.top,origin:location.origin,data:{type:'cosmic-request-tab-cloak'}});}catch(_){}
  return;
 }
 if(window.CosmicSettings?.applyCloak||typeof document==='undefined'||!document.head)return;
 const id=localStorage.getItem('savedCloak')||'none';
 const linkId='cosmic-cc-cloak-icon';
 let icon=document.getElementById(linkId);
 const preset=resolveCommandCenterCloak(id);
 if(!preset){document.title=originalTitle;directCloakId=null;directCloakGeneration++;if(icon)icon.remove();return;}
 document.title=preset.title;
 if(directCloakId===id && icon)return;
 directCloakId=id;const generation=++directCloakGeneration;
 if(!icon){icon=document.createElement('link');icon.id=linkId;icon.rel='icon';icon.sizes='32x32';document.head.appendChild(icon);}
 icon.removeAttribute('type');
 icon.href=preset.fallbackIcon;
 if(preset.icon&&typeof Image==='function'){
  const probe=new Image();
  probe.onload=()=>{if(generation===directCloakGeneration)icon.href=preset.icon;};
  icon.onerror=()=>{if(generation===directCloakGeneration&&icon.href!==preset.fallbackIcon)icon.href=preset.fallbackIcon;};
  probe.src=preset.icon;
 }
}
applyCommandCenterCloak();
if(typeof window.addEventListener==='function'){
 window.addEventListener('DOMContentLoaded',applyCommandCenterCloak,{once:true});
 window.addEventListener('storage',e=>{if(!e.key||e.key==='savedCloak')applyCommandCenterCloak();});
}

const profileKey=()=> 'cosmicProfile:'+(localStorage.getItem(SESSION)||'Guest');
const user=()=>localStorage.getItem(SESSION)||'Guest';
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(_){return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));window.CosmicCloudProfile?.scheduleSync?.();}catch(_){}};
const safe=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ACTIVITY_JOURNAL_THRESHOLD=80;
const isAranProfile=()=>String(user()).normalize('NFC').trim().toLowerCase()==='aran'||load(activityMigrationKey(),0)===2;
const activityScope=()=>encodeURIComponent(String(user()).normalize('NFC').trim().toLowerCase());
const activityIndexKey=()=>`cosmicHubActivityIndexV1:${activityScope()}`;
const activityRecentKey=()=>`cosmicHubRecentV1:${activityScope()}`;
const activityStatKey=id=>`cosmicHubActivityV1:${activityScope()}:${encodeURIComponent(String(id))}`;
const activityMigrationKey=()=>`cosmicHubActivityMigrationV2:${activityScope()}`;
const activityStatPrefix=()=>`cosmicHubActivityV1:${activityScope()}:`;
let profileCacheKey='',profileCacheValue=null,activityIndexCacheKey='',activityIndexCache=[];
const activityStatsProxies=new WeakSet();
function readActivityIndex(){
 const key=activityIndexKey();
 if(activityIndexCacheKey===key)return activityIndexCache;
 const stored=load(key,[]);
 activityIndexCache=Array.isArray(stored)?stored.map(String):[];
 activityIndexCacheKey=key;
 return activityIndexCache;
}
function writeActivityIndex(ids){
 const unique=[...new Set(ids.map(String))];
 localStorage.setItem(activityIndexKey(),JSON.stringify(unique));
 activityIndexCacheKey=activityIndexKey();activityIndexCache=unique;
 return unique;
}
function lazyActivityStats(ids,seed={}){
 const target=Object.create(null),known=new Set(ids.map(String));
 for(const [id,value] of Object.entries(seed||{}))if(value&&typeof value==='object'&&!Array.isArray(value)){target[id]=value;known.add(id);}
 let proxy;
 proxy=new Proxy(target,{
  get(object,key,receiver){
   if(typeof key==='string'&&!Object.prototype.hasOwnProperty.call(object,key)&&known.has(key)){
    const row=load(activityStatKey(key),null);
    if(row&&typeof row==='object'&&!Array.isArray(row))object[key]=row;
   }
   return Reflect.get(object,key,receiver);
  },
  set(object,key,value,receiver){if(typeof key==='string')known.add(key);return Reflect.set(object,key,value,receiver);},
  ownKeys(object){for(const id of known)proxy[id];return Reflect.ownKeys(object);}
 });
 activityStatsProxies.add(proxy);
 return proxy;
}
const activitySummaryKey=()=>`cosmicHubActivitySummaryV1:${activityScope()}`;
function readActivitySummary(ids=readActivityIndex()){
 const stored=load(activitySummaryKey(),null);
 if(stored&&Number.isFinite(Number(stored.totalOpens)))return {totalOpens:Math.max(0,Number(stored.totalOpens)||0)};
 let totalOpens=0;
 for(const id of ids){const row=load(activityStatKey(id),null);totalOpens+=Math.max(0,Number(row?.opens)||0);}
 const summary={totalOpens};localStorage.setItem(activitySummaryKey(),JSON.stringify(summary));return summary;
}
function migrateAranActivity(p,key=profileKey()){
 if(!isAranProfile()&&Object.keys(p.stats||{}).length<ACTIVITY_JOURNAL_THRESHOLD)return p;
 if(load(activityMigrationKey(),0)===2){
  const recent=load(activityRecentKey(),null);
  p.recent=Array.isArray(recent)?recent:[];
  p.stats=lazyActivityStats(readActivityIndex(),{});
  return p;
 }
 try{
  const ids=readActivityIndex().slice(),known=new Set(ids);
  const legacy=p.stats&&typeof p.stats==='object'&&!Array.isArray(p.stats)?p.stats:{};
  for(const [id,row] of Object.entries(legacy)){
   if(!row||typeof row!=='object'||Array.isArray(row)||known.has(id))continue;
   localStorage.setItem(activityStatKey(id),JSON.stringify(row));
   ids.push(id);known.add(id);
  }
  const savedRecent=load(activityRecentKey(),null);
  const recent=Array.isArray(savedRecent)?savedRecent:(Array.isArray(p.recent)?p.recent:[]);
  localStorage.setItem(activityRecentKey(),JSON.stringify(recent.slice(0,16)));
  writeActivityIndex(ids);
  readActivitySummary(ids);
  localStorage.setItem(key,JSON.stringify({...p,stats:{},recent:[]}));
  localStorage.setItem(activityMigrationKey(),'2');
  p.stats=lazyActivityStats(ids,{});
  p.recent=recent.slice(0,16);
  return p;
 }catch(_){p.__cosmicAranMigrationFailed=true;return p;}
}
const profile=()=>{
 const key=profileKey();
 if(profileCacheKey===key&&profileCacheValue)return profileCacheValue;
 let raw=load(key,null);
 if(!raw){
  const lower=String(user()).normalize('NFC').trim().toLowerCase();
  try{
   for(let i=0;i<localStorage.length;i++){
    const k=localStorage.key(i);
    if(k&&k.startsWith('cosmicProfile:')&&k.slice('cosmicProfile:'.length).normalize('NFC').trim().toLowerCase()===lower){
     const candidate=load(k,null);
     if(candidate){raw=candidate;break;}
    }
   }
  }catch(_){}
 }
 profileCacheKey=key;
 profileCacheValue=migrateAranActivity(raw||{favorites:[],recent:[],stats:{},session:{},localName:user(),avatarColor:'#2dccff'},key);
 return profileCacheValue;
};
const write=p=>{
 const key=profileKey();
 try{
  if(isAranProfile()&&!p.__cosmicAranMigrationFailed){
   if(!activityStatsProxies.has(p.stats)){
    // Explicit profile imports are journaled before the main blob is compacted.
    const ids=readActivityIndex().slice();
    for(const [id,row] of Object.entries(p.stats||{})){
     if(!row||typeof row!=='object'||Array.isArray(row))continue;
     localStorage.setItem(activityStatKey(id),JSON.stringify(row));
     if(!ids.includes(id))ids.push(id);
    }
    writeActivityIndex(ids);
    readActivitySummary(ids);
    localStorage.setItem(activityRecentKey(),JSON.stringify((p.recent||[]).slice(0,16)));
    p.stats=lazyActivityStats(ids,{});
    localStorage.setItem(activityMigrationKey(),'2');
   }
   localStorage.setItem(key,JSON.stringify({...p,stats:{},recent:[]}));
  }else localStorage.setItem(key,JSON.stringify(p));
  profileCacheKey=key;profileCacheValue=p;
  window.CosmicCloudProfile?.scheduleSync?.();
 }catch(_){}
};
function persistActivity(p,id){
 if(!isAranProfile()){write(p);return;}
 try{
  const ids=readActivityIndex();
  const existing=load(activityStatKey(id),null);
  if(!ids.includes(String(id)))writeActivityIndex([...ids,String(id)]);
  const next=p.stats[id]||{};
  const summary=readActivitySummary();
  localStorage.setItem(activityStatKey(id),JSON.stringify(next));
  summary.totalOpens=Math.max(0,summary.totalOpens+(Number(next.opens)||0)-(Number(existing?.opens)||0));
  localStorage.setItem(activitySummaryKey(),JSON.stringify(summary));
  localStorage.setItem(activityRecentKey(),JSON.stringify((p.recent||[]).slice(0,16)));
  profileCacheKey=profileKey();profileCacheValue=p;
  window.CosmicCloudProfile?.scheduleSync?.();
 }catch(_){try{localStorage.setItem(profileKey(),JSON.stringify(p));localStorage.removeItem(activityMigrationKey())}catch(__){}p.__cosmicAranMigrationFailed=true;}
}
const invalidateProfileCache=()=>{profileCacheKey='';profileCacheValue=null;activityIndexCacheKey='';activityIndexCache=[]};
const refreshSyncedCommandCenter=()=>{
 invalidateProfileCache();
 if(items.length)try{render();}catch(_){}
};
window.addEventListener('storage',event=>{
 const key=event.key||'';
 if(!key||key===SESSION||key===profileCacheKey||
  (isAranProfile()&&(key===activityIndexKey()||key===activityRecentKey()||key.startsWith(activityStatPrefix()))))refreshSyncedCommandCenter();
});
window.addEventListener('cosmic-account-changed',refreshSyncedCommandCenter);
window.addEventListener('cosmic-cloud-sync-complete',refreshSyncedCommandCenter);
window.addEventListener('cosmic-cloud-sync-resolved',refreshSyncedCommandCenter);
const isDev=()=>{
 try{
  const acct=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null');
  const token=String(acct?.account_token||acct?.accountToken||'').trim();
  const name=(acct?.username&&token)?String(acct.username):String(user()||'');
  return name.trim().toLowerCase()==='thedevilangel';
 }catch(_){return String(user()||'').trim().toLowerCase()==='thedevilangel';}
};
const params=new URLSearchParams(location.search);
const isCloakShell=()=>window.top!==window.self&&(params.get(CLOAK_SHELL_PARAM)==='1'||(()=>{try{return sessionStorage.getItem('cosmicCloakSessionV1')==='1'}catch(_){return false}})());
try{if('scrollRestoration' in history)history.scrollRestoration='manual'}catch(_){}
let initialScrollResetDone=false;
function resetInitialCommandCenterScroll(force=false){
 if((initialScrollResetDone&&!force)||isCloakShell())return;
 initialScrollResetDone=true;
 const reset=()=>{
  if(isCloakShell())return;
  try{window.scrollTo(0,0)}catch(_){}
  if(document.documentElement)document.documentElement.scrollTop=0;
  if(document.body)document.body.scrollTop=0;
 };
 reset();
 if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>requestAnimationFrame(reset));
 setTimeout(reset,120);
}
resetInitialCommandCenterScroll(true);
const autoCloakPreference=()=>window.CosmicAutoCloak?.getPreference()||{enabled:true,type:'blank'};
let items=[],news=[],featured=0,gameCount=0,newsScrollTop=0;

const css=document.createElement('style');
css.textContent=`
html,body{margin:0;min-width:0;width:100%;min-height:100%;background:#050b11;overflow-x:hidden}
*,*::before,*::after{box-sizing:border-box}
.cc-shell{width:100%;min-height:100vh;padding:18px clamp(12px,2vw,24px) 24px;background:radial-gradient(circle at 15% 10%,rgba(45,204,255,.08),transparent 30%),linear-gradient(145deg,#050b11,#09151d 55%,#061019);color:#eaf8ff;font-family:system-ui,sans-serif;overflow-x:hidden}
.cc-top,.cc-launch,.cc-layout{width:100%;max-width:1240px;margin-left:auto;margin-right:auto}
.cc-top{margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;gap:14px;min-width:0}.cc-brand{display:flex;gap:10px;align-items:center;min-width:0}.cc-logo{width:42px;height:42px;border-radius:11px;border:1px solid #2dccff}.cc-brand h1{margin:0;font-size:1.2rem;letter-spacing:.06em}.cc-brand p{margin:3px 0;color:#8198a4;font-size:.68rem}
.cc-actions{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;min-width:0}.cc-btn{border:1px solid rgba(45,204,255,.3);border-radius:9px;background:#081923;color:#8fe8ff;padding:8px 10px;font-weight:700;cursor:pointer}.cc-btn.primary{background:#2dccff;color:#031721;border-color:#2dccff}
.cc-layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,330px);gap:12px;align-items:start}.cc-layout>div{min-width:0}.cc-panel{min-width:0;border:1px solid rgba(45,204,255,.24);border-radius:15px;background:rgba(6,17,24,.92);overflow:hidden;box-shadow:0 12px 34px rgba(0,0,0,.22)}.cc-head{padding:11px 14px;border-bottom:1px solid rgba(45,204,255,.15);color:#9fc1ce;font-size:.68rem;font-weight:800;letter-spacing:.08em;text-transform:uppercase}.cc-body{padding:11px;min-width:0}
.cc-feature{min-height:164px;padding:18px;display:flex;flex-direction:column;justify-content:flex-end;background:radial-gradient(circle at 80% 20%,rgba(45,204,255,.16),transparent 32%),linear-gradient(145deg,#0b2533,#06131c)}.cc-feature h2{margin:7px 0 5px;font-size:1.28rem}.cc-feature p{max-width:620px;color:#b9cdd6;font-size:.74rem;line-height:1.45}.cc-tag{width:max-content;padding:4px 8px;border:1px solid rgba(45,204,255,.3);border-radius:999px;color:#83e6ff;font-size:.58rem;text-transform:uppercase}

.cc-launch{max-width:1240px;width:100%;margin:0 auto 12px;border:1px solid rgba(45,204,255,.32);border-radius:16px;background:linear-gradient(135deg,rgba(10,25,35,.98),rgba(8,14,24,.98));box-shadow:0 15px 38px rgba(0,0,0,.2);overflow:hidden}
.cc-launch-head{padding:18px 20px 14px;border-bottom:1px solid rgba(45,204,255,.12)}
.cc-launch-kicker{margin:0 0 4px;color:#65ddff;font-size:.62rem;font-weight:900;letter-spacing:.14em;text-transform:uppercase}
.cc-launch-head h2{margin:0;color:#f5fbff;font-size:1.12rem;letter-spacing:.02em}
.cc-launch-head p{margin:6px 0 0;color:#8199a6;font-size:.7rem;line-height:1.45}
.cc-launch-body{padding:12px 14px 14px}
.cc-cloak-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
.cc-cloak-btn{position:relative;min-height:82px;padding:14px 18px;border:1px solid rgba(45,204,255,.28);border-radius:14px;background:linear-gradient(135deg,rgba(12,31,42,.98),rgba(7,19,29,.98));color:#e9fbff;text-align:left;font-weight:800;cursor:pointer;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease,background .18s ease}
.cc-cloak-btn::after{content:"";position:absolute;right:15px;top:50%;width:8px;height:8px;border-radius:50%;transform:translateY(-50%);background:#2dccff;box-shadow:0 0 12px rgba(45,204,255,.9)}
.cc-cloak-btn:hover{transform:translateY(-2px);border-color:rgba(45,204,255,.68);box-shadow:0 12px 28px rgba(0,0,0,.28),0 0 22px rgba(45,204,255,.08);background:linear-gradient(135deg,rgba(15,39,52,1),rgba(8,22,33,1))}
.cc-cloak-btn strong{display:block;font-size:.92rem;margin-bottom:5px}
.cc-cloak-btn span{display:block;color:#7f9aa7;font-size:.64rem;font-weight:600;line-height:1.35;padding-right:20px}
.cc-no-cloak{display:block;margin:10px auto 0;width:max-content;color:#78919d;font-size:.64rem;text-decoration:none}
.cc-no-cloak:hover{color:#bdefff;text-decoration:underline}

.cc-row{display:flex;gap:8px;overflow:auto;max-width:100%;padding-bottom:1px}.cc-item{flex:0 0 172px;min-width:0;padding:12px;border:1px solid rgba(45,204,255,.18);border-radius:12px;background:#091b25;content-visibility:auto;contain-intrinsic-size:172px 130px}.cc-item b{display:block}.cc-item small{display:block;margin-top:4px;color:#718a96;font-size:.63rem}.cc-item button{margin:8px 4px 0 0}
.cc-pack-tools{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}.cc-pack-search{flex:1;min-width:160px;padding:7px 10px;border-radius:8px;border:1px solid rgba(45,204,255,.28);background:#041118;color:#eef8fb;font-size:.72rem}.cc-pack-count{color:#8fb2c2;font-size:.64rem;white-space:nowrap}
.cc-news{display:flex;flex-direction:column;gap:8px;max-height:min(70vh,640px);min-height:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;padding:0 4px 2px 0;scrollbar-width:thin;scrollbar-color:rgba(45,204,255,.42) transparent}.cc-news::-webkit-scrollbar{width:6px}.cc-news::-webkit-scrollbar-track{background:transparent}.cc-news::-webkit-scrollbar-thumb{background:rgba(45,204,255,.42);border-radius:10px}.cc-news::-webkit-scrollbar-thumb:hover{background:rgba(45,204,255,.7)}.cc-news-hint{margin:7px 1px 0;color:#718a96;font-size:.62rem;line-height:1.4;text-align:center;overflow-wrap:anywhere}.cc-news-hint a{color:#8eeaff;text-underline-offset:2px}html[data-cosmic-color-mode="light"] .cc-news-hint a{color:#075472}.cc-news article{position:relative;flex:0 0 auto;min-width:0;height:auto;padding:12px 12px 11px;border:1px solid rgba(45,204,255,.28);border-radius:12px;background:linear-gradient(145deg,rgba(9,29,41,.98),rgba(5,17,26,.98));box-shadow:inset 0 1px 0 rgba(255,255,255,.025),0 6px 18px rgba(0,0,0,.12);overflow:visible;overflow-wrap:anywhere;word-break:normal}.cc-news article::before{content:"";position:absolute;left:0;top:0;bottom:0;width:3px;background:linear-gradient(180deg,#2dccff,#7f6cff);box-shadow:0 0 14px rgba(45,204,255,.45)}.cc-news article:hover{border-color:rgba(45,204,255,.5);box-shadow:inset 0 1px 0 rgba(255,255,255,.04),0 8px 22px rgba(0,0,0,.18),0 0 14px rgba(45,204,255,.05)}.cc-news span{display:inline-flex;padding:3px 7px;border-radius:999px;border:1px solid rgba(45,204,255,.22);background:rgba(45,204,255,.07);color:#79ddfa;font-size:.56rem;font-weight:800;letter-spacing:.03em}.cc-news b{display:block;margin-top:7px;color:#f2fbff;font-size:.77rem}.cc-news p{display:block;height:auto;max-height:none;min-width:0;margin:5px 0 0;color:#b9ccd7;font-size:.68rem;line-height:1.55;white-space:pre-wrap;overflow:visible;overflow-wrap:anywhere;word-break:normal}
.cc-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}.cc-quick{padding:11px;text-align:left;border:1px solid rgba(45,204,255,.17);border-radius:11px;background:#081b25;color:#b9e8f5;font-weight:700;cursor:pointer}
.cc-empty{padding:12px;border:1px dashed rgba(45,204,255,.2);border-radius:11px;color:#748b97;font-size:.7rem}
.cc-offline-banner{margin:0 auto 12px;max-width:1240px;width:100%;padding:11px 16px;border:1px solid rgba(45,204,255,.42);border-radius:14px;background:linear-gradient(135deg,rgba(12,35,48,.96),rgba(7,19,29,.96));display:flex;align-items:center;justify-content:space-between;gap:12px;box-shadow:0 10px 26px rgba(0,0,0,.22)}
.cc-offline-banner strong{display:block;color:#7fe5ff;font-size:.82rem}.cc-offline-banner span{display:block;margin-top:2px;color:#9dc0cf;font-size:.66rem;line-height:1.4}
.cc-btn[data-offline-disabled="1"],.cc-quick[data-offline-disabled="1"]{opacity:.48}
.cc-player{position:fixed;inset:0;z-index:100001;display:none;box-sizing:border-box;padding:clamp(8px,3dvh,32px) clamp(8px,3vw,36px);background:rgba(2,9,14,.8)}
.cc-player.show{display:grid;place-items:center}
.cc-player-window{display:flex;flex-direction:column;width:min(1200px,100%);height:min(820px,100%);min-height:0;overflow:hidden;border:1px solid #2c647c;border-radius:14px;background:#000;box-shadow:0 16px 70px #0009}
.cc-player-window:fullscreen{width:100%;height:100%;border:0;border-radius:0}
.cc-player-bar{flex:none;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:8px 12px;background:#06131c;border-bottom:1px solid rgba(45,204,255,.32);color:#eef8fb;font-size:.78rem}
.cc-player-meta{display:grid;gap:2px;min-width:0;flex:1 1 150px}
.cc-player-meta strong{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:#7fe5ff}
.cc-player-meta span{color:#8fb2c2;font-size:.66rem}
.cc-player-controls{display:flex;flex-wrap:wrap;gap:6px}
#cc-player-report{border-color:#ffb454;color:#ffc66d;background:#241b0e}
.cc-player-frame{display:block;flex:1;min-height:0;width:100%;border:0;background:#000}

.cc-dashboard-bar{margin:0 auto 12px;max-width:1240px;width:100%;padding:14px 16px;border:1px solid rgba(45,204,255,.34);border-radius:15px;background:linear-gradient(135deg,rgba(9,27,39,.98),rgba(7,16,26,.98));display:flex;align-items:center;justify-content:space-between;gap:16px;box-shadow:0 12px 30px rgba(0,0,0,.2)}
.cc-dashboard-bar strong{display:block;color:#f4fcff;font-size:.92rem}.cc-dashboard-bar span{display:block;margin-top:3px;color:#819aa7;font-size:.65rem}
#cc-dashboard{text-align:center;text-decoration:none;box-sizing:border-box}.cc-dashboard-btn{border:1px solid #2dccff;border-radius:11px;padding:12px 18px;background:#2dccff;color:#031721;font-weight:900;cursor:pointer;white-space:nowrap;box-shadow:0 0 22px rgba(45,204,255,.16)}
.cc-pack-launch{display:flex}.cc-pack-launch a{display:grid;place-items:center;box-sizing:border-box;width:100%;min-height:clamp(88px,12vw,120px);padding:18px 24px;font-size:clamp(1.4rem,3vw,2rem);text-align:center;text-decoration:none}.cc-pack-hub{display:grid;gap:14px}.cc-pack-hub [hidden]{display:none!important}.cc-music-player{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:12px 0}.cc-music-player label{display:grid;gap:4px;color:inherit}.cc-music-player audio{max-width:100%}.cc-music-player select{max-width:min(240px,75vw)}.cc-music-status{min-height:1.2em}
.cc-offline-cloak-retry{position:fixed;inset:0;z-index:2147483646;display:grid;place-content:center;gap:14px;padding:24px;background:#07121d;color:#eefaff;text-align:center;font:600 16px/1.5 system-ui,sans-serif}.cc-offline-cloak-retry button{justify-self:center;cursor:pointer}.cc-dashboard-btn:hover{background:#65ddff;transform:translateY(-1px)}
.cc-modal{position:fixed;inset:0;z-index:99999;display:none;place-items:center;padding:20px;background:rgba(0,0,0,.78);backdrop-filter:blur(7px)}.cc-modal.show{display:grid}.cc-dialog{width:min(600px,94vw);max-height:86vh;overflow:auto;padding:20px;border:1px solid #2dccff;border-radius:17px;background:#07131a;color:#eef8fb}.cc-dialog h2{color:#7fe5ff}.cc-toast{position:fixed;bottom:18px;left:50%;transform:translateX(-50%);padding:9px 13px;border:1px solid #2dccff;border-radius:999px;background:#041018;color:#a8ecff;z-index:100000;font-size:.7rem}
@media(max-width:980px){.cc-layout{grid-template-columns:1fr}.cc-top{align-items:flex-start;flex-direction:column}.cc-actions{justify-content:flex-start}.cc-dashboard-bar{align-items:flex-start;flex-direction:column}.cc-dashboard-btn{width:100%}}
@media(max-width:560px){.cc-shell{padding:12px}.cc-grid{grid-template-columns:1fr}.cc-item{flex-basis:155px}.cc-cloak-grid{grid-template-columns:1fr}.cc-cloak-btn{min-height:72px}}
`;
document.head.appendChild(css);

const isOfflinePacksPage=!!document.body?.hasAttribute?.('data-offline-packs-page');
const packsPageHref=()=>BASE+'offline-packs.html'+(isCloakShell()?'?cosmicCloakShell=1':'');
const OFFLINE_PACK_KEY='cosmicOfflinePackManifestV1';
const OFFLINE_PACK_CACHE='cosmic-offline-packs-v1';
const OFFLINE_PACK_BATCH=24;
let activeOfflinePlayer=null;
let activeOfflinePlayTimer=0;
let activeOfflineBlobUrl='';
let offlinePackSearchQuery='';
let offlinePackVisibleLimit=OFFLINE_PACK_BATCH;
let offlinePackCacheHandle=null;
function offlineManifestStore(){return window.CosmicOfflinePacks?.ManifestStore||null;}
function registerOfflineShell(){
  return navigator.serviceWorker.register(BASE+'sw.js?v=19',{updateViaCache:'none'});
}
async function openOfflinePacksFromDashboard(event){
 const link=event.currentTarget;
 if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||!isOfflineMode())return;
 // If this device went offline before preparation finished, keep Cosmic open
 // instead of sending the tab to a browser connection error.
 event.preventDefault();
 try{
  const target=new URL(link.href);
  const sw=navigator.serviceWorker;
  if('caches' in window&&(sw?.controller||(await sw?.getRegistration(target.href))?.active)){
   const cache=await caches.open('cosmic-command-center-v1');
   const aliases=[target.pathname,target.pathname.replace(/\.html$/,'')];
   for(const path of new Set(aliases)){
    target.pathname=path;
    if(await cache.match(target.href,{ignoreSearch:true})){location.assign(target.href);return;}
   }
  }
 }catch(_){}
 toast('Offline Packs isn’t ready on this device. Reconnect and open Offline Packs once before going offline.');
}
function getOfflinePackCache(){
  if(!('caches' in window))return Promise.resolve(null);
  if(!offlinePackCacheHandle)offlinePackCacheHandle=caches.open(OFFLINE_PACK_CACHE).catch(()=>null);
  return offlinePackCacheHandle;
}
window.addEventListener('message',async(e)=>{
  const d=e?.data;
  if(!d||d.type!=='__COSMIC_OFFLINE_ASSET_REQ__'||!d.url||!e.ports?.[0])return;
  const port=e.ports[0];
  try{
    const cache=await getOfflinePackCache();
    if(!cache){port.postMessage({ok:false});return;}
    const res=await cache.match(d.url)||await cache.match(d.url,{ignoreSearch:true});
    if(!res){port.postMessage({ok:false});return;}
    const buf=await res.arrayBuffer();
    port.postMessage({ok:true,type:res.headers.get('content-type')||'application/octet-stream',buffer:buf},[buf]);
  }catch(_){
    try{port.postMessage({ok:false});}catch(__){}
  }
});
function isOfflineMode(){return (typeof navigator!=='undefined'&&navigator.onLine===false)||document.documentElement?.dataset?.cosmicCachedOffline==='1'||window.__COSMIC_OFFLINE_MODE__===true;}
function readInstalledOfflinePacks(){
  const store=offlineManifestStore();
  if(store)return store.getAllSync();
  const raw=load(OFFLINE_PACK_KEY,[]);
  return Array.isArray(raw)?raw.filter(p=>p&&p.path&&p.name):[];
}
function resolveOfflinePackLaunchUrl(pack){
  return pack ? window.CosmicOfflinePacks?.resolveInstalledLaunchUrl(pack,BASE) || pack.sameOriginUrl || pack.url || '' : '';
}
function findInstalledOfflinePackForItem(x){
  if(!x)return null;
  const target=resolveLaunchTarget(x);
  const store=offlineManifestStore();
  if(store){
    const hit=store.findSync({path:x.path,url:target,name:x.name});
    if(hit)return hit;
  }
  const packs=readInstalledOfflinePacks();
  const nameLower=String(x.name||'').trim().toLowerCase();
  return packs.find(p=>p.path===x.path||p.url===target||String(p.name||'').trim().toLowerCase()===nameLower)||null;
}
function formatPackBytes(bytes){
  const b=Number(bytes)||0;
  if(!b)return 'Saved offline';
  const kb=Math.ceil(b/1024);
  return kb>=1024?(b/(1024*1024)).toFixed(1)+' MB':kb+' KB';
}
function flushActiveOfflineSession(){
  if(!activeOfflinePlayer)return;
  const item={name:activeOfflinePlayer.name,kind:'game',category:activeOfflinePlayer.category||'Offline Pack',path:activeOfflinePlayer.path};
  const key=id(item);
  const elapsedSec=Math.max(0,Math.round((Date.now()-activeOfflinePlayer.lastTickAt)/1000));
  activeOfflinePlayer.lastTickAt=Date.now();
  if(elapsedSec>0){
    const p=profile();
    p.stats[key]=p.stats[key]||{opens:1};
    p.stats[key].seconds=(Number(p.stats[key].seconds)||0)+elapsedSec;
    p.stats[key].lastOpened=Date.now();
    persistActivity(p,key);
  }
  if(isOfflineMode()){
    window.CosmicCloudProfile?.markOfflineProgressDirty?.();
  }else{
    window.CosmicCloudProfile?.scheduleSync?.(250);
  }
}
const offlinePackLock = path => 'cosmic-offline-pack:' + path;
let releaseOfflinePlayback, offlineOpening = 0;
let checkOfflinePackUpdates=()=>{};

function closeOfflinePlayer(){
  offlineOpening++;
  if(activeOfflinePlayTimer){clearInterval(activeOfflinePlayTimer);activeOfflinePlayTimer=0;}
  flushActiveOfflineSession();
  activeOfflinePlayer=null;
  const player=document.getElementById('cc-offline-player');
  const frame=document.getElementById('cc-player-frame');
  if(player?.contains(document.fullscreenElement))document.exitFullscreen?.().catch(()=>{});
  if(frame)frame.src='about:blank';
  releaseOfflinePlayback?.();releaseOfflinePlayback=null;
  if(activeOfflineBlobUrl){try{URL.revokeObjectURL(activeOfflineBlobUrl);}catch(_){}activeOfflineBlobUrl='';}
  if(player)player.classList.remove('show');
  if(!isOfflineMode()){
    window.CosmicCloudProfile?.flushOfflineSync?.().catch(()=>{});
  }
  render();
  checkOfflinePackUpdates();
}
function mountOfflinePackPlayback(pack, player, frame, frameSrc){
  const offline=isOfflineMode();
  const item={name:pack.name,kind:'game',category:pack.category||'Offline Pack',path:pack.path};
  record(item);
  if(offline)window.CosmicCloudProfile?.markOfflineProgressDirty?.();
  player.cosmicSound?.reset();
  frame.src=frameSrc;
  player.classList.add('show');
  window.dispatchEvent(new Event('cosmic-offline-game-opened'));
  if(activeOfflinePlayTimer)clearInterval(activeOfflinePlayTimer);
  activeOfflinePlayTimer=setInterval(()=>flushActiveOfflineSession(),15000);
}
async function openOfflinePack(pack){
  if(!pack)return;
  if(activeOfflinePlayer || releaseOfflinePlayback)closeOfflinePlayer();
  const opening=++offlineOpening;
  if(navigator.locks){
    await new Promise(resolve=>{
      void navigator.locks.request(offlinePackLock(pack.path),{mode:'shared'},()=>{
        if(opening!==offlineOpening){resolve();return;}
        return new Promise(release=>{releaseOfflinePlayback=release;resolve();});
      }).catch(resolve);
    });
  }
  if(opening!==offlineOpening)return;
  let mounted=false;
  try{
    const store=offlineManifestStore();
    if(store?.reload){
      await store.reload();
      pack=store.findSync({path:pack.path});
      if(!pack||opening!==offlineOpening)return;
    }
    const hosted=window.CosmicOfflinePacks?.GEOMETRY_OFFLINE;
    if(hosted && pack.path===hosted.catalog){
      const player=ensureOfflinePlayerContainer();
      const frame=player.querySelector('#cc-player-frame');
      player.querySelector('#cc-player-title').textContent=pack.name;
      player.querySelector('#cc-player-status').textContent='Offline Pack • Local levels only';
      activeOfflinePlayer={...pack,startedAt:Date.now(),lastTickAt:Date.now()};
      mountOfflinePackPlayback(pack,player,frame,hosted.play);
      mounted=true;
      return;
    }
    const launchBase=resolveOfflinePackLaunchUrl(pack);
    const launchUrl=pack.generation&&launchBase?window.CosmicOfflinePacks.revisionLaunchUrl(launchBase,pack.generation):launchBase;
    if(!launchUrl){toast('Offline pack URL could not be resolved.');return;}
    // Older ULTRAKILL packs may have captured an unavailable upstream branch.
    const legacyUltrakill=/\/pages\/lessons\/ultrakill\/index\.html$/i.test(new URL(launchUrl).pathname) &&
      !(Array.isArray(pack.assets)&&pack.assets.some(url=>/web-port_[a-f0-9]{40}\/ultrakill\/Build\/ultrakill\.data\.unityweb\.part1$/i.test(url)));
    if(legacyUltrakill&&isOfflineMode()){
      toast('Reconnect and open your ULTRAKILL pack once to update its game files.');return;
    }
    const offlinePacks=window.CosmicOfflinePacks;
    const offline=isOfflineMode();
    const cache=await getOfflinePackCache();
    if(!cache){toast('Offline storage is unavailable in this browser context.');return;}
    const entryTargets=[launchUrl, ...[pack.sameOriginUrl,pack.url].filter(Boolean).map(url=>offlinePacks.revisionLaunchUrl(url,pack.generation))];
    let cached=null, missingAsset='';
    try{
      for(const url of new Set(entryTargets)){
        cached=await cache.match(url)||(!pack.generation&&await cache.match(url,{ignoreSearch:true}));
        if(cached?.ok)break;
      }
      missingAsset=await offlinePacks?.findMissingPackAsset?.(cache,pack.assets)||'';
    }catch(_){
      toast('Could not read the offline cache for '+pack.name+'.');
      return;
    }
    if(opening!==offlineOpening)return;
    const incomplete=!cached?.ok||Boolean(missingAsset);
    if(incomplete&&(offline||!offlinePacks?.saveOfflinePackCache)){
      toast('Some saved files for '+pack.name+' are missing. Reconnect, reload Offline Packs, then open it to repair the download.');
      return;
    }
    const player=document.getElementById('cc-offline-player');
    const title=document.getElementById('cc-player-title');
    const status=document.getElementById('cc-player-status');
    const frame=document.getElementById('cc-player-frame');
    if(!player||!frame)return;
    activeOfflinePlayer={...pack,startedAt:Date.now(),lastTickAt:Date.now()};
    if(title)title.textContent=pack.name;
    if(status)status.textContent=isOfflineMode()?'Offline Pack • Game saves depend on this device':'Offline Pack • Game saves may not transfer to the online version';
    if(activeOfflineBlobUrl){try{URL.revokeObjectURL(activeOfflineBlobUrl);}catch(_){}activeOfflineBlobUrl='';}
    let frameSrc=launchUrl;
    let repairedBlob=null;
    const dependencyRefresh=offlinePacks?.needsDependencyRefresh?.(launchUrl,pack.packVersion);
    const needsUpgrade=incomplete||legacyUltrakill||!pack.packVersion||pack.packVersion<4||dependencyRefresh;
    if(needsUpgrade&&!offline&&offlinePacks?.saveOfflinePackCache){
      try{
        frame.src='about:blank';
        player.classList.add('show');
        if(status)status.textContent=(incomplete?'Repairing ':'Upgrading ')+pack.name+' offline pack…';
        const apiOrigin=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev':location.origin;
        const sourceUrl=offlinePacks.resolveOfflineGameUrl(pack.url||launchUrl,{origin:location.origin,base:BASE,apiOrigin});
        const upgraded=await offlinePacks.buildStandaloneOfflinePack(sourceUrl,pack,{
          origin:location.origin,
          apiOrigin,
          basePath:BASE,
          cacheAssets:true,
          generation:pack.generation,
          onProgress:({files})=>{if(status)status.textContent=(incomplete?'Repairing ':'Upgrading ')+pack.name+'… '+files+' asset(s)';}
        });
        const writeTargets=Array.from(new Set(entryTargets));
        const allAssets=await offlinePacks.saveOfflinePackCache(cache,upgraded,writeTargets);
        const updatedRecord={...pack,url:pack.url||launchUrl,sameOriginUrl:pack.sameOriginUrl||launchUrl,bytes:upgraded.totalBytes,files:upgraded.fileCount,assets:allAssets,sourceAssets:upgraded.cachedUrls,entryRevision:upgraded.entryRevision,sourceRevision:upgraded.sourceRevision,packVersion:offlinePacks.PACK_VERSION,upgradedAt:new Date().toISOString()};
        const store=offlineManifestStore();
        if(store?.upsert){await store.upsert(updatedRecord);}else{
          const list=readInstalledOfflinePacks().filter(x=>x.path!==pack.path);
          list.unshift(updatedRecord);
          try{localStorage.setItem(OFFLINE_PACK_KEY,JSON.stringify(list));}catch(_){}
        }
        pack=updatedRecord;
        activeOfflinePlayer={...pack,startedAt:Date.now(),lastTickAt:Date.now()};
        repairedBlob=upgraded.blob;
        cached=new Response(upgraded.blob,{headers:{'Content-Type':'text/html; charset=UTF-8'}});
        if(status)status.textContent='Offline Pack • Game saves may not transfer to the online version';
        refreshOfflinePacksPanel();
      }catch(_){
        if(status)status.textContent='Offline Pack • Game saves may not transfer to the online version';
        if(incomplete){
          closeOfflinePlayer();
          toast('Could not repair '+pack.name+'. Check your connection and reinstall it in Cosmic Studio.');
          return;
        }
        if(dependencyRefresh)toast('Could not refresh '+pack.name+'. The previous download was kept; reinstall it in Cosmic Studio while online.');
      }
    }
    if(dependencyRefresh&&isOfflineMode())toast('Reconnect and open '+pack.name+' once to refresh its offline files.');
    if(legacyUltrakill&&!repairedBlob){
      closeOfflinePlayer();
      toast('ULTRAKILL pack update could not finish. While online, reinstall the pack in Cosmic Studio.');return;
    }
    if(cached&&!repairedBlob&&(!pack.packVersion||pack.packVersion<4)){
      try{
        const rawHtml=await cached.clone().text();
        if(rawHtml&&!rawHtml.includes('data-cosmic-offline-runtime="v4"')&&window.CosmicOfflinePacks?.patchLegacyOfflinePackHtml){
          const repairedHtml=window.CosmicOfflinePacks.patchLegacyOfflinePackHtml(rawHtml);
          if(repairedHtml&&repairedHtml!==rawHtml){
            repairedBlob=new Blob([repairedHtml],{type:'text/html; charset=UTF-8'});
            if(cache){
              const writeTargets=Array.from(new Set(entryTargets));
              for(const tUrl of writeTargets){
                try{await cache.put(tUrl,new Response(repairedBlob,{headers:{'Content-Type':'text/html; charset=UTF-8','X-Cosmic-Pack-Entry':'1'}}));}catch(_){}
              }
            }
            const store=offlineManifestStore();
            const patchedRecord={...pack,packVersion:4,upgradedAt:new Date().toISOString()};
            if(store?.upsert){try{await store.upsert(patchedRecord);}catch(_){}}
            pack=patchedRecord;
          }
        }
      }catch(_){}
    }
    const parsed=new URL(launchUrl,location.href);
    const inSwScope=parsed.origin===location.origin&&parsed.pathname.startsWith(BASE);
    const hasCachedPayloads=Array.isArray(pack.assets)&&pack.assets.some(url=>String(url).includes('/__cosmic_offline_pack__/'));
    const container=navigator.serviceWorker;
    let controlled=inSwScope&&Boolean(container?.controller);
    if(inSwScope&&container&&!controlled){
      if(!offline) registerOfflineShell().catch(()=>{});
      controlled=Boolean(await offlinePacks?.waitForPackController?.(container,hasCachedPayloads?5000:600));
    }
    if(controlled){
      parsed.searchParams.set('cosmicOfflinePack','1');
      frameSrc=parsed.href;
    }else if(hasCachedPayloads){
      closeOfflinePlayer();
      toast('Offline playback is not ready. Reconnect, reload Cosmic, and allow site storage before opening this pack.');
      return;
    }else{
      const blob=repairedBlob||(await cached.blob());
      activeOfflineBlobUrl=URL.createObjectURL(offlinePacks?.offlinePlaybackBlob?await offlinePacks.offlinePlaybackBlob(blob):blob);
      frameSrc=activeOfflineBlobUrl;
    }
    if(opening!==offlineOpening)return;
    mountOfflinePackPlayback(pack,player,frame,frameSrc);
    mounted=true;
  }catch(err){
    toast('Failed to open offline pack: '+(err?.message||'unknown error'));
  }finally{
    if(!mounted && opening===offlineOpening){
      if(activeOfflinePlayer)closeOfflinePlayer();
      else {releaseOfflinePlayback?.();releaseOfflinePlayback=null;}
    }
  }
}
async function removeInstalledOfflinePack(path){
  if(navigator.locks){
    if(activeOfflinePlayer?.path===path)closeOfflinePlayer();
    return navigator.locks.request(offlinePackLock(path),{ifAvailable:true},lock=>{
      if(!lock)return toast('Close this game in other tabs or wait for its update before removing it.');
      return removeIdleOfflinePack(path);
    });
  }
  return removeIdleOfflinePack(path);
}
async function removeIdleOfflinePack(path){
  try{
    const store=offlineManifestStore();
    await store?.reload?.();
    const target=store?store.findSync({path}):readInstalledOfflinePacks().find(x=>x.path===path);
    const packs=window.CosmicOfflinePacks;
    if(target&&packs&&target.path===packs.GEOMETRY_OFFLINE.catalog)await packs.removeGeometryOfflinePack();
    const remaining=store?(await store.remove(path),store.getAllSync()):readInstalledOfflinePacks().filter(x=>x.path!==path);
    const cache=await getOfflinePackCache();
    if(cache&&target){
      const referenced=new Set();
      for(const x of remaining){
        if(Array.isArray(x.assets))for(const a of x.assets)referenced.add(a);
        if(x.url)referenced.add(x.url);
        if(x.sameOriginUrl)referenced.add(x.sameOriginUrl);
      }
      for(const asset of (Array.isArray(target.assets)?target.assets:[target.url,target.sameOriginUrl].filter(Boolean))){
        if(!referenced.has(asset))await cache.delete(asset);
      }
    }
    if(!store)localStorage.setItem(OFFLINE_PACK_KEY,JSON.stringify(remaining));
    toast('Removed '+String(target?.name||'pack')+' from offline packs.');
    refreshOfflinePacksPanel();
  }catch(e){
    toast(e?.message||'Could not remove offline pack.');
  }
}

function toast(t){const x=document.createElement('div');x.className='cc-toast';x.setAttribute('role','status');x.textContent=t;document.body.appendChild(x);setTimeout(()=>x.remove(),2400)}
async function json(url,fallback){try{const r=await fetch(url,{cache:'no-store'});return r.ok?await r.json():fallback}catch(_){return fallback}}
function readUpdateCards(root){
 return [...(root?.querySelectorAll('.update')||[])].map(el=>({
  date:(el.querySelector('.update-date')?.textContent||'').trim()||'Latest',
  title:(el.querySelector('h2')?.textContent||'').trim(),
  text:[...el.querySelectorAll('p, li')].map(part=>part.textContent.trim()).filter(Boolean).join(' · ')
 })).filter(card=>card.title);
}
async function loadUpdates(){
 // Production builds carry the same archive cards in the authenticated home
 // document. A cloaked child does not need a second HTML request to render.
 const bundled=readUpdateCards(document.getElementById('cosmic-command-center-updates')?.content);
 if(bundled.length)return bundled;
 // Keep source checkouts and older unbundled HTML working as before.
 try{
  const r=await fetch(BASE+'pages/lessons/updates.html?v='+Date.now(),{cache:'no-store'});
  return r.ok?readUpdateCards(new DOMParser().parseFromString(await r.text(),'text/html')):[];
 }catch(_){return [];}
}
function id(x){return x.kind==='game'&&/(?:^|\/)Krillion\/index\.html(?:[?#]|$)/i.test(x.path||'')?'game:krillion':(x.kind+':'+x.name).toLowerCase()}
function normalize(x,k){return {...x,kind:k,category:x.category||'Uncategorized'}}
function all(){return items}
function findItem(key){return items.find(x=>id(x)===key)}
function resolveLaunchTarget(x){const raw=String(x?.path||'');const entry=String(x?.entry||'');if(/^https?:\/\//i.test(raw))return new URL(raw+entry,location.href).href;return new URL(BASE+raw.replace(/^\/+/, '')+entry,location.href).href}
function gameUrl(x){if(x?.pokiSlug&&window.CosmicPokiCatalog)return window.CosmicPokiCatalog.launcherUrl(x,new URL(BASE+'pages/lessons/',location.origin));const u=new URL(BASE+'pages/lessons/game-shell.html',location.origin);u.searchParams.set('game',resolveLaunchTarget(x));u.searchParams.set('shell','cosmic-loader-v11-recovery-rearm');u.searchParams.set('name',x?.name||'Cosmic Game');return u.href}
function appUrl(x){const u=new URL(BASE+'apps/app.html',location.origin);u.searchParams.set('url',resolveLaunchTarget(x));u.searchParams.set('name',x?.name||'Cosmic App');return u.href}
function record(x){const p=profile(),key=id(x);p.recent=[key,...p.recent.filter(v=>v!==key)].slice(0,16);p.stats[key]=p.stats[key]||{opens:0};p.stats[key].opens++;p.stats[key].lastOpened=Date.now();p.session={lastItem:key,lastOpened:Date.now()};if((isAranProfile()?readActivityIndex().length:Object.keys(p.stats).length)>=10&&!p.starlightUnlocked){p.starlightUnlocked=true;p.theme='starlight';toast('✦ Starlight theme unlocked')}persistActivity(p,key)}
function hasVerifiedEntryAccess(){try{const account=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null');return sessionStorage.getItem('cosmicGamesUnlocked')==='1'&&sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'&&!!account?.username&&!!(account.account_token||account.accountToken);}catch(_){return false;}}
function launch(x){
  if(!x)return;
  if(isOfflineMode()){
    if(x.kind==='game'){
      const installedPack=findInstalledOfflinePackForItem(x);
      if(installedPack){void openOfflinePack(installedPack);return;}
    }
    toast('You are offline — only installed offline game packs can be played from Command Center.');
    return;
  }
  if(!hasVerifiedEntryAccess()){warp();return;}
  record(x);
  location.href=x.kind==='game'?gameUrl(x):appUrl(x);
}
function modal(title,html){const m=document.getElementById('cc-modal');m.querySelector('.cc-dialog').innerHTML='<button id="cc-close" class="cc-btn" style="float:right">×</button>'+html;m.classList.add('show');m.querySelector('#cc-close').onclick=()=>m.classList.remove('show');return m}
function pin(x){const p=profile(),key=id(x),i=p.favorites.indexOf(key);if(i>=0)p.favorites.splice(i,1);else p.favorites.unshift(key);write(p);render()}
function mini(x,pinable){const p=profile(),pinned=p.favorites.includes(id(x));return '<article class="cc-item"><b>'+safe(window.CosmicPokiCatalog?.displayName(x)||x.name)+'</b><small>'+safe(x.kind)+' • '+safe(x.category)+'</small><button class="cc-btn" data-launch="'+safe(id(x))+'">Launch</button><button class="cc-btn" data-detail="'+safe(id(x))+'">Details</button>'+(pinable?'<button class="cc-btn" data-pin="'+safe(id(x))+'">'+(pinned?'★ Pinned':'☆ Pin')+'</button>':'')+'</article>'}
function action(a){
  if(isOfflineMode()&&['games','apps','settings','warp','doctor'].includes(a)){
    toast('Offline Mode: only the Command Center and installed offline game packs are available.');
    return;
  }
  if(a==='games')location.href=BASE+'pages/lessons/lessons.html';
  else if(a==='apps')location.href=BASE+'apps/apps.html';
  else if(a==='settings')location.href=BASE+'settings/settings.html';
  else if(a==='warp')warp();
  else if(a==='missions')missions();
  else if(a==='profile')profileModal();
  else if(a==='performance')performanceModal();
  else if(a==='quick')quick();
  else if(a==='doctor')location.href=BASE+'cosmic-doctor.html';
}
function warp(){
  // Warp is a protected navigation. Re-run Cosmic Entry and the administrator
  // password gate before returning to the dashboard to perform the random launch.
  try{
    const resume=new URL(BASE+'index.html?cosmicWarp=resume',location.href);
    sessionStorage.setItem('cosmicPendingProtectedDestinationV1',resume.href);
    sessionStorage.setItem('cosmicWarpRequireAdminV1','1');
    sessionStorage.removeItem('cosmicGamesUnlocked');
    sessionStorage.removeItem('cosmicGamesAccessGrantedV1');
    sessionStorage.removeItem('cosmicGuestModeV1');
  }catch(_){}
  location.href=new URL(BASE+'pages/lessons/lessons.html',location.href).href;
}
function performWarp(){
  if(!items.length){toast('No Warp targets are available yet.');return;}
  const x=items[Math.floor(Math.random()*items.length)];
  toast('⌁ Warp target: '+x.name);
  setTimeout(()=>launch(x),450);
}
function detail(x){const p=profile(),s=p.stats[id(x)]||{};const m=modal('Item Details<h2>'+safe(window.CosmicPokiCatalog?.displayName(x)||x.name)+'</h2><p>'+safe(x.kind)+' • '+safe(x.category)+'</p><p>'+safe(x.description||'No description is listed for this item yet.')+'</p><p style="color:#8199a5;font-size:.7rem">Opened '+(s.opens||0)+' time(s).</p><button class="cc-btn primary" id="cc-detail-launch">Launch</button>');m.querySelector('#cc-detail-launch').onclick=()=>launch(x)}
function missions(){const defs=[['3 Quick Games',['2048','3Dash','Among Us']],['Study Break',['Cosmic AI']],['Weekend Challenge',['Smash Karts','Snow Rider 3D']]];const html='<h2>Cosmic Missions</h2>'+defs.map((d,i)=>'<button class="cc-quick" style="width:100%;margin:4px 0" data-mission="'+i+'"><b>'+safe(d[0])+'</b><br><small>'+safe(d[1].join(' • '))+'</small></button>').join('');const m=modal('',html);m.querySelectorAll('[data-mission]').forEach(b=>b.onclick=()=>{const names=defs[Number(b.dataset.mission)][1],x=names.map(n=>items.find(y=>y.name.toLowerCase()===n.toLowerCase())).filter(Boolean)[0];if(x)launch(x);else toast('No mission items found')})}
function profileModal(){const p=profile();const m=modal('<h2>Local Cosmic Profile</h2><p>Stored only on this device. No account is required.</p><label>Name<input id="cc-name" value="'+safe(p.localName||user())+'" maxlength="28" style="width:100%;padding:9px;background:#02080d;color:white;border:1px solid #2dccff;border-radius:8px"></label><br><button class="cc-btn primary" id="cc-save">Save</button>');m.querySelector('#cc-save').onclick=()=>{const q=profile();q.localName=m.querySelector('#cc-name').value.trim()||user();write(q);m.classList.remove('show');render()}}
function performanceModal(){const current=load('cosmicPerformanceModeV1','Balanced');const m=modal('<h2>Adaptive Performance</h2><p>Low reduces animation and effects. Balanced keeps the normal Cosmic experience. Full keeps visual effects enabled.</p>'+['Low','Balanced','Full'].map(x=>'<button class="cc-btn '+(x===current?'primary':'')+'" data-mode="'+x+'" style="width:100%;margin:4px 0;text-align:left">'+x+'</button>').join(''));m.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{save('cosmicPerformanceModeV1',b.dataset.mode);document.documentElement.style.scrollBehavior=b.dataset.mode==='Low'?'auto':'smooth';m.classList.remove('show');toast('Performance mode: '+b.dataset.mode)})}
function quick(){const m=modal('<h2>Quick Actions</h2><div class="cc-grid">'+[['games','Open Games'],['apps','Open Apps'],['warp','Warp Me Somewhere'],['missions','Missions'],['profile','Local Profile'],['performance','Performance'],['settings','Settings']].map(x=>'<button class="cc-quick" data-q="'+x[0]+'">'+x[1]+'</button>').join('')+'</div>');m.querySelectorAll('[data-q]').forEach(b=>b.onclick=()=>{m.classList.remove('show');action(b.dataset.q)})}
// This explicit control opens the Games dashboard; Auto Cloak's initial
// destination is still Command Center.
function dashboardTarget(){return new URL(BASE+'pages/lessons/lessons.html',location.origin).href}
function showPopupBlockedNotice(type){
  const mode=type==='blank'?'About:Blank':'Blob';
  const m=modal('', '<h2>Popups are blocked</h2><p>Cosmic Auto Cloak needs popups to open its cloaked window.</p><p><b>Allow popups for Cosmic</b> in your browser, then press <b>Try Again</b>.</p><p style="color:#8199a5;font-size:.78rem">In Chrome, use the pop-up blocked icon in the address bar or Site settings and allow pop-ups for this site.</p><div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px"><button class="cc-btn" id="cc-popup-cancel">Not now</button><button class="cc-btn primary" id="cc-popup-retry">Try Again</button></div>');
  m.querySelector('#cc-popup-cancel').onclick=()=>m.classList.remove('show');
  m.querySelector('#cc-popup-retry').onclick=()=>{
    m.classList.remove('show');
    const ok=launchCloakShell(type);
    if(!ok) showPopupBlockedNotice(type);
  };
  return m;
}
function commandCenterShellUrl(type){const u=new URL(location.href);u.searchParams.set(CLOAK_SHELL_PARAM,'1');u.searchParams.set(CLOAK_MODE_PARAM,type);return u.href}
// The initial ICO is a fallback while the child loads. Publish the embedded PNG
// on its trusted reply so the browser sees a distinct favicon candidate.
function cloakShellHtml(commandCenterUrl,entryUrl,cachedOffline=false){
 const parsedTarget=new URL(commandCenterUrl);
 const trustedOrigin=JSON.stringify(parsedTarget.origin);
 const siteBase=parsedTarget.hostname.endsWith('.github.io')?'/cosmic/':'/';
 const iconBase=parsedTarget.origin+siteBase;
 const shellIcons=typeof window!=='undefined'&&window.CosmicShellIcons||{};
 let presetId='';
 try{presetId=localStorage.getItem('savedCloak')||'';}catch(_){}
 const initialIcon=(Object.hasOwn(shellIcons,presetId)?shellIcons[presetId]:shellIcons.default)||iconBase+'favicon.ico';
 const panicUrl=JSON.stringify(parsedTarget.origin+siteBase+'scripts/cosmic-panic.js?v=panic-v1');
 const calcUrl=JSON.stringify(parsedTarget.origin+siteBase+'scripts/calculus-learning.js?v=3');
 const dashboard=JSON.stringify(entryUrl);
 const target=JSON.stringify(commandCenterUrl);
 return '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cosmic</title><link id="cosmic-shell-cloak-icon" rel="shortcut icon" type="image/x-icon" href="' + initialIcon + '"><style>html,body{margin:0;width:100%;height:100%;background:#02070b;overflow:hidden}iframe{display:block;border:0;width:100%;height:100%;background:#02070b}</style></head><body><iframe id="cosmic-frame" allow="fullscreen; autoplay; gamepad" allowfullscreen></iframe><script>(function(){const frame=document.getElementById("cosmic-frame");if(typeof document.addEventListener==="function"){const blockKey=function(e){const k=String(e.key||"").toUpperCase(),c=String(e.code||"").toUpperCase(),cm=Boolean(e.ctrlKey||e.metaKey),sh=Boolean(e.shiftKey),al=Boolean(e.altKey);if(k==="F12"||c==="F12"||k==="F7"||c==="F7"||(cm&&sh&&"IJCKEMSPUA".indexOf(k)>=0)||(e.metaKey&&al&&"IJCUKS".indexOf(k)>=0)||(cm&&!al&&(k==="U"||k==="S"))){e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();return false;}};const blockCtx=function(e){e.preventDefault();e.stopPropagation();if(typeof e.stopImmediatePropagation==="function")e.stopImmediatePropagation();return false;};const blockRight=function(e){if(e.button===2)return blockCtx(e);};document.addEventListener("keydown",blockKey,true);document.addEventListener("keypress",blockKey,true);document.addEventListener("contextmenu",blockCtx,true);document.addEventListener("mousedown",blockRight,true);if(typeof window.addEventListener==="function"){window.addEventListener("keydown",blockKey,true);window.addEventListener("contextmenu",blockCtx,true);}}const trustedOrigin='+trustedOrigin+';const dashboard='+dashboard+';const cachedOffline='+cachedOffline+';const panicUrl='+panicUrl+';const calcUrl='+calcUrl+';let iconSequence=0;let lastShellIconKey="";let readySent=false;let fallbackStarted=false;function notifyOpenerReady(){if(readySent)return;if(cachedOffline){try{if(frame.contentDocument?.documentElement?.dataset.cosmicCachedOffline!=="1")return;}catch(_){return;}}readySent=true;try{if(window.opener&&window.opener!==window&&!window.opener.closed){window.opener.postMessage({type:"cosmic-cloak-shell-ready"},trustedOrigin);}}catch(_){}}function injectFromFrame(){if(fallbackStarted||(window.__COSMIC_PANIC__&&window.__COSMIC_DEVTOOLS_GUARD__))return;let fw=null;try{fw=frame&&frame.contentWindow;if(!fw||typeof fw.fetch!=="function")return;}catch(_){return;}fallbackStarted=true;if(!window.__COSMIC_PANIC__){fw.fetch(panicUrl,{credentials:"same-origin"}).then(r=>r.ok?r.text():"").then(code=>{if(!code||window.__COSMIC_PANIC__)return;const s=document.createElement("script");s.textContent=code;(document.body||document.head||document.documentElement).appendChild(s);}).catch(()=>{});}if(!window.__COSMIC_DEVTOOLS_GUARD__){fw.fetch(calcUrl,{credentials:"same-origin"}).then(r=>r.ok?r.text():"").then(code=>{if(!code||window.__COSMIC_DEVTOOLS_GUARD__)return;const s=document.createElement("script");s.setAttribute("data-calculus-learning","");s.textContent=code;(document.body||document.head||document.documentElement).appendChild(s);}).catch(()=>{});}}function applyShellIcon(href,fallback){var key=JSON.stringify([href,fallback]);if(key===lastShellIconKey)return;lastShellIconKey=key;var sequence=++iconSequence;var base=' + JSON.stringify(iconBase) + ';var icons=' + JSON.stringify(shellIcons) + ';var original=icons.default||base+"favicon.ico";var path=base+"imgs/tab-icons/";var next=original;var safeFallback=/^data:image\\/(?:png|svg\\+xml)[;,]/.test(fallback)?fallback:"";if(href.startsWith(path)){var name=href.slice(path.length);if(/^[a-z]{1,24}\\.png$/.test(name))next=icons[name.slice(0,-4)]||safeFallback||original;}else if(/^data:image\\/(?:png|svg\\+xml)[;,]/.test(href)){next=href;}var prior=document.getElementById("cosmic-shell-cloak-icon");if(prior&&prior.dataset.cloakApplied===next){prior.onerror=function(){if(sequence===iconSequence&&safeFallback){prior.onerror=null;prior.removeAttribute("type");prior.href=safeFallback;}};return;}var icon=document.createElement("link");icon.id="cosmic-shell-cloak-icon";icon.rel="shortcut icon";var candidate=next;if(next!==original&&next.startsWith("data:image/x-icon;base64,")){try{var png=atob(next.split(",")[1]).slice(22);if(png.charCodeAt(0)===137&&png.slice(1,4)==="PNG")candidate="data:image/png;base64,"+btoa(png);}catch(e){}}if(!candidate.startsWith("data:")||candidate.startsWith("data:image/x-icon;"))icon.type="image/x-icon";else if(candidate.startsWith("data:image/png;"))icon.type="image/png";icon.dataset.cloakApplied=next;icon.href=candidate;icon.onerror=function(){if(sequence===iconSequence&&safeFallback){icon.onerror=null;icon.removeAttribute("type");icon.href=safeFallback;}};if(prior)prior.remove();document.head.appendChild(icon);}function requestCloak(){try{if(frame&&frame.contentWindow)frame.contentWindow.postMessage({type:"cosmic-request-tab-cloak"},trustedOrigin);}catch(_){}}window.addEventListener("message",function(e){if(!frame||e.source!==frame.contentWindow||e.origin!==trustedOrigin)return;const data=e.data||{};if(data.type==="cosmic-dashboard"){frame.src=dashboard;return;}if(data.type!=="cosmic-tab-cloak")return;const enabled=data.enabled===true;document.title=enabled&&typeof data.title==="string"?data.title.slice(0,120):"Cosmic";if(!enabled){applyShellIcon("", "");return;}var href=String(data.icon||"");applyShellIcon(href,String(data.fallbackIcon||""));});frame.addEventListener("load",function(){requestCloak();injectFromFrame();notifyOpenerReady();if(typeof setTimeout==="function"){setTimeout(requestCloak,250);setTimeout(requestCloak,900);}});frame.src='+target+';if(!cachedOffline&&typeof setTimeout==="function"){setTimeout(notifyOpenerReady,0);}})();<\/script><script>(function(){if(typeof document.createElement!=="function")return;function loadShellScript(src,attr){const s=document.createElement("script");s.src=src;s.async=false;if(attr)s.setAttribute(attr,"");(document.body||document.head||document.documentElement).appendChild(s);}loadShellScript('+panicUrl+');loadShellScript('+calcUrl+',"data-calculus-learning");})();<\/script></body></html>'
}
function redirectAfterShellReady(popup,mode,cachedOffline,onFailure){
  let redirected=false,fallbackTimer=null,closePoll=null;
  const cleanup=()=>{
    if(typeof window.removeEventListener==='function')window.removeEventListener('message',onReady);
    if(fallbackTimer!==null&&typeof clearTimeout==='function'){clearTimeout(fallbackTimer);fallbackTimer=null;}
    if(closePoll!==null&&typeof clearInterval==='function'){clearInterval(closePoll);closePoll=null;}
  };
  const go=()=>{
    if(redirected)return;
    redirected=true;
    cleanup();
    window.location.replace('https://www.google.com');
  };
  const onReady=(event)=>{
    if(!event||event.source!==popup)return;
    if(event.origin!==location.origin&&event.origin!=='null')return;
    if(event.data?.type!=='cosmic-cloak-shell-ready')return;
    go();
  };
  if(typeof setTimeout!=='function'||typeof window.addEventListener!=='function'){if(!cachedOffline)go();return;}
  window.addEventListener('message',onReady);
  // Offline, leave the only usable tab intact if the popup never loads.
  const onIncomplete=cachedOffline?()=>{cleanup();try{popup.close();}catch(_){}onFailure?.();}:go;
  fallbackTimer=setTimeout(onIncomplete,cachedOffline?30000:mode==='blob'?600:350);
  if(typeof setInterval==='function'){
    closePoll=setInterval(()=>{try{if(popup.closed)onIncomplete();}catch(_){onIncomplete();}},100);
  }
}
function isOfflineCloakLaunch(){
  return window.__COSMIC_OFFLINE_MODE__===true;
}
let offlineAutoCloakAttempted=false;
function tryOfflineAutoCloak(){
  if(offlineAutoCloakAttempted||window.top!==window||isCloakShell()||!isOfflineCloakLaunch())return;
  const pref=autoCloakPreference();
  if(!pref?.enabled||!['blank','blob'].includes(pref.type))return;
  offlineAutoCloakAttempted=true;
  const root=document.getElementById('cc-root');
  if(root)root.inert=true;
  const note=document.createElement('section');
  note.id='cc-offline-cloak-retry';note.className='cc-offline-cloak-retry';
  const text=document.createElement('span');text.setAttribute('role','status');
  const retry=document.createElement('button');retry.className='cc-btn';retry.type='button';retry.textContent='Open offline cloak';
  const fail=()=>{
    retry.disabled=false;
    text.textContent='The offline cloak did not open. Allow pop-ups for Cosmic, then try again.';
    retry.focus();
  };
  const attempt=()=>{
    retry.disabled=true;
    text.textContent='Opening your offline cloak…';
    if(!launchCloakShell(pref.type,fail))fail();
  };
  retry.onclick=attempt;
  note.append(text,retry);document.body.appendChild(note);
  attempt();
  window.addEventListener('cosmic-account-authenticated',()=>{
    note.remove();
    if(root)root.inert=false;
  },{once:true});
}
function launchCloakShell(type,onFailure){
  const commandCenterUrl=commandCenterShellUrl(type);
  const cachedOffline=isOfflineCloakLaunch();
  const entryUrl=cachedOffline?new URL(BASE+'?cosmicCloakShell=1',location.origin).href:dashboardTarget();
  const html=cloakShellHtml(commandCenterUrl,entryUrl,cachedOffline);
  if(type==='blank'){
    const win=window.open('about:blank','_blank');
    if(!win||win.closed){
      return false;
    }
    try{
      window.CosmicMountBlankCloakShell(win,html);
    }catch(_){
      try{win.close();}catch(__){}
      return false;
    }
    redirectAfterShellReady(win,'blank',cachedOffline,onFailure);
    return true;
  }
  const blobUrl=URL.createObjectURL(new Blob([html],{type:'text/html'}));
  const win=window.open(blobUrl,'_blank');
  if(!win||win.closed){
    URL.revokeObjectURL(blobUrl);
    return false;
  }
  setTimeout(()=>URL.revokeObjectURL(blobUrl),120000);
  redirectAfterShellReady(win,'blob',cachedOffline,onFailure);
  return true;
}
function cloak(type){
  if(!window.CosmicAutoCloak?.canTurnOff())return;
  if(!launchCloakShell(type))showPopupBlockedNotice(type);
}
function fitNewsViewport(feed){
 if(!feed)return;
 const cards=[...feed.querySelectorAll('article')];
 if(!cards.length){feed.style.maxHeight='';return;}
 const visibleCount=Math.min(4,cards.length);
 const gap=parseFloat(getComputedStyle(feed).rowGap)||8;
 const contentHeight=cards.slice(0,visibleCount).reduce((height,card)=>height+card.getBoundingClientRect().height,0);
 const targetHeight=contentHeight+gap*Math.max(0,visibleCount-1)+2;
 // Fit the latest four whole cards where screen space allows; constrain the feed on small screens.
 feed.style.maxHeight=Math.min(Math.max(1,window.innerHeight*.7),640,targetHeight)+'px';
}
function updateFeaturedCard(){
 const root=document.getElementById('cc-root');
 const card=root?.querySelector('.cc-feature');
 if(!card)return;
 const pool=items.filter(x=>x.featured).length?items.filter(x=>x.featured):items.slice(0,8);
 const item=pool[featured%Math.max(1,pool.length)]||items[0];
 const title=card.querySelector('h2');
 const description=card.querySelector('p');
 const launchButton=card.querySelector('#cc-feature-launch');
 if(title)title.textContent=item?.name||'Explore Cosmic';
 if(description)description.textContent=item?.description||'A rotating pick from the Cosmic library.';
 if(launchButton)launchButton.onclick=()=>{if(item)launch(item);};
}
function ensureOfflinePlayerContainer(){
 let player=document.getElementById('cc-offline-player');
 if(player)return player;
 player=document.createElement('div');
 player.id='cc-offline-player';
 player.className='cc-player';
 player.innerHTML='<section class="cc-player-window" role="dialog" aria-modal="true" aria-labelledby="cc-player-title"><div class="cc-player-bar"><div class="cc-player-meta"><strong id="cc-player-title">Offline Game</strong><span id="cc-player-status" role="status"></span></div><div class="cc-player-controls"><button type="button" class="cc-btn" id="cc-player-report" aria-label="Report this game" title="Report this game">⚠</button><button type="button" class="cc-btn" id="cc-player-mute" aria-label="Mute game sound" title="Mute game sound">🔊</button><button type="button" class="cc-btn" id="cc-player-reload">Reload</button><button type="button" class="cc-btn" id="cc-player-fullscreen">Fullscreen</button><button type="button" class="cc-btn" id="cc-player-close">'+(isOfflinePacksPage?'← Back to Offline Packs':'← Back to Command Center')+'</button></div></div><iframe id="cc-player-frame" title="Offline game" class="cc-player-frame" allow="fullscreen \'none\'; gamepad; pointer-lock"></iframe></section>';
 document.body.appendChild(player);
 const frame=player.querySelector('#cc-player-frame');
 const surface=player.querySelector('.cc-player-window');
 const fullscreen=player.querySelector('#cc-player-fullscreen');
 player.querySelector('#cc-player-close').onclick=closeOfflinePlayer;
 const report=player.querySelector('#cc-player-report');
 report.hidden=!window.CosmicOfflineReports;
 report.onclick=()=>window.CosmicOfflineReports?.open(activeOfflinePlayer,surface);
 const sound=player.querySelector('#cc-player-mute');
 player.cosmicSound=window.CosmicGameAudio?.setupButton(sound,frame,toast);
 sound.hidden=!player.cosmicSound;
 player.querySelector('#cc-player-reload').onclick=()=>{if(frame.src&&frame.src!=='about:blank')frame.src=frame.src;};
 fullscreen.onclick=async()=>{
   try{
     if(document.fullscreenElement===surface)await document.exitFullscreen();
     else await surface.requestFullscreen();
   }catch(_){toast('Fullscreen is unavailable here. You can keep playing in the window.');}
 };
 document.addEventListener('fullscreenchange',()=>{fullscreen.textContent=document.fullscreenElement===surface?'Exit fullscreen':'Fullscreen';});
 return player;
}
function filterOfflinePackRows(){
 const store=offlineManifestStore();
 if(store)return store.filter(offlinePackSearchQuery,0,offlinePackVisibleLimit);
 const all=readInstalledOfflinePacks();
 const q=String(offlinePackSearchQuery||'').trim().toLowerCase();
 const matched=q?all.filter(pk=>pk.name.toLowerCase().includes(q)||String(pk.source||'').toLowerCase().includes(q)||String(pk.category||'').toLowerCase().includes(q)):all;
 return {total:matched.length,totalInstalled:all.length,items:matched.slice(0,offlinePackVisibleLimit),hasMore:matched.length>offlinePackVisibleLimit};
}
function offlinePacksBodyMarkup(offline){
 const view=filterOfflinePackRows();
 if(!view.totalInstalled){
  return '<div class="cc-empty">No offline game packs installed yet. '+(offline?'Connect to the internet and open Cosmic Studio to install offline packs.':'Open <a href="'+BASE+'cosmic-studio.html#offline" style="color:#7fe5ff">Cosmic Studio → Offline Game Packs</a> to save games inside Cosmic for offline play.')+'</div>';
 }
 const tools=view.totalInstalled>6?'<div class="cc-pack-tools"><input class="cc-pack-search" id="cc-offline-search" type="search" value="'+safe(offlinePackSearchQuery)+'" placeholder="Search '+view.totalInstalled+' installed offline packs…"><span class="cc-pack-count">Showing '+view.items.length+' of '+view.total+'</span></div>':'';
 const cards=view.items.length?'<div class="cc-row">'+view.items.map(pk=>'<article class="cc-item"><b>'+safe(pk.name)+'</b><small>'+safe(formatPackBytes(pk.bytes))+'</small><small>Game save support varies</small><button class="cc-btn primary" data-play-offline-pack="'+safe(pk.path)+'">Play</button><button class="cc-btn" data-remove-offline-pack="'+safe(pk.path)+'">Remove</button></article>').join('')+'</div>':'<div class="cc-empty">No installed offline packs match “'+safe(offlinePackSearchQuery)+'”.</div>';
 const more=view.hasMore?'<div style="margin-top:8px"><button type="button" class="cc-btn" id="cc-offline-more">Show '+Math.min(OFFLINE_PACK_BATCH,view.total-view.items.length)+' more ('+(view.total-view.items.length)+' remaining)</button></div>':'';
 return tools+cards+more;
}
function refreshOfflinePacksPanel(){
 const panel=document.getElementById('cc-offline-packs');
 if(!panel)return;
 const offline=isOfflineMode();
 const total=readInstalledOfflinePacks().length;
 const countBadge=panel.querySelector('#cc-offline-pack-count');
 if(countBadge)countBadge.textContent='⬇ Installed Offline Game Packs ('+total+')';
 const body=panel.querySelector('#cc-offline-packs-body');
 if(!body)return;
 const activeSearch=document.activeElement?.id==='cc-offline-search';
 const selStart=activeSearch?document.activeElement.selectionStart:null;
 body.innerHTML=offlinePacksBodyMarkup(offline);
 if(activeSearch){
  const input=body.querySelector('#cc-offline-search');
  if(input){input.focus();if(selStart!==null)try{input.setSelectionRange(selStart,selStart);}catch(_){}}
 }
 const bannerCount=document.querySelector('.cc-offline-banner .cc-tag');
 if(bannerCount)bannerCount.textContent=total+' pack'+(total===1?'':'s');
}
function gamePacksPanel(offline){
 const installedPacks=readInstalledOfflinePacks();
 return '<section class="cc-panel" id="cc-offline-packs"><div class="cc-head" style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap"><span id="cc-offline-pack-count">⬇ Installed Offline Game Packs ('+installedPacks.length+')</span>'+'<a class="cc-btn" id="cc-offline-studio" '+(offline?'hidden ':'')+'href="'+BASE+'cosmic-studio.html#offline" style="font-size:.66rem;padding:5px 10px">+ Manage in Studio</a>'+'</div><div class="cc-body" id="cc-offline-packs-body">'+offlinePacksBodyMarkup(offline)+'</div></section>';
}
function bindOfflinePacksPanel(){
const offlinePanelEl=document.getElementById('cc-offline-packs');
if(offlinePanelEl){
 offlinePanelEl.addEventListener('click',e=>{
  const playBtn=e.target.closest('[data-play-offline-pack]');
  if(playBtn){
   const pk=findInstalledOfflinePackForItem({path:playBtn.dataset.playOfflinePack})||readInstalledOfflinePacks().find(x=>x.path===playBtn.dataset.playOfflinePack);
   if(pk)void openOfflinePack(pk);
   return;
  }
  const removeBtn=e.target.closest('[data-remove-offline-pack]');
  if(removeBtn){
   void removeInstalledOfflinePack(removeBtn.dataset.removeOfflinePack);
   return;
  }
  if(e.target.closest('#cc-offline-more')){
   offlinePackVisibleLimit+=OFFLINE_PACK_BATCH;
   refreshOfflinePacksPanel();
  }
 });
 offlinePanelEl.addEventListener('input',e=>{
  if(e.target?.id==='cc-offline-search'){
   offlinePackSearchQuery=e.target.value;
   offlinePackVisibleLimit=OFFLINE_PACK_BATCH;
   refreshOfflinePacksPanel();
  }
 });
}
}
function renderOfflinePacksPage(root){
 if(document.getElementById('cc-offline-packs')){
  refreshOfflinePacksPanel();
  const studioLink=document.getElementById('cc-offline-studio');
  if(studioLink)studioLink.hidden=isOfflineMode();
  return;
 }
 const home=BASE+'index.html'+(isCloakShell()?'?cosmicCloakShell=1':'');
 root.innerHTML='<div class="cc-shell"><header class="cc-top"><div class="cc-brand"><img class="cc-logo" src="'+BASE+'imgs/cosmic.png" alt=""><div><h1>Offline Packs</h1><p>Games and music saved on this device</p></div></div><a class="cc-btn" href="'+home+'">← Command Center</a></header><main class="cc-pack-hub">'+gamePacksPanel(isOfflineMode())+'<section class="cc-panel" id="cc-music-packs"><div class="cc-head">Installed Offline Music Packs</div><div class="cc-body" id="cc-music-packs-body"></div></section></main></div>';
 bindOfflinePacksPanel();
 window.__COSMIC_COMMAND_CENTER_RENDERED__=true;
 window.dispatchEvent(new CustomEvent('cosmic-command-center-rendered'));
}
function render(){
const root=document.getElementById('cc-root');
if(!root)return;
ensureOfflinePlayerContainer();
// Keep the mounted tour panel and its event handlers across dashboard rebuilds.
if(isOfflinePacksPage){renderOfflinePacksPage(root);return;}
const weeklyPanel=root.querySelector('#cosmic-weekly-highlights');
const existingNewsFeed=root.querySelector('.cc-news');
if(existingNewsFeed)newsScrollTop=existingNewsFeed.scrollTop;
const p=profile();
const offline=isOfflineMode();
const installedPacks=readInstalledOfflinePacks();
const pin=p.favorites.map(findItem).filter(Boolean);
const recent=p.recent.map(findItem).filter(Boolean);
const pool=items.filter(x=>x.featured).length?items.filter(x=>x.featured):items.slice(0,8);
const f=pool[featured%Math.max(1,pool.length)]||items[0];
const pref=autoCloakPreference();
const showQuickLaunch=window.CosmicAutoCloak?.canTurnOff()&&!pref.enabled&&!offline;
const offlineBanner=offline?'<section class="cc-offline-banner" role="status"><div><strong>● Offline Mode</strong><span>You have no internet connection. Only the Command Center and Offline Packs are available; game saves depend on the game and browser. Cosmic profile data syncs separately when online.</span></div><span class="cc-tag">'+(installedPacks.length+' pack'+(installedPacks.length===1?'':'s'))+'</span></section>':'';
const shellBar=isCloakShell()&&!offline?'<section class="cc-dashboard-bar"><div><strong>Cosmic is running in cloak mode</strong><span>Choose Cosmic Dashboard to continue to the Cosmic entry screen in this same cloaked tab.</span></div><a class="cc-dashboard-btn" id="cc-dashboard" href="'+dashboardTarget()+'">Cosmic Dashboard</a></section>':'';

const quickLaunch=showQuickLaunch?'<section class="cc-launch"><div class="cc-launch-head"><p class="cc-launch-kicker">Quick Launch</p><h2>Choose how to open Cosmic</h2><p>Use the same launch modes from the classic Cosmic home screen, now built directly into the Command Center.</p></div><div class="cc-launch-body"><div class="cc-cloak-grid"><button class="cc-cloak-btn" id="cc-blank"><strong>About:Blank Cloak</strong><span>Open Cosmic in a clean about:blank launcher. Some browsers hide its tab icon; use Blob for an icon. Popups must be allowed.</span></button><button class="cc-cloak-btn" id="cc-blob"><strong>Blob Cloak</strong><span>Open Cosmic through a temporary Blob URL launcher, which can show a tab icon. Popups must be allowed.</span></button></div><a class="cc-no-cloak" href="'+BASE+'pages/lessons/lessons.html">Open Cosmic without cloak</a></div></section>':'';

const offlinePacksButton='<div class="cc-pack-launch"><a class="cc-dashboard-btn" id="cc-offline-packs-link" href="'+packsPageHref()+'">Offline Packs</a></div>';

const offlineAttr=offline?' data-offline-disabled="1"':'';

root.innerHTML='<div class="cc-shell"><header class="cc-top"><div class="cc-brand"><img class="cc-logo" src="'+BASE+'imgs/cosmic.png"><div><h1>Cosmic</h1><p>'+safe(p.localName||user())+' • '+gameCount+' g-mes'+(offline?' • Offline':'')+'</p></div></div><div class="cc-actions"><button class="cc-btn primary" data-action="games"'+offlineAttr+'>Games</button><button class="cc-btn" data-action="apps"'+offlineAttr+'>Apps</button><button class="cc-btn" data-action="warp"'+offlineAttr+'>⌁ Warp</button><button class="cc-btn" data-action="quick">⌘ Quick Actions</button><button class="cc-btn" data-action="settings"'+offlineAttr+'>Settings</button>'+(isDev()?'<button class="cc-btn" data-action="doctor"'+offlineAttr+'>Cosmic Doctor</button>':'')+'</div></header>'+offlineBanner+shellBar+quickLaunch+'<main class="cc-layout"><div style="display:flex;flex-direction:column;gap:14px">'+offlinePacksButton+'<section class="cc-panel"><div class="cc-feature"><span class="cc-tag">Featured</span><h2>'+safe(f?.name||'Explore Cosmic')+'</h2><p>'+safe(f?.description||'A rotating pick from the Cosmic library.')+'</p><div><button class="cc-btn primary" id="cc-feature-launch">Launch</button> <button class="cc-btn" id="cc-next">Next</button></div></div></section><section class="cc-panel"><div class="cc-head">Continue where you left off</div><div class="cc-body" id="cc-continue"></div></section><section class="cc-panel"><div class="cc-head">★ Pinned</div><div class="cc-body">'+(pin.length?'<div class="cc-row">'+pin.slice(0,10).map(x=>mini(x,true)).join('')+'</div>':'<div class="cc-empty">Pin games and apps to keep them here.</div>')+'</div></section><section class="cc-panel"><div class="cc-head">↻ Recently Opened</div><div class="cc-body">'+(recent.length?'<div class="cc-row">'+recent.slice(0,10).map(x=>mini(x,false)).join('')+'</div>':'<div class="cc-empty">Your recent launches will appear here.</div>')+'</div></section></div><div style="display:flex;flex-direction:column;gap:14px"><section class="cc-panel"><div class="cc-head">Updates</div><div class="cc-body"><div class="cc-news" tabindex="0" role="region" aria-label="Cosmic updates history">'+(news.length?news.map(n=>'<article><span>'+safe(n.date)+'</span><b>'+safe(n.title)+'</b><p>'+safe(n.text)+'</p></article>').join(''):'<div class="cc-empty">Updates are unavailable right now.</div>')+'</div><p class="cc-news-hint">Newest updates appear first · scroll down for past updates'+(offline?'':' · <a href="'+BASE+'pages/lessons/updates.html">View all updates</a>')+'</p></div></section><section class="cc-panel"><div class="cc-head">Quick Actions</div><div class="cc-body"><div class="cc-grid"><button class="cc-quick" data-action="warp"'+offlineAttr+'>⌁ Random Warp</button><button class="cc-quick" data-action="missions">✦ Missions</button><button class="cc-quick" data-action="profile">◉ Local Profile</button><button class="cc-quick" data-action="performance">⚙ Performance</button></div></div></section></div></main><div class="cc-footer"></div></div><div id="cc-modal" class="cc-modal"><div class="cc-dialog"></div></div>';

const weeklyMain=root.querySelector('.cc-shell > main.cc-layout');
if(weeklyPanel&&weeklyMain)weeklyMain.parentNode.insertBefore(weeklyPanel,weeklyMain);

const newsFeed=root.querySelector('.cc-news');
if(newsFeed){
  fitNewsViewport(newsFeed);
  newsFeed.scrollTop=newsScrollTop;
  newsFeed.addEventListener('scroll',()=>{newsScrollTop=newsFeed.scrollTop},{passive:true});
}
const cont=document.getElementById('cc-continue');
const last=p.session?.lastItem?findItem(p.session.lastItem):null;
cont.innerHTML=last?'<div class="cc-item"><b>'+safe(last.name)+'</b><small>'+safe(last.kind)+' • '+(p.session.lastOpened?new Date(p.session.lastOpened).toLocaleString():'recently')+'</small><button class="cc-btn primary" id="cc-continue">Continue</button></div>':'<div class="cc-empty">Nothing to restore yet. Open something and Cosmic will remember it.</div>';
if(last)document.getElementById('cc-continue').onclick=()=>launch(last);
root.querySelectorAll('[data-action]').forEach(b=>b.onclick=()=>action(b.dataset.action));
root.querySelectorAll('[data-launch]').forEach(b=>b.onclick=()=>launch(findItem(b.dataset.launch)));
root.querySelectorAll('[data-detail]').forEach(b=>b.onclick=()=>detail(findItem(b.dataset.detail)));
root.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>pin(findItem(b.dataset.pin)));
document.getElementById('cc-feature-launch').onclick=()=>f&&launch(f);
document.getElementById('cc-next').onclick=()=>{featured++;updateFeaturedCard()};
if(showQuickLaunch){
  document.getElementById('cc-blank').onclick=()=>cloak('blank');
  document.getElementById('cc-blob').onclick=()=>cloak('blob');
}
document.getElementById('cc-offline-packs-link')?.addEventListener('click',openOfflinePacksFromDashboard);
window.__COSMIC_COMMAND_CENTER_RENDERED__=true;
try{window.dispatchEvent(new CustomEvent('cosmic-command-center-rendered'));}catch(_){}
}
function registryPreview(){
  if(!commandCenterDeveloper())return;
  let box=document.getElementById('cosmic-registry-preview');if(!box){box=document.createElement('div');box.id='cosmic-registry-preview';box.style.cssText='position:fixed;inset:0;z-index:2147483005;display:none;place-items:center;background:rgba(0,0,0,.78);padding:20px';box.innerHTML='<div style="width:min(760px,95vw);max-height:90vh;overflow:auto;background:#07131a;color:#fff;border:1px solid #2dccff;border-radius:20px;padding:22px"><button id="crp-close" style="float:right">×</button><h2 style="color:#2dccff">Registry Entry Preview</h2><textarea id="crp-json" style="width:100%;height:240px;background:#02070b;color:#fff;border:1px solid #2dccff;border-radius:10px;padding:10px" placeholder="{&quot;name&quot;:&quot;My Game&quot;,&quot;path&quot;:&quot;pages/lessons/My Game/&quot;,&quot;category&quot;:&quot;Arcade&quot;,&quot;tags&quot;:[&quot;keyboard&quot;]}"></textarea><button id="crp-preview" style="margin-top:10px">Preview & Validate</button><pre id="crp-result" style="white-space:pre-wrap"></pre></div>';document.body.appendChild(box);box.querySelector('#crp-close').onclick=()=>box.style.display='none';box.querySelector('#crp-preview').onclick=()=>{try{const x=JSON.parse(box.querySelector('#crp-json').value);const valid=!!x.name&&!!x.path;box.querySelector('#crp-result').textContent=valid?'✓ Valid entry\n\n'+JSON.stringify({name:x.name,category:x.category||'Arcade',tags:x.tags||[],path:x.path,image:x.image||''},null,2):'✕ Missing required name or path';}catch(e){box.querySelector('#crp-result').textContent='✕ Invalid JSON: '+e.message;}};}box.style.display='grid';
}
let ownerAppGeneration=0;
async function refreshOwnerCloudGaming(){
 const generation=++ownerAppGeneration;
 items=items.filter(item=>!(item.kind==='app'&&item.path==='apps/cosmic-cloud-gaming/index.html'));
 render();
 const app=await window.CosmicOwnerApps?.getCloudGaming();
 if(generation!==ownerAppGeneration||!app)return;
 items.push(normalize({...app,path:'apps/'+app.path},'app'));
 render();
}
async function boot(){
 if(window.__COSMIC_ENTRY_CLOAK_LAUNCHED__)return;
 tryOfflineAutoCloak();
 window.addEventListener('cosmic-offline-command-center-ready',tryOfflineAutoCloak);
 // Start preparing the library before waiting on any online dashboard data.
 if(typeof navigator!=='undefined'&&'serviceWorker' in navigator&&!isOfflineMode()&&/^https?:$/.test(location.protocol)){
  registerOfflineShell().catch(()=>{});
 }
 const updates=isOfflinePacksPage?null:loadUpdates();
 if(!isOfflinePacksPage)try{
  const [localData,indexData,appData,pokiData]=await Promise.all([
   json(BASE+'pages/lessons/games.json',[]),
   json(BASE+'pages/lessons/games-search-index.json?build='+COMMAND_CENTER_CATALOG_BUILD,{games:[]}),
   json(BASE+'apps/apps.json',[]),
   json(BASE+'pages/lessons/poki-games.json?v=1',null)
  ]);
  const localGames=Array.isArray(localData)?localData:[];
  const indexedGames=Array.isArray(indexData?.games)?indexData.games:[];
  let dashboardGames;
  if(indexedGames.length){
   const localByName=new Map(localGames.map(game=>[String(game?.name||'').trim().toLowerCase(),game]));
   dashboardGames=indexedGames.map(game=>{
    const local=localByName.get(String(game?.name||'').trim().toLowerCase())||{};
    return normalize({...local,...game,description:game.description||local.description||''},'game');
   });
  }else{
   // Recovery path only: use the larger imported registry if the compact index
   // is unavailable, keeping the dashboard usable during an index outage.
   const imported=await json(BASE+'pages/lessons/ugs-games.json',[]);
   dashboardGames=[...localGames,...(Array.isArray(imported)?imported:[])].map(game=>normalize(game,'game'));
  }
  if(window.CosmicPokiCatalog)dashboardGames=window.CosmicPokiCatalog.merge(dashboardGames,pokiData).map(game=>normalize(game,'game'));
  const apps=Array.isArray(appData)?appData:[];
  gameCount=dashboardGames.length;
  items=[...dashboardGames,...apps.map(x=>normalize(x,'app'))];
 }catch(_){
  items=Array.isArray(items)?items:[];
 }
 if(updates)news=await updates;
 render();
 if(!isOfflinePacksPage)void refreshOwnerCloudGaming();
 offlineManifestStore()?.hydrate?.().then(()=>refreshOfflinePacksPanel()).catch(()=>{});
 if(isOfflinePacksPage && !isOfflineMode())void window.CosmicOfflinePacks?.discoverGeometryOfflinePack?.().then(refreshOfflinePacksPanel).catch(()=>{});
 resetInitialCommandCenterScroll(true);
 window.addEventListener('resize',()=>fitNewsViewport(document.querySelector('.cc-news')),{passive:true});
 setInterval(()=>{if(document.visibilityState==='visible'&&items.length>1){featured++;updateFeaturedCard()}},45000);
 const p=profile();resetInitialCommandCenterScroll(true);
 const params=new URLSearchParams(location.search);
 if(params.get('cosmicWarp')==='resume'){
  params.delete('cosmicWarp');
  history.replaceState(null,'',location.pathname+(params.toString()?'?'+params.toString():'')+location.hash);
  performWarp();return;
 }
 const requestedOfflinePack=params.get('offlinePack');
 if(requestedOfflinePack){
  params.delete('offlinePack');
  history.replaceState(null,'',location.pathname+(params.toString()?'?'+params.toString():'')+location.hash);
  const store=offlineManifestStore();
  if(store?.hydrate)await store.hydrate();
  const targetPack=findInstalledOfflinePackForItem({path:requestedOfflinePack})||readInstalledOfflinePacks().find(pk=>pk.path===requestedOfflinePack);
  if(targetPack)void openOfflinePack(targetPack);
 }
 checkOfflinePackUpdates=window.CosmicOfflinePacks?.startAutomaticUpdates?.({
  base:BASE,onChange:refreshOfflinePacksPanel,isPlaying:path=>activeOfflinePlayer?.path===path
 })||checkOfflinePackUpdates;
 window.addEventListener('online',()=>{
  render();
  if(activeOfflinePlayer){
   const status=document.getElementById('cc-player-status');
   if(status)status.textContent='Offline Pack • Back online — syncing supported Cosmic profile data';
  }
  window.CosmicCloudProfile?.flushOfflineSync?.().then(res=>{
   if(res?.direction==='upload'||res?.direction==='merged'){
    toast('Back online — supported Cosmic profile data synced. Individual game saves may not sync.');
   }
  }).catch(()=>{});
 });
 window.addEventListener('offline',()=>{
  render();
  if(activeOfflinePlayer){
   const status=document.getElementById('cc-player-status');
   if(status)status.textContent='Offline Pack • Game saves depend on this device';
  }
 });
 window.addEventListener('cosmic-offline-command-center-ready',()=>render());
 window.addEventListener('cosmic-account-authenticated',()=>{void refreshOwnerCloudGaming();});
 window.addEventListener('cosmic-account-logged-out',()=>{void refreshOwnerCloudGaming();});
 window.addEventListener('cosmic-account-changed',()=>{void refreshOwnerCloudGaming();});
 window.addEventListener('storage',event=>{if(event.key==='cosmicCloudAccountV1')void refreshOwnerCloudGaming();});
 window.addEventListener('cosmic-cloud-sync-complete',()=>render());
 window.addEventListener('pagehide',()=>flushActiveOfflineSession());
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flushActiveOfflineSession();});

}
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();quick()}if(e.key==='Escape')document.getElementById('cc-modal')?.classList.remove('show')});boot();
})();