(() => {
'use strict';
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features':'/api/cosmic-features';
const $=id=>document.getElementById(id);
function account(){
 try{
  const cloud=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null');
  if(cloud&&cloud.username&&(cloud.account_token||cloud.accountToken))return {username:cloud.username,account_token:cloud.account_token||cloud.accountToken};
 }catch(_){}
 try{
  const username=String(localStorage.getItem('cosmicCurrentUserV1')||'').trim();
  const accounts=JSON.parse(localStorage.getItem('cosmicAccountsV1')||'{}');
  const saved=accounts[username.toLowerCase()]||{};
  const token=saved.accountToken||saved.account_token||saved.token;
  if(username&&token)return {username:saved.username||username,account_token:token};
 }catch(_){}
 return null;
}
async function call(action,extra={}){
 const auth=account();if(!auth)throw new Error('Sign in to read your saved Cosmic Guides.');
 const response=await fetch(API,{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',body:JSON.stringify({action,...extra,...auth})});
 const data=await response.json().catch(()=>({ok:false,error:'invalid-response'}));
 if(!response.ok||!data.ok)throw new Error(data.error||'Cosmic Cloud request failed.');
 return data;
}
function renderBody(body,id){
 const root=$('guide-content');root.replaceChildren();
 const key='cosmicGuideProgressV1:'+id;
 let progress={};try{progress=JSON.parse(localStorage.getItem(key)||'{}')}catch(_){}
 let index=0;
 for(const lineRaw of String(body||'No guide instructions were added.').split(/\r?\n/)){
  const line=lineRaw.trim();if(!line)continue;
  if(/^SPOILER\s*:/i.test(line)){
   const details=document.createElement('details'),summary=document.createElement('summary'),content=document.createElement('p');
   summary.textContent='Spoiler hint · click to reveal';content.textContent=line.replace(/^SPOILER\s*:/i,'').trim();
   details.append(summary,content);root.appendChild(details);continue;
  }
  const step=line.match(/^(?:\d+[.)]|[-*•])\s+(.+)$/);
  if(step){
   const label=document.createElement('label'),check=document.createElement('input'),copy=document.createElement('span');
   label.className='guide-step';check.type='checkbox';check.checked=!!progress[index];copy.textContent=step[1];
   const current=index++;
   check.addEventListener('change',()=>{progress[current]=check.checked;localStorage.setItem(key,JSON.stringify(progress));updateProgress();});
   label.append(check,copy);root.appendChild(label);continue;
  }
  const paragraph=document.createElement('p');paragraph.textContent=line;root.appendChild(paragraph);
 }
 function updateProgress(){
  $('guide-progress').textContent=Object.values(progress).filter(Boolean).length+' of '+index+' steps complete';
 }
 updateProgress();
}
async function load(){
 const id=new URLSearchParams(location.search).get('id');
 if(!id){$('guide-status').textContent='No guide ID was provided.';return;}
 try{
  const result=await call('guide_get',{id}),guide=result.guide||{};
  $('guide-title').textContent=guide.title||'Game Guide';
  $('guide-meta').textContent=[guide.game_name,guide.username?'by @'+guide.username:''].filter(Boolean).join(' · ');
  renderBody(guide.body,id);
  $('guide-status').textContent='Guide loaded from Cosmic Cloud.';
  $('guide-toggle').addEventListener('click',()=>{
   const content=$('guide-content');content.hidden=!content.hidden;
   $('guide-toggle').textContent=content.hidden?'Expand guide':'Collapse guide';
  });
  const identity=account(),week=Math.floor(Date.now()/604800000);
  const claimKey='cosmicQuestClaimsV1:'+String(identity?.username||'guest').toLowerCase()+':'+week;
  let claims={};try{claims=JSON.parse(localStorage.getItem(claimKey)||'{}')}catch(_){}
  if(!claims['guide:'+id]){
   try{await call('quest-board-update',{objective_id:'read-guide',increment:1});claims['guide:'+id]=true;localStorage.setItem(claimKey,JSON.stringify(claims));}catch(_){}
  }
 }catch(error){$('guide-status').textContent='Could not load this guide: '+(error.message||error);}
}
load();
})();