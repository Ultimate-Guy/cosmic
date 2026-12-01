(() => {
'use strict';
if(window.__COSMIC_FEATURE_CENTER__)return;
window.__COSMIC_FEATURE_CENTER__=true;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features':'/api/cosmic-features';
const SITE_ROOT=location.hostname.endsWith('.github.io')?'/cosmic/':'/';
const SITE_API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/site-state':'/api/site-state';
const ACCOUNT_KEY='cosmicCloudAccountV1';
const $=id=>document.getElementById(id);
const safe=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let account=null,lastQuizDraftId='',accountRequestQueueCache=null,accountRequestQueueBusy=false,deviceLoginQueueCache=null,deviceLoginQueueBusy=false,achievementPageVisitRecorded=false;
function readAccount(){try{const x=JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'null');if(x&&x.username&&(x.account_token||x.accountToken))return {username:String(x.username),account_token:String(x.account_token||x.accountToken)}}catch(_){}return null;}
function storedAccountUsername(){try{const x=JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'null');return String(x?.username||'')}catch(_){return ''}}
function status(message,error=false){const el=$('global-status');if(!el)return;el.textContent=message;el.className='status'+(error?' error':' good');}
const CLOUD_ERRORS={
 unauthorized:'Cosmic Cloud rejected the saved login. Sign out and sign back in to reconnect this account.',
 forbidden:'This account is not allowed to review signup requests. Sign in with the Cosmic owner account.',
 'account-service-unavailable':'Cosmic Cloud is temporarily unavailable. Your account requests are still saved; retry the queue in a moment.',
 'cosmic-cloud-unavailable':'Cosmic Cloud could not be reached. Check your connection and retry.',
 'rate-limited':'Cosmic Cloud is temporarily rate-limiting requests. Wait a moment, then retry.',
 'request-in-progress':'This request is already being processed. Refresh the queue shortly.',
 'account-not-verified':'This older request no longer has its original signup credentials. Ask the applicant to submit a fresh signup request.',
 'request-already-approved':'This request is already approved and its account was verified. No second account was created.',
 'request-not-actionable':'This request is no longer actionable. Refresh the owner queue to see its current state.',
 'account-write-failed':'Cosmic could not insert the account, so the approval was rolled back and the request remains available. Retry Allow.',
 'account-verification-failed':'Cosmic created no verified account, so the approval was rolled back and the request remains available. Retry Allow.',
 'account-credential-mismatch':'An account with this username exists, but its credentials do not match this signup request. Cosmic did not overwrite the existing account.',
 'achievement-title-exists':'An achievement with that title already exists. Edit the existing definition instead of creating a duplicate.',
 'achievement-write-unavailable':'Cosmic Cloud could not confirm the achievement was saved. No success was reported; refresh and retry.',
 'achievement-write-not-confirmed':'Cosmic Cloud did not confirm the new achievement. Refresh the list before retrying.',

 'request-cancelled':'This request was cancelled and can no longer be reviewed.',
 'request-not-found':'This request no longer exists.',

 taken:'This username already has an account. The request was not approved.',
 'account-storage-write-unavailable':'Cosmic Cloud could not finish saving this decision. The request is still available to review; refresh before trying again.',
 'request-state-changed':'This request changed while it was being reviewed. Refresh the queue to see its current status.',
 'request-expired':'This device login request expired. The person must sign in again to create a new request.',
 'request-not-found':'This device login request no longer exists.',
 'request-already-approved':'This device was already approved.',
 'request-already-blocked':'This device login request was already blocked.',
 'device-trust-not-saved':'Cosmic could not confirm that the device was trusted. Refresh the queue and check again.',
 'device-login-request-failed':'Cosmic could not save that device-login decision. Refresh and retry.',
 'device-login-request-unavailable':'Cosmic could not save the device-login request. Ask the user to retry.'
};
function friendlyCloudError(error){
 const key=String(error?.message||error||'');
 if(CLOUD_ERRORS[key])return CLOUD_ERRORS[key];
 if(error?.name==='AbortError'||key==='account-request-timeout')return 'Cosmic Cloud took too long to respond. Your requests have not been hidden; retry the queue.';
 if(error instanceof TypeError||/Failed to fetch|NetworkError|Load failed/i.test(key))return 'Cannot reach Cosmic Cloud right now. Check your internet connection and retry. Your signup requests are not deleted.';
 return key||'Cosmic Cloud could not complete that request. Please retry.';
}
async function call(action,extra={}){
  if(['account_requests_list','account_request_decide','device_login_requests_list','device_login_request_decide','achievement_create','feature_flags_get','feature_flag_set','admin_diagnostics'].includes(action))account=readAccount();
  if(!account&&action!=='public_profile_get')throw new Error('No signed-in Cosmic Cloud account is connected in this browser. Open Games, sign in, then return here.');
  const body={action,...extra};
  if(account){body.username=account.username;body.account_token=account.account_token;}
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),12000);
  let response;
  try{
    response=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});
  }catch(error){
    if(error?.name==='AbortError')throw new Error('account-request-timeout');
    throw new Error('cosmic-cloud-unavailable');
  }finally{clearTimeout(timer);}
  const type=(response.headers.get('content-type')||'').toLowerCase();
  let data;
  try{data=type.includes('application/json')?await response.json():{ok:false,error:'invalid-api-response'};}
  catch(_){throw new Error('invalid-api-response');}
  if(!response.ok||data.ok===false)throw new Error(data.message||data.error||('Request failed ('+response.status+')'));
  return data;
}
function reportError(error){status(friendlyCloudError(error),true);}
function item(title,sub,actions=''){return '<article class="item"><b>'+safe(title)+'</b>'+(sub?'<br><small>'+safe(sub)+'</small>':'')+actions+'</article>';}
async function run(action,extra={},onSuccess){let data;try{status('Saving…');data=await call(action,extra);}catch(e){reportError(e);return null;}status('Saved.');if(onSuccess){try{await onSuccess(data);}catch(e){status('Action succeeded, but the view could not refresh: '+(e?.message||String(e)),true);}}return data;}
function isOwner(){return String(account?.username||'').toLowerCase()==='thedevilangel';}
async function loadAchievements(){
 const data=await call('achievement_list',{record_visit:!achievementPageVisitRecorded}),p=data.progress||{};achievementPageVisitRecorded=true;
 $('achievement-summary').textContent='Level '+(p.level||1)+' · '+(p.xp||0)+' XP · '+Math.floor((p.progress||0)*100)+'% to the next level';
 $('achievement-list').innerHTML=(data.achievements||[]).map(a=>item((a.unlocked?'✓ ':'◇ ')+a.title,(a.description||'')+' · '+(a.unlocked?'Unlocked '+new Date(a.unlocked_at).toLocaleDateString():String(a.progress??0)+' / '+a.threshold+' · '+a.xp+' XP'),a.progress_percent==null?'':'<div class="progress"><span style="width:'+Math.max(0,Math.min(100,a.progress_percent))+'%"></span></div>')).join('')||'<p class="muted">No achievement definitions are available.</p>';
 if(data.newly_unlocked?.length)status('New achievement unlocked!');
}
async function loadAccessibility(){
 const id=$('access-game-id').value.trim();if(!id)throw new Error('Enter a game ID or name first.');
 const data=await call('accessibility_get',{game_id:id}),p=data.profile||{};
 $('access-scale').value=String(p.touch_scale||1);$('access-contrast').checked=!!p.high_contrast;$('access-motion').checked=!!p.reduced_motion;$('access-remaps').value=JSON.stringify(p.remaps||{},null,2);
 status(data.notice||'Accessibility settings loaded.');
}
async function saveAccessibility(){
 const id=$('access-game-id').value.trim();if(!id)throw new Error('Enter a game ID or name first.');
 let remaps;try{remaps=JSON.parse($('access-remaps').value||'{}')}catch(_){throw new Error('Key remaps must be valid JSON.')}
 if(!remaps||typeof remaps!=='object'||Array.isArray(remaps))throw new Error('Key remaps must be a JSON object.');
 await run('accessibility_save',{game_id:id,profile:{touch_scale:Number($('access-scale').value),high_contrast:$('access-contrast').checked,reduced_motion:$('access-motion').checked,remaps}});
}
let activeQuizAttempt=null;
async function loadQuizzes(){
 const data=await call('quiz_pack_list');
 const packs=data.packs||[];
 $('quiz-list').innerHTML=packs.map(p=>item(p.title,p.description+' · '+p.question_count+' questions · '+p.status+(p.mine?' · Your draft':''),p.mine&&['draft','rejected'].includes(p.status)?'<button data-quiz-submit="'+safe(p.id)+'">Submit for review</button>':'')).join('')||'<p class="muted">No quiz packs yet. Create an original draft above.</p>';
 $('quiz-list').querySelectorAll('[data-quiz-submit]').forEach(b=>b.addEventListener('click',()=>run('quiz_pack_submit',{id:b.dataset.quizSubmit},loadQuizzes)));
 $('quiz-play-list').innerHTML=packs.filter(p=>p.status==='approved').map(p=>item(p.title,p.description+' · '+p.question_count+' questions · '+(p.difficulty||'normal'),'<button data-quiz-play="'+safe(p.id)+'" class="primary">Play quiz</button>')).join('')||'<p class="muted">No approved quizzes are published yet.</p>';
 $('quiz-play-list').querySelectorAll('[data-quiz-play]').forEach(b=>b.addEventListener('click',()=>startQuizAttempt(b.dataset.quizPlay)));
 if(isOwner())await loadAdminQuizQueue();
 await loadQuizHistory();
}
async function createQuiz(){
 let questions;try{questions=JSON.parse($('quiz-questions').value)}catch(_){throw new Error('Questions must be valid JSON.')}
 if(!Array.isArray(questions))throw new Error('Questions must be a JSON array.');
 const result=await call('quiz_pack_create',{title:$('quiz-title').value,description:$('quiz-description').value,questions});
 lastQuizDraftId=result.pack.id;status('Draft saved. Review it, then submit for approval.');await loadQuizzes();
}
async function startQuizAttempt(packId){
 const result=await call('quiz_attempt_start',{id:packId});
 activeQuizAttempt=result.attempt;
 const host=$('quiz-attempt-host');host.replaceChildren();
 const heading=document.createElement('h3');heading.textContent=activeQuizAttempt.title+' · Quiz attempt';host.appendChild(heading);
 const form=document.createElement('form');form.className='item';
 const answers={};
 activeQuizAttempt.questions.forEach(question=>{
  const block=document.createElement('fieldset');block.style.cssText='border:1px solid var(--line);border-radius:10px;margin:12px 0;padding:12px';
  const legend=document.createElement('legend');legend.textContent=(question.position+1)+'. '+question.prompt;block.appendChild(legend);
  question.choices.forEach((choice,index)=>{
   const label=document.createElement('label');label.style.cssText='display:flex;gap:9px;align-items:center;margin:8px 0';
   const input=document.createElement('input');input.type='radio';input.name='quiz-'+question.position;input.value=String(index);input.required=true;
   input.addEventListener('change',()=>{answers[String(question.position)]=index;});
   label.append(input,document.createTextNode(choice));block.appendChild(label);
  });
  form.appendChild(block);
 });
 const submit=document.createElement('button');submit.type='submit';submit.className='primary';submit.textContent='Submit answers';
 const cancel=document.createElement('button');cancel.type='button';cancel.textContent='Close attempt';cancel.addEventListener('click',()=>{activeQuizAttempt=null;host.replaceChildren();});
 form.append(submit,cancel);
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(Object.keys(answers).length!==activeQuizAttempt.questions.length){status('Answer every question before submitting.',true);return;}
  submit.disabled=true;
  try{
   const graded=await call('quiz_attempt_submit',{attempt_id:activeQuizAttempt.id,answers});
   const r=graded.result;
   if(graded.ok){try{await call('quest-board-update',{objective_id:'complete-quiz',increment:1});}catch(_){}}
   host.replaceChildren();
   const resultCard=document.createElement('article');resultCard.className='item';
   const title=document.createElement('h3');title.textContent='Your result: '+r.score+' / '+r.total+' ('+r.percent+'%)';
   const sub=document.createElement('p');sub.textContent=r.expired?'The time limit expired; unanswered questions were graded as incorrect.':'Your answers have been graded by Cosmic Cloud.';
   resultCard.append(title,sub);
   (r.questions||[]).forEach(q=>{
    const p=document.createElement('p');p.textContent=(q.correct?'✓ ':'✕ ')+q.prompt+' · Your answer: '+(q.choices[q.selected_index]||'Not answered')+' · Correct answer: '+(q.choices[q.correct_index]||'Unavailable')+(q.hint?' · Hint: '+q.hint:'');
    resultCard.appendChild(p);
   });
   host.appendChild(resultCard);activeQuizAttempt=null;await loadQuizHistory();
  }catch(error){status(error.message,true);submit.disabled=false;}
 });
 host.appendChild(form);host.scrollIntoView({behavior:'smooth',block:'nearest'});
}
async function loadQuizHistory(){
 const host=$('quiz-history-list');if(!host)return;
 const data=await call('quiz_attempt_history');
 host.innerHTML=(data.attempts||[]).map(attempt=>item(attempt.title||'Community quiz',(attempt.completed_at?'Completed':'In progress')+' · '+(attempt.completed_at?Number(attempt.score)+' / '+attempt.total+' correct': 'Started '+new Date(attempt.started_at).toLocaleString())+' · '+new Date(attempt.started_at).toLocaleDateString())).join('')||'<p class="muted">Your completed quiz attempts will appear here.</p>';
}
async function loadAdminQuizQueue(){
 const host=$('admin-quizzes');if(!isOwner()||!host)return;
 const data=await call('quiz_pack_list');
 host.innerHTML='<h3>Staff quiz review queue</h3>'+((data.packs||[]).filter(x=>x.status==='pending').map(q=>item(q.title,q.description+' · by '+q.created_by,'<button data-quiz-approve="'+safe(q.id)+'">Approve</button><button data-quiz-reject="'+safe(q.id)+'">Reject</button>')).join('')||'<p class="muted">No pending quizzes.</p>');
 host.querySelectorAll('[data-quiz-approve],[data-quiz-reject]').forEach(b=>b.addEventListener('click',()=>run('quiz_pack_review',{id:b.dataset.quizApprove||b.dataset.quizReject,status:b.hasAttribute('data-quiz-approve')?'approved':'rejected'},loadQuizzes)));
}
let lastGuideDraftId='',lastGuideRevision=0,lastGuideOwner=true;
async function openGuideDraft(id){
 const response=await call('guide_get',{id}),g=response.guide;
 $('guide-game-name').value=g.game_name||'';
 $('guide-game-key').value=g.game_key||'';
 $('guide-title').value=g.title||'';
 $('guide-body').value=g.body||'';
 $('guide-spoiler').checked=!!g.spoiler;
 lastGuideDraftId=g.id;lastGuideRevision=Number(g.revision)||0;
 const isGuideOwner=String(g.username||'').toLowerCase()===String(account?.username||'').toLowerCase();
 lastGuideOwner=isGuideOwner;
 $('submit-guide').disabled=!isGuideOwner;
 status((isGuideOwner?'Your guide draft':'Collaborative guide draft')+' loaded at revision '+lastGuideRevision+'.');
 $('game-guides').scrollIntoView({behavior:'smooth',block:'start'});
}
async function loadGuides(){
 const host=$('guide-list');if(!host)return;
 const search=String($('guide-search')?.value||'').trim().toLowerCase();
 const [data,collabs]=await Promise.all([call('guide_list'),call('guide_collaborator_list')]);
 const guides=(data.guides||[]).filter(x=>!search||[x.game_name,x.game_key,x.title].join(' ').toLowerCase().includes(search));
 host.innerHTML=guides.map(g=>item(g.game_name+' · '+g.title,(g.spoiler?'Spoiler · ':'')+'by @'+g.username+' · revision '+g.revision,'<button data-guide-read="'+safe(g.id)+'">Read guide</button><button data-guide-report="'+safe(g.id)+'">Report</button>')).join('')||'<p class="muted">No published guides match that search. You can submit the first guide for a game.</p>';
 host.querySelectorAll('[data-guide-read]').forEach(b=>b.addEventListener('click',async()=>{
  const response=await call('guide_get',{id:b.dataset.guideRead}),g=response.guide;
  let reader=$('guide-reader');if(!reader){reader=document.createElement('article');reader.id='guide-reader';reader.className='item';host.after(reader);}
  reader.replaceChildren();
  const title=document.createElement('h3');title.textContent=g.game_name+' · '+g.title+(g.spoiler?' · Spoilers':'');
  const body=document.createElement('p');body.style.whiteSpace='pre-wrap';body.textContent=g.body;
  reader.append(title,body);
 }));
 host.querySelectorAll('[data-guide-report]').forEach(b=>b.addEventListener('click',async()=>{
  const reason=prompt('Why should this guide be reviewed?','');if(!reason?.trim())return;
  await run('guide_report',{id:b.dataset.guideReport,reason:reason.trim()},loadGuides);
 }));
 const mine=Array.isArray(data.mine)?data.mine:[];
 $('guide-my-list').innerHTML=mine.map(g=>item(g.title,g.game_name+' · '+g.status+' · revision '+g.revision,
  (g.status==='draft'||g.status==='rejected'?'<button data-guide-edit="'+safe(g.id)+'">Open draft</button><button data-guide-invite="'+safe(g.id)+'">Invite friend</button>':'')+
  (g.status==='draft'||g.status==='rejected'?'<button data-guide-submit="'+safe(g.id)+'">Submit for review</button>':''))).join('')||'<p class="muted">Your drafts and pending guides will appear here.</p>';
 $('guide-my-list').querySelectorAll('[data-guide-edit]').forEach(b=>b.addEventListener('click',()=>openGuideDraft(b.dataset.guideEdit).catch(reportError)));
 $('guide-my-list').querySelectorAll('[data-guide-invite]').forEach(b=>b.addEventListener('click',async()=>{
  const member=prompt('Invite an accepted Cosmic friend by username:','');if(!member?.trim())return;
  try{await call('guide_collaborator_invite',{id:b.dataset.guideInvite,member:member.trim()});status('Guide collaboration invitation sent.');await loadGuides();}
  catch(error){status(error.message||'Could not invite that collaborator.',true);}
 }));
 $('guide-my-list').querySelectorAll('[data-guide-submit]').forEach(b=>b.addEventListener('click',async()=>{
  await call('guide_submit',{id:b.dataset.guideSubmit});status('Guide submitted for moderation.');await loadGuides();
 }));
 const collabHost=$('guide-collaboration-list');
 if(collabHost){
  const invites=collabs.invites||[],active=collabs.collaborations||[];
  collabHost.innerHTML=[...invites.map(g=>item(g.title,'Invitation from @'+g.owner_username+' · '+g.game_name,'<button data-guide-collab-accept="'+safe(g.guide_id)+'">Accept</button><button data-guide-collab-decline="'+safe(g.guide_id)+'">Decline</button>')),
   ...active.map(g=>item(g.title,'Collaborating on @'+g.owner_username+'’s draft · revision '+g.revision,'<button data-guide-collab-open="'+safe(g.guide_id)+'">Open draft</button>'))].join('')||'<p class="muted">No pending or active guide collaborations.</p>';
  collabHost.querySelectorAll('[data-guide-collab-accept],[data-guide-collab-decline]').forEach(b=>b.addEventListener('click',async()=>{
   const accept=b.hasAttribute('data-guide-collab-accept');
   await call(accept?'guide_collaborator_accept':'guide_collaborator_decline',{id:b.dataset.guideCollabAccept||b.dataset.guideCollabDecline});
   status(accept?'Collaboration accepted.':'Invitation declined.');await loadGuides();
  }));
  collabHost.querySelectorAll('[data-guide-collab-open]').forEach(b=>b.addEventListener('click',()=>openGuideDraft(b.dataset.guideCollabOpen).catch(reportError)));
 }
}
async function saveGuide(){
 const creatingNewGuide=!lastGuideDraftId;
 const payload={id:lastGuideDraftId||undefined,expected_revision:lastGuideDraftId?lastGuideRevision:undefined,game_name:$('guide-game-name').value,game_key:$('guide-game-key').value.trim(),title:$('guide-title').value,body:$('guide-body').value,spoiler:$('guide-spoiler').checked};
 const result=await call('guide_save',payload);lastGuideDraftId=result.id;lastGuideRevision=Number(result.revision)||0;
 if(creatingNewGuide)lastGuideOwner=true;
 $('submit-guide').disabled=!lastGuideOwner;status('Guide draft saved as revision '+lastGuideRevision+'. Review the text, then submit it for moderation.');await loadGuides();
}
let cloudConflictReview=null,lastLearningPathDraftId='';
function setConflictStatus(message,error=false){
 const node=$('cloud-conflict-status');if(!node)return;node.textContent=message;node.className='status'+(error?' error':' good');
}
async function reviewCloudConflict(){
 if(!window.CosmicCloudProfile?.inspectConflict)throw new Error('Cloud sync controls are not available in this page. Reload the Feature Center.');
 const detail=await window.CosmicCloudProfile.inspectConflict();cloudConflictReview=detail;
 const summary=$('cloud-conflict-summary');
 summary.textContent='Cloud snapshot: '+(detail.cloudUpdatedAt?new Date(detail.cloudUpdatedAt).toLocaleString():'not yet saved')+
  ' · This device baseline: '+(detail.localSyncedAt?new Date(detail.localSyncedAt).toLocaleString():'not recorded')+
  ' · Different shared keys: '+detail.differentCount+' · Local-only keys: '+detail.localOnlyCount+' · Cloud-only keys: '+detail.cloudOnlyCount+
  ' · Categories: '+(detail.categories.join(', ')||'No detected differences');
 $('keep-local-cloud').disabled=false;$('use-cloud-version').disabled=!detail.hasCloudSnapshot;
 setConflictStatus('Both snapshots are loaded. Choose only after reviewing the counts. Local-only keys are retained when Cloud data is applied.');
 return detail;
}
async function resolveCloudConflict(choice){
 if(!cloudConflictReview)await reviewCloudConflict();
 const promptText=choice==='keep-local'
  ?'Keep this device’s snapshot and replace the Cloud snapshot only if it has not changed since this review?'
  :'Apply the Cloud snapshot to overlapping keys on this device. Local-only keys will remain. Continue?';
 if(!confirm(promptText))return;
 $('keep-local-cloud').disabled=true;$('use-cloud-version').disabled=true;
 try{
  await window.CosmicCloudProfile.resolveConflict(choice,cloudConflictReview);
  cloudConflictReview=null;
  $('cloud-conflict-summary').textContent=choice==='keep-local'?'This device version is now the saved Cloud snapshot.':'Cloud data was applied to this device; local-only keys were retained.';
  setConflictStatus('Conflict choice saved and confirmed by Cosmic Cloud.');
 }catch(error){
  setConflictStatus(error.message||'The conflict could not be resolved. Review the latest snapshots and try again.',true);
  await reviewCloudConflict().catch(()=>{});
 }finally{
  $('keep-local-cloud').disabled=!cloudConflictReview;
  $('use-cloud-version').disabled=!cloudConflictReview?.hasCloudSnapshot;
 }
}
window.addEventListener('cosmic-cloud-sync-conflict',()=>{reviewCloudConflict().catch(error=>setConflictStatus(error.message||'Could not load conflict details.',true));});
async function loadLearningPaths(){
 const host=$('learning-path-list');if(!host)return;
 const authoring=$('learning-path-authoring');if(authoring)authoring.hidden=!isOwner();
 const data=await call('learning_path_list');
 host.innerHTML=(data.paths||[]).map(path=>item(path.title,path.description+' · '+path.difficulty+' · '+path.status+(path.started_at?' · enrolled':'')+(path.completed_at?' · completed':''),'<button data-learning-open="'+safe(path.id)+'">View path</button>'+(path.status==='draft'&&isOwner()?'<button data-learning-publish="'+safe(path.id)+'">Publish</button>':''))).join('')||'<p class="muted">No learning paths published yet.</p>';
 host.querySelectorAll('[data-learning-publish]').forEach(b=>b.addEventListener('click',async()=>{
  await call('learning_path_publish',{id:b.dataset.learningPublish});status('Learning path published.');await loadLearningPaths();
 }));
 host.querySelectorAll('[data-learning-open]').forEach(b=>b.addEventListener('click',()=>openLearningPath(b.dataset.learningOpen).catch(error=>status(error.message||'Could not open path.',true))));
}
let learningGameIndexPromise=null;
async function resolveLearningGame(id){
 if(!learningGameIndexPromise){
  learningGameIndexPromise=fetch('/pages/lessons/games-search-index.json',{cache:'force-cache'})
   .then(response=>{if(!response.ok)throw new Error('Cosmic game catalog is unavailable.');return response.json();})
   .then(data=>Array.isArray(data.games)?data.games:[]);
 }
 const games=await learningGameIndexPromise;
 const game=games.find(item=>item?.id===id);
 if(!game||typeof game.path!=='string')throw new Error('This game is no longer in the Cosmic catalog.');
 const path=game.path.startsWith('/')?game.path.slice(1):game.path;
 if(!path.startsWith('pages/lessons/')||path.includes('\\')||path.includes('?')||path.includes('#'))throw new Error('This game path is not a safe Cosmic catalog route.');
 let decoded;try{decoded=decodeURIComponent(path)}catch(_){throw new Error('This game path is invalid.');}
 if(decoded.split('/').some(part=>part==='.'||part==='..'))throw new Error('This game path is not safe to open.');
 const target=new URL('/'+path,location.origin);
 if(target.origin!==location.origin)throw new Error('This game is not hosted on Cosmic.');
 return target.href;
}
async function validateLearningGameSteps(steps){
 const gameSteps=Array.isArray(steps)?steps.filter(step=>step&&(step.type==='game'||step.step_type==='game')):[];
 const uniqueIds=[...new Set(gameSteps.map(step=>String(step.reference_id||'')))];
 await Promise.all(uniqueIds.map(id=>resolveLearningGame(id)));
}
async function openLearningPath(id){
 const data=await call('learning_path_detail',{id}),path=data.path,steps=data.steps||[],done=new Set((data.progress||[]).filter(x=>x.status==='completed').map(x=>x.step_id));
 const host=$('learning-path-detail');host.replaceChildren();
 const heading=document.createElement('h3');heading.textContent=path.title;
 const description=document.createElement('p');description.textContent=path.description;
 host.append(heading,description);
 if(!data.enrollment&&path.status==='published'){
  const enroll=document.createElement('button');enroll.textContent='Start this path';enroll.addEventListener('click',async()=>{await call('learning_path_enroll',{id});status('You are enrolled.');await openLearningPath(id);});host.append(enroll);
 }
 steps.forEach((step,index)=>{
  const row=document.createElement('div');row.className='item';
  const title=document.createElement('strong');title.textContent=(index+1)+'. '+step.title;
  const desc=document.createElement('p');desc.textContent=step.description||step.step_type+' step';
  const kind=document.createElement('small');kind.textContent=step.step_type.toUpperCase()+' · '+(done.has(step.id)?'Completed':step.step_type==='quiz'?'Requires a completed server-graded quiz attempt':'Complete after doing the activity');
  row.append(title,desc,kind);
  if(step.step_type==='game'){
   const openGame=document.createElement('button');openGame.textContent='Open game';
   openGame.addEventListener('click',async()=>{
    try{const href=await resolveLearningGame(step.reference_id);location.href=href;}
    catch(error){status(error.message||'Could not open this game.',true);}
   });
   row.append(openGame);
  }else if(step.step_type==='guide'){
   const readGuide=document.createElement('button');readGuide.textContent='Read guide';
   readGuide.addEventListener('click',async()=>{
    try{
     const guideData=await call('guide_get',{id:step.reference_id}),guide=guideData.guide;
     let details=row.querySelector('details[data-learning-guide]');
     if(details){details.remove();readGuide.textContent='Read guide';return;}
     details=document.createElement('details');details.dataset.learningGuide='1';
     const summary=document.createElement('summary');summary.textContent=guide.game_name+' · '+guide.title+(guide.spoiler?' · Spoilers':'');
     const body=document.createElement('p');body.style.whiteSpace='pre-wrap';body.textContent=guide.body;
     details.append(summary,body);row.append(details);readGuide.textContent='Hide guide';
    }catch(error){status(error.message||'Could not load the approved guide.',true);}
   });
   row.append(readGuide);
  }else if(step.step_type==='quiz'){
   const openQuiz=document.createElement('button');openQuiz.textContent='Open quizzes';
   openQuiz.addEventListener('click',async()=>{
    try{await loadQuizzes();$('quizzes').scrollIntoView({behavior:'smooth',block:'start'});}
    catch(error){status(error.message||'Could not load the quiz catalog.',true);}
   });
   row.append(openQuiz);
  }
  if(data.enrollment&&!done.has(step.id)){
   const button=document.createElement('button');button.textContent=step.step_type==='quiz'?'Verify quiz completion':'Mark step complete';
   button.addEventListener('click',async()=>{
    try{await call('learning_path_complete_step',{id,step_id:step.id});status('Step marked complete.');await openLearningPath(id);await loadLearningPaths();}
    catch(error){status(error.message==='learning-quiz-not-completed'?'Complete the linked approved quiz first; Cosmic checks the server-side attempt.':error.message||'Could not complete this step.',true);}
   });row.append(button);
  }
  host.append(row);
 });
}
async function createLearningPath(){
 let steps;try{steps=JSON.parse($('learning-path-steps').value)}catch(_){throw new Error('Learning path steps must be valid JSON.');}
 if(!Array.isArray(steps)||steps.length<2||steps.length>20)throw new Error('Add between two and twenty ordered steps.');
 await validateLearningGameSteps(steps);
 const result=await call('learning_path_create',{title:$('learning-path-title').value,description:$('learning-path-description').value,difficulty:$('learning-path-difficulty').value,steps});
 lastLearningPathDraftId=result.path.id;$('publish-learning-path').disabled=false;
 status('Learning path draft saved. Game references were checked against the current Cosmic catalog; the Worker also verifies approved guide and quiz references.');
 await loadLearningPaths();
}
async function publishLearningPath(){
 if(!lastLearningPathDraftId)throw new Error('Save a learning path draft first.');
 const draft=await call('learning_path_detail',{id:lastLearningPathDraftId});
 await validateLearningGameSteps(draft.steps||[]);
 await call('learning_path_publish',{id:lastLearningPathDraftId});$('publish-learning-path').disabled=true;
 status('Learning path published.');await loadLearningPaths();
}
async function loadBanAppeals(data=null){
 if(!isOwner())throw new Error('Owner account required.');
 const host=$('ban-appeal-queue');data=data||await call('site_ban_appeals_list');
 host.innerHTML=(data.appeals||[]).map(a=>item('@'+a.username,a.status+' · '+new Date(a.created_at).toLocaleString()+' · '+a.reason,a.status==='pending'?'<button data-appeal-review="uphold" data-id="'+safe(a.id)+'">Uphold ban</button><button data-appeal-review="overturn" data-id="'+safe(a.id)+'">Overturn ban</button>':'')).join('')||'<p class="muted">No ban appeals are pending.</p>';
 host.querySelectorAll('[data-appeal-review]').forEach(b=>b.addEventListener('click',async()=>{
  const decision=b.dataset.appealReview;
  const note=prompt('Add a moderator note (at least 10 characters):','');if(!note||note.trim().length<10)return;
  const result=await call('site_ban_appeal_review',{id:b.dataset.id,decision,note:note.trim()});
  status('Appeal '+result.status+'. '+(result.account_ban_removed?'The ban records were removed.':'The ban remains active.'));
  await loadBanAppeals();
 }));
}
async function loadGuideModeration(){
 if(!isOwner())throw new Error('Owner account required.');
 const host=$('guide-moderation-queue'),data=await call('guide_queue_list');
 host.innerHTML=(data.guides||[]).map(g=>item(g.game_name+' · '+g.title,'@'+g.username+' · '+(g.spoiler?'Spoiler marked':'No spoiler flag'),'<button data-guide-review="approved" data-id="'+safe(g.id)+'">Approve</button><button data-guide-review="rejected" data-id="'+safe(g.id)+'">Reject</button>')).join('')||'<p class="muted">No pending game guides.</p>';
 host.querySelectorAll('[data-guide-review]').forEach(b=>b.addEventListener('click',async()=>{
  const note=prompt('Moderator note (optional):','')||'';
  await call('guide_review',{id:b.dataset.id,status:b.dataset.guideReview,note});await loadGuideModeration();
 }));
}
function base64UrlBytes(value){
 const normalized=String(value||'').replace(/-/g,'+').replace(/_/g,'/');
 const padded=normalized+'='.repeat((4-normalized.length%4)%4);
 return Uint8Array.from(atob(padded),c=>c.charCodeAt(0));
}
const PUSH_TYPES=[
 ['friend_request','Friend requests'],['support_reply','Support ticket replies'],
 ['direct_message','Direct messages'],['group_dm_invite','Group invitations'],
 ['group_dm_message','Group messages'],['mentions','Mentions'],['announcements','Announcements']
];
let pushPreferences={friend_request:true,support_reply:true};
async function loadPushControls(){
 const host=$('push-preferences');if(!host)return;
 const config=await call('push_config');
 if(!config.configured){
  $('push-status').textContent='Browser push is not configured on the Cosmic Worker yet. In-app notifications still work; an owner must configure the VAPID public/private keys before device subscriptions can be enabled.';
  $('enable-push').disabled=true;$('disable-push').disabled=true;
 }else{
  $('push-status').textContent='Push service configured. Browser permission is requested only when you press Enable.';
  $('enable-push').disabled=!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window);
  $('disable-push').disabled=!('serviceWorker' in navigator);
 }
 const saved=await call('push_preferences_get');
 pushPreferences={...{friend_request:true,support_reply:true},...(saved.preferences||{})};
 host.innerHTML=PUSH_TYPES.map(([key,label])=>'<label class="inline-check"><input type="checkbox" data-push-pref="'+key+'" '+(pushPreferences[key]===true?'checked':'')+'> '+label+'</label>').join('');
}
async function enablePush(){
 const config=await call('push_config');
 if(!config.configured||!config.public_key)throw new Error('Browser push keys are not configured on Cosmic yet.');
 if(!('Notification' in window)||!('serviceWorker' in navigator)||!('PushManager' in window))throw new Error('This browser does not support web push notifications.');
 const permission=await Notification.requestPermission();
 if(permission!=='granted')throw new Error('Browser notification permission was not granted.');
 const registration=await navigator.serviceWorker.getRegistration();
 if(!registration)throw new Error('Cosmic has not registered its service worker on this browser yet. Open the Games page once, then return here.');
 let subscription=await registration.pushManager.getSubscription();
 if(!subscription)subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:base64UrlBytes(config.public_key)});
 const result=await call('push_subscription_save',{subscription:subscription.toJSON()});
 $('push-status').textContent='Browser notifications enabled on this device. Cosmic saved the subscription ('+result.devices+' of up to 5 devices).';
}
async function disablePush(){
 const registration=await navigator.serviceWorker?.getRegistration();
 const subscription=await registration?.pushManager?.getSubscription();
 if(!subscription){$('push-status').textContent='No push subscription is active on this device.';return;}
 await call('push_subscription_remove',{endpoint:subscription.endpoint});
 await subscription.unsubscribe();
 $('push-status').textContent='Browser notifications disabled on this device.';
}
async function savePushPreferences(){
 const preferences={};
 $('push-preferences').querySelectorAll('[data-push-pref]').forEach(input=>preferences[input.dataset.pushPref]=input.checked);
 const result=await call('push_preferences_save',{preferences});
 pushPreferences=result.preferences;$('push-status').textContent='Notification preferences saved to Cosmic Cloud.';
}
async function loadTickets(){
 const data=await call('support_ticket_list');
 $('ticket-list').innerHTML=(data.tickets||[]).map(t=>item(t.subject,t.type+' · '+t.status+' · '+new Date(t.updated_at).toLocaleString()+' · '+(t.messages||[]).length+' messages','<div>'+((t.messages||[]).slice(-5).map(m=>'<p><small>'+safe(m.username)+(m.staff?' · Staff':'')+'</small><br>'+safe(m.body)+'</p>').join(''))+'</div><label>Reply<textarea data-ticket-reply="'+safe(t.id)+'" maxlength="2000"></textarea></label><button data-ticket-send="'+safe(t.id)+'">Send reply</button>'+(isOwner()?'<div class="row"><select data-ticket-status="'+safe(t.id)+'"><option value="open">open</option><option value="in_progress">in progress</option><option value="resolved">resolved</option><option value="rejected">rejected</option></select><button data-ticket-review="'+safe(t.id)+'">Update status</button></div>':''))).join('')||'<p class="muted">No tickets yet.</p>';
 $('ticket-list').querySelectorAll('[data-ticket-send]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.ticketSend,field=$('ticket-list').querySelector('[data-ticket-reply="'+CSS.escape(id)+'"]');run('support_ticket_reply',{id,body:field?.value||''},loadTickets)}));
 $('ticket-list').querySelectorAll('[data-ticket-review]').forEach(b=>b.addEventListener('click',()=>{const id=b.dataset.ticketReview,field=$('ticket-list').querySelector('[data-ticket-status="'+CSS.escape(id)+'"]');run('support_ticket_review',{id,status:field?.value||'open'},loadTickets)}));
 if(isOwner())await loadAdminTicketQueue();
}
async function loadAdminTicketQueue(){
 const host=$('admin-tickets');if(!isOwner()||!host)return;
 const data=await call('support_ticket_list');
 host.innerHTML='<h3>Staff ticket queue</h3>'+((data.tickets||[]).filter(t=>!['resolved','rejected'].includes(t.status)).map(t=>item(t.subject,t.username+' · '+t.type+' · '+t.status)).join('')||'<p class="muted">No open tickets.</p>');
}
async function createTicket(){
 await call('support_ticket_create',{type:$('ticket-type').value,subject:$('ticket-subject').value,body:$('ticket-body').value});
 $('ticket-body').value='';status('Ticket sent.');await loadTickets();
}
async function loadYouTube(){
 const [playlists,watch,history,items]=await Promise.all([call('youtube_playlist_list'),call('youtube_list',{kind:'watchlist'}),call('youtube_list',{kind:'history'}),call('youtube_list',{kind:'playlist_item',playlist_id:$('yt-playlist-id').value.trim()}).catch(()=>({items:[]}))]);
 $('yt-playlists').innerHTML='<h3>Playlists</h3>'+((playlists.playlists||[]).map(p=>item(p.title,'ID: '+p.id+' · updated '+new Date(p.updated_at).toLocaleDateString(),'<button data-playlist-use="'+safe(p.id)+'">Use playlist</button><button data-playlist-delete="'+safe(p.id)+'">Delete</button>')).join('')||'<p class="muted">Create a playlist to start organizing saved videos.</p>');
 $('yt-list').innerHTML='<h3>Watch later</h3>'+((watch.items||[]).map(v=>item(v.title,(v.channel||'Unknown channel')+' · '+new Date(v.created_at).toLocaleString(),'<a class="button" href="'+safe(v.url)+'" target="_blank" rel="noopener noreferrer">Open video ↗</a><button data-yt-remove="'+safe(v.video_id)+'" data-yt-kind="watchlist">Remove</button>')).join('')||'<p class="muted">Your watchlist is empty.</p>')+'<h3>Recent history</h3>'+((history.items||[]).slice(0,12).map(v=>item(v.title,(v.channel||'Unknown channel')+' · '+new Date(v.created_at).toLocaleString())).join('')||'<p class="muted">No history recorded yet. Use Save as History to add a view.</p>')+'<h3>Selected playlist items</h3>'+((items.items||[]).map(v=>item(v.title,v.channel||'', '<a class="button" href="'+safe(v.url)+'" target="_blank" rel="noopener noreferrer">Open ↗</a><button data-yt-remove="'+safe(v.video_id)+'" data-yt-kind="playlist_item" data-yt-playlist="'+safe(v.playlist_id)+'">Remove</button>')).join('')||'<p class="muted">Choose a playlist ID above to view its saved items.</p>');
 $('yt-playlists').querySelectorAll('[data-playlist-use]').forEach(b=>b.addEventListener('click',()=>{$('yt-kind').value='playlist_item';$('yt-playlist-id').value=b.dataset.playlistUse;loadYouTube().catch(reportError);status('Playlist selected.');}));
 $('yt-playlists').querySelectorAll('[data-playlist-delete]').forEach(b=>b.addEventListener('click',()=>{if(confirm('Delete this playlist and its saved items?'))run('youtube_playlist_delete',{id:b.dataset.playlistDelete},loadYouTube)}));
 $('yt-list').querySelectorAll('[data-yt-remove]').forEach(b=>b.addEventListener('click',()=>run('youtube_remove',{video_id:b.dataset.ytRemove,kind:b.dataset.ytKind,playlist_id:b.dataset.ytPlaylist||''},loadYouTube)));
}
async function saveYouTube(){
 const extra={video_id:$('yt-id').value.trim(),title:$('yt-title').value.trim(),channel:$('yt-channel').value.trim(),url:$('yt-url').value.trim(),kind:$('yt-kind').value,playlist_id:$('yt-playlist-id').value.trim()};
 await run('youtube_save',extra,loadYouTube);
}
async function createPlaylist(){
 const result=await call('youtube_playlist_create',{title:$('yt-playlist-title').value});
 $('yt-playlist-id').value=result.playlist.id;$('yt-playlist-title').value='';
 status('Playlist created and selected.');await loadYouTube();
}
async function loadSync(){
 const data=await call('sync_preferences_get'),p=data.preferences||{};
 $('sync-options').querySelectorAll('input[type=checkbox]').forEach(b=>b.checked=p[b.value]!==false);
}
async function saveSync(){
 const preferences={};$('sync-options').querySelectorAll('input[type=checkbox]').forEach(b=>preferences[b.value]=b.checked);
 await run('sync_preferences_save',{preferences});
}
async function loadWorkspaceShares(){
 const host=$('workspace-share-list');if(!host)return;
 const data=await call('workspace_shared_list');
 host.innerHTML=(data.shares||[]).map(share=>item(share.name,(share.incoming?'Shared with you by @'+share.owner_username:'Shared with @'+share.recipient_username)+' · expires '+new Date(share.expires_at).toLocaleString(),share.incoming?'<button data-workspace-copy="'+safe(share.id)+'">Open as Copy</button>':'<button data-workspace-revoke="'+safe(share.id)+'">Revoke share</button>')).join('')||'<p class="muted">No active workspace shares.</p>';
 host.querySelectorAll('[data-workspace-copy]').forEach(b=>b.addEventListener('click',async()=>{
  const result=await call('workspace_shared_copy',{share_id:b.dataset.workspaceCopy});
  const own=await call('workspace_list');
  const copy=(own.workspaces||[]).find(workspace=>workspace.workspace_id===result.workspace_id);
  if(copy){
   try{
    localStorage.setItem('cosmicSpacesWorkspacePendingV1',JSON.stringify(copy));
    status('Your own copy is saved. Opening Cosmic Spaces…');
    location.href='apps/apps.html';
   }catch(_){
    status('Your copy is saved, but this browser could not stage it. Use Stage in Spaces from your workspace list.',true);
    await loadWorkspaces();
   }
   return;
  }
  status('Your copy is saved to your workspaces. Open Spaces and choose Stage in Spaces.');
  await loadWorkspaces();
 }));
 host.querySelectorAll('[data-workspace-revoke]').forEach(b=>b.addEventListener('click',async()=>{
  await call('workspace_share_revoke',{share_id:b.dataset.workspaceRevoke});status('Workspace share revoked.');await loadWorkspaceShares();
 }));
}
async function loadWorkspaces(){
 const data=await call('workspace_list');
 $('workspace-list').innerHTML=(data.workspaces||[]).map(w=>item(w.name,((w.layout?.items||[]).length)+' saved surface(s) · updated '+new Date(w.updated_at).toLocaleString(),'<button data-workspace-open="'+safe(w.workspace_id)+'">Stage in Spaces</button><button data-workspace-share="'+safe(w.workspace_id)+'">Share</button><button data-workspace-delete="'+safe(w.workspace_id)+'">Delete</button>')).join('')||'<p class="muted">No saved workspaces yet.</p>';
 $('workspace-list').querySelectorAll('[data-workspace-open]').forEach(b=>b.addEventListener('click',()=>{const w=data.workspaces.find(x=>x.workspace_id===b.dataset.workspaceOpen);if(!w)return;try{localStorage.setItem('cosmicSpacesWorkspacePendingV1',JSON.stringify(w));status('Workspace staged. Open Cosmic Spaces to apply this saved layout.')}catch(_){status('Could not stage this workspace.',true)}}));
 $('workspace-list').querySelectorAll('[data-workspace-share]').forEach(b=>b.addEventListener('click',async()=>{
  const recipient=prompt('Share this Cosmic Spaces workspace with an accepted friend (username):','');if(!recipient?.trim())return;
  await call('workspace_share_create',{workspace_id:b.dataset.workspaceShare,recipient:recipient.trim()});status('Workspace shared. The recipient can open it as their own copy.');await loadWorkspaceShares();
 }));
 $('workspace-list').querySelectorAll('[data-workspace-delete]').forEach(b=>b.addEventListener('click',()=>run('workspace_delete',{workspace_id:b.dataset.workspaceDelete},loadWorkspaces)));
 await loadWorkspaceShares();
}
async function saveWorkspace(){
 let layout;try{layout=JSON.parse($('workspace-layout').value)}catch(_){throw new Error('Workspace layout must be valid JSON.')}
 if(!layout||typeof layout!=='object'||!Array.isArray(layout.items))throw new Error('Workspace layout needs an items array.');
 await run('workspace_save',{name:$('workspace-name').value,layout},loadWorkspaces);
}
async function savePublicProfile(){
 const data=await call('public_profile_save',{display_name:$('public-name').value,bio:$('public-bio').value,avatar_color:$('public-color').value,enabled:$('public-enabled').checked,show_favorites:$('public-favorites').checked,selected_badges:[]});
 const link=new URL(location.href);link.search='';link.hash='';link.searchParams.set('profile',account.username);
 const box=$('public-profile-link');box.textContent='';
 if(data.profile.enabled){const text=document.createElement('span');text.textContent='Profile sharing is enabled. ';box.appendChild(text);const a=document.createElement('a');a.href=link.href;a.textContent='Open/share profile link';a.className='button';a.target='_blank';a.rel='noopener noreferrer';box.appendChild(a);const copy=document.createElement('button');copy.textContent='Copy link';copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(link.href);status('Profile link copied.')}catch(_){status(link.href)}});box.appendChild(copy);}else box.textContent='Profile saved privately. Enable sharing to publish it.';
 status('Profile settings saved.');
}
function accountRequestQueueStatus(message,error=false){
 const node=$('account-request-queue-status');if(!node)return;
 node.textContent=message;node.className='status'+(error?' error':' good');
}
function renderAccountRequestQueue(requests){
 const host=$('account-request-queue-list');if(!host)return;
 const rows=Array.isArray(requests)?requests:[];
 if(!rows.length){host.innerHTML='<p class="muted">There are no pending account requests.</p>';return;}
 host.innerHTML=rows.map(row=>{
  const created=Number(row.created_at)||0;
  const details=[
   'Requested '+(created?new Date(created).toLocaleString():'date unavailable'),
   row.preferred_name?'Private name: '+row.preferred_name:'',
   row.private_name_prompted?'The applicant chose not to provide a private name.':'',
   row.request_message?'Message: '+row.request_message:''
  ].filter(Boolean).join(' · ');
  const action=row.status==='pending'
   ?'<div class="row"><button class="primary" data-account-queue-decision="allow" data-request-id="'+safe(row.id)+'">Allow account creation</button><button data-account-queue-decision="block" data-request-id="'+safe(row.id)+'">Block account creation</button></div>'
   :'<p class="muted">'+safe(row.status_message||'This request is currently being processed. Refresh the queue shortly.')+'</p>';
  return '<article class="item" data-account-request-row="'+safe(row.id)+'"><b>@'+safe(row.username)+'</b><br><small>'+safe(details)+'</small>'+(row.stale?'<p class="muted">A previous review was interrupted. You can safely choose Allow or Block again.</p>':'')+action+'</article>';
 }).join('');
 host.querySelectorAll('[data-account-queue-decision]').forEach(button=>button.addEventListener('click',()=>decideQueuedAccountRequest(button)));
}
async function loadAccountRequests(options={}){
 const panel=$('account-request-queue');if(!panel)return false;
 const storedName=storedAccountUsername().toLowerCase();
 const signedIn=readAccount();
 // Always replace the in-memory credentials from storage, including clearing
 // them after sign-out or token removal in another tab.
 account=signedIn;
 const ownerIdentity=String(signedIn?.username||storedName).toLowerCase()==='thedevilangel';
 if(!ownerIdentity){panel.hidden=true;return false;}
 panel.hidden=false;
 if(!account){
  accountRequestQueueStatus('Your owner account is not connected to Cosmic Cloud in this browser. Open Games, sign in again, then refresh this queue. Requests are not deleted.',true);
  if(accountRequestQueueCache)renderAccountRequestQueue(accountRequestQueueCache);
  return false;
 }
 if(!isOwner()){
  accountRequestQueueStatus('Sign in with the Cosmic owner account to review signup requests.',true);
  return false;
 }
 if(accountRequestQueueBusy)return false;
 accountRequestQueueBusy=true;
 const refresh=$('account-requests-refresh');if(refresh)refresh.disabled=true;
 if(!options.quiet)accountRequestQueueStatus('Connecting to Cosmic Cloud and checking pending requests…');
 try{
  const data=await call('account_requests_list');
  accountRequestQueueCache=Array.isArray(data.requests)?data.requests:[];
  renderAccountRequestQueue(accountRequestQueueCache);
  if(!options.quiet)accountRequestQueueStatus('Connected to Cosmic Cloud · '+Number(data.pending_count||0)+' awaiting review'+(Number(data.processing_count||0)?' · '+Number(data.processing_count)+' processing':'')+'.');
  return true;
 }catch(error){
  const message=friendlyCloudError(error);
  if(accountRequestQueueCache)renderAccountRequestQueue(accountRequestQueueCache);
  else $('account-request-queue-list').innerHTML='<p class="muted">The request list has not loaded yet. Use Retry to reconnect.</p>';
  accountRequestQueueStatus(message+(accountRequestQueueCache?' The last successfully loaded request list is still shown; retry to check for updates.':''),true);
  return false;
 }finally{
  accountRequestQueueBusy=false;if(refresh)refresh.disabled=false;
 }
}
async function decideQueuedAccountRequest(button){
 const requestId=String(button.dataset.requestId||''),decision=String(button.dataset.accountQueueDecision||'');
 if(!requestId||!['allow','block'].includes(decision))return;
 const host=$('account-request-queue-list');
 const row=[...(host?.querySelectorAll('[data-account-request-row]')||[])].find(node=>node.dataset.accountRequestRow===requestId);
 const buttons=row?[...row.querySelectorAll('[data-account-queue-decision]')]:[];
 buttons.forEach(node=>node.disabled=true);
 accountRequestQueueStatus(decision==='allow'?'Creating the approved account…':'Blocking account creation…');
 try{
  const result=await call('account_request_decide',{request_id:requestId,decision});
  if(decision==='allow'&&result.account_verified!==true)throw new Error('account-not-verified');
  if(decision==='block'&&result.status!=='blocked')throw new Error('request-not-verified');
  accountRequestQueueCache=(accountRequestQueueCache||[]).filter(item=>String(item.id)!==requestId);
  renderAccountRequestQueue(accountRequestQueueCache);
  // The decision is already confirmed. Refresh errors must not reverse that result.
  const refreshed=await loadAccountRequests({quiet:true});
  const confirmation=decision==='allow'
   ?'Approved and verified: Cosmic Cloud saved the account and its login credentials for @'+String(result.username||'the requested user')+'.'
   :'Blocked. This username cannot create an account from that request.';
  accountRequestQueueStatus(confirmation+(refreshed?' The request queue is up to date.':' The decision was saved, but the queue could not refresh. Press Refresh to check again.'));
 }catch(error){
  buttons.forEach(node=>node.disabled=false);
  accountRequestQueueStatus(friendlyCloudError(error),true);
  if(['request-in-progress','request-cancelled','request-not-found','request-state-changed','request-not-actionable','request-already-approved'].includes(String(error?.message||'')))await loadAccountRequests({quiet:true});
 }
}

function deviceLoginQueueStatus(message,error=false){
 const node=$('device-login-queue-status');if(!node)return;
 node.textContent=message;node.className='status'+(error?' error':' good');
}
function renderDeviceLoginQueue(requests){
 const host=$('device-login-queue-list');if(!host)return;
 const rows=Array.isArray(requests)?requests:[];
 if(!rows.length){host.innerHTML='<p class="muted">There are no pending new-device login requests.</p>';return;}
 host.innerHTML=rows.map(row=>{
  const created=Number(row.created_at)||0,expires=Number(row.expires_at)||0;
  const details=[
   'Requested '+(created?new Date(created).toLocaleString():'time unavailable'),
   'IP address: '+(row.ip_address||'Unavailable'),
   'Browser: '+(row.user_agent||'Not provided'),
   'Request expires '+(expires?new Date(expires).toLocaleString():'time unavailable')
  ].join(' · ');
  const actions='<div class="row"><button class="primary" data-device-login-decision="allow" data-request-id="'+safe(row.id)+'">Approve device</button><button data-device-login-decision="block" data-request-id="'+safe(row.id)+'">Deny login</button></div>';
  return '<article class="item" data-device-login-row="'+safe(row.id)+'"><b>@'+safe(row.username)+'</b><br><small>'+safe(details)+'</small>'+actions+'</article>';
 }).join('');
 host.querySelectorAll('[data-device-login-decision]').forEach(button=>button.addEventListener('click',()=>decideDeviceLoginRequest(button)));
}
async function loadDeviceLoginRequests(options={}){
 const panel=$('device-login-queue');if(!panel)return false;
 const storedName=storedAccountUsername().toLowerCase(),signedIn=readAccount();
 account=signedIn;
 const ownerIdentity=String(signedIn?.username||storedName).toLowerCase()==='thedevilangel';
 if(!ownerIdentity){panel.hidden=true;return false;}
 panel.hidden=false;
 if(!account){
  deviceLoginQueueStatus('The Cosmic owner account is not connected in this browser. Sign in with the owner account to review device logins.',true);
  if(deviceLoginQueueCache)renderDeviceLoginQueue(deviceLoginQueueCache);
  return false;
 }
 if(!isOwner()){
  deviceLoginQueueStatus('Only the Cosmic owner can review new-device login requests.',true);
  return false;
 }
 if(deviceLoginQueueBusy)return false;
 deviceLoginQueueBusy=true;
 const refresh=$('device-login-requests-refresh');if(refresh)refresh.disabled=true;
 if(!options.quiet)deviceLoginQueueStatus('Checking for new-device login requests…');
 try{
  const data=await call('device_login_requests_list');
  deviceLoginQueueCache=Array.isArray(data.requests)?data.requests:[];
  renderDeviceLoginQueue(deviceLoginQueueCache);
  if(!options.quiet)deviceLoginQueueStatus('Connected · '+Number(data.pending_count||0)+' pending device login request(s).');
  return true;
 }catch(error){
  if(deviceLoginQueueCache)renderDeviceLoginQueue(deviceLoginQueueCache);
  else $('device-login-queue-list').innerHTML='<p class="muted">The device login queue has not loaded yet. Use Retry to reconnect.</p>';
  deviceLoginQueueStatus(friendlyCloudError(error),true);
  return false;
 }finally{
  deviceLoginQueueBusy=false;if(refresh)refresh.disabled=false;
 }
}
async function decideDeviceLoginRequest(button){
 const requestId=String(button.dataset.requestId||''),decision=String(button.dataset.deviceLoginDecision||'');
 if(!requestId||!['allow','block'].includes(decision))return;
 const host=$('device-login-queue-list');
 const row=[...(host?.querySelectorAll('[data-device-login-row]')||[])].find(node=>node.dataset.deviceLoginRow===requestId);
 const buttons=row?[...row.querySelectorAll('[data-device-login-decision]')]:[];
 buttons.forEach(node=>node.disabled=true);
 deviceLoginQueueStatus(decision==='allow'?'Approving this browser for the account…':'Denying the login request…');
 try{
  const result=await call('device_login_request_decide',{request_id:requestId,decision});
  const expected=decision==='allow'?'approved':'blocked';
  if(result.status!==expected)throw new Error('request-not-actionable');
  deviceLoginQueueCache=(deviceLoginQueueCache||[]).filter(item=>String(item.id)!==requestId);
  renderDeviceLoginQueue(deviceLoginQueueCache);
  const refreshed=await loadDeviceLoginRequests({quiet:true});
  const confirmation=decision==='allow'
   ?'Approved the new browser for @'+String(result.username||'the account')+'. The person can retry login now; future logins from this browser will not need another approval.'
   :'Denied the new-device login for @'+String(result.username||'the account')+'. No account session was created.';
  deviceLoginQueueStatus(confirmation+(refreshed?'':' The decision was saved, but the queue could not refresh. Press Refresh to check again.'));
 }catch(error){
  buttons.forEach(node=>node.disabled=false);
  deviceLoginQueueStatus(friendlyCloudError(error),true);
  if(['request-not-found','request-not-actionable','request-expired','request-already-approved','request-already-blocked'].includes(String(error?.message||'')))await loadDeviceLoginRequests({quiet:true});
 }
}

async function loadNotifications(){
 const host=$('notification-list');
 if(!host)return;
 const accountPromise=account
  ? call('notifications_list').then(data=>({ok:true,data})).catch(error=>({ok:false,error}))
  : Promise.resolve({ok:false,error:new Error('Sign in to see account notifications.')});
 const sitePromise=fetch(SITE_API+'?global='+Date.now(),{cache:'no-store'})
  .then(async response=>{if(!response.ok)throw new Error('Global notices request failed ('+response.status+')');return response.json()})
  .catch(error=>({ok:false,error}));
 const updatesPromise=fetch(SITE_ROOT+'pages/lessons/updates.html?notifications='+Date.now(),{cache:'no-store'})
  .then(async response=>{if(!response.ok)throw new Error('Update News request failed ('+response.status+')');return response.text()})
  .then(source=>{
    const doc=new DOMParser().parseFromString(source,'text/html');
    return [...doc.querySelectorAll('.update')].map((node,index)=>({
      id:index,
      title:(node.querySelector('h2')?.textContent||'Cosmic update').trim(),
      body:[...node.querySelectorAll('p, li')].map(part=>part.textContent.trim()).filter(Boolean).join(' · '),
      date:(node.querySelector('.update-date')?.textContent||'').trim()
    })).filter(entry=>entry.title||entry.body);
  })
  .catch(error=>({ok:false,error}));
 const [siteResult,updatesResult,accountResult]=await Promise.all([sitePromise,updatesPromise,accountPromise]);
 const site=siteResult?.ok===false?null:siteResult;
 const global=site?.global&&typeof site.global==='object'?site.global:{};
 const globalNotices=[];
 const addNotice=(label,value)=>{
  if(!value||typeof value!=='object')return;
  const body=String(value.text||'').trim();
  if(!body)return;
  const created=Number(value.created_at||value.updated_at||0);
  const when=created>0&&Number.isFinite(created)?new Date(created).toLocaleString():'';
  globalNotices.push({label,body,when});
 };
 // Generic announcements are informational content, not user notifications.
 addNotice('Site Banner',global.site_banner);
 addNotice('Global Notice',global.global_notice);
 addNotice('Global Message',global.global_message);
 addNotice('Broadcast',global.broadcast);
 const updates=Array.isArray(updatesResult)?updatesResult:[];
 const accountData=accountResult?.ok?accountResult.data:null;
 let output='<h3>Global notices</h3>';
 output+=globalNotices.length
  ? globalNotices.map(n=>item('📣 '+n.label,[n.when,n.body].filter(Boolean).join(' · '),'<span class="pill">Global</span>')).join('')
  : '<p class="muted">No active global notices right now.</p>';
 output+='<h3>Update News</h3><p class="muted">This list reads every card directly from Cosmic Updates and refreshes automatically after new cards are published.</p>';
 output+=updates.length
  ? updates.map(n=>item(n.title,[n.date,n.body].filter(Boolean).join(' · '),'<span class="pill">Update News</span>')).join('')
  : '<p class="muted">No Update News cards could be loaded.</p>';
 output+='<p><a class="button" href="'+safe(SITE_ROOT+'pages/lessons/updates.html')+'">Open Update News</a></p>';
 output+='<h3>Your account notifications</h3>';
 if(accountData){
  output+='<p class="muted">'+Number(accountData.unread_count||0)+' unread · signed in as '+safe(account?.username||'your account')+'</p>';
  output+=(accountData.notifications||[]).map(n=>{
   const details=n.details&&typeof n.details==='object'?n.details:{};
   const requestId=n.type==='account_signup_request'&&isOwner()?String(details.request_id||''):'';
   const banAppeal=isOwner()&&n.type==='site_ban_appeal';
   const requestedAt=Number(details.request_created_at||n.created_at)||0;
   const requestMeta=requestId?[
    details.username?'Username: @'+String(details.username).replace(/^@/,''):'',
    requestedAt?'Requested: '+new Date(requestedAt).toLocaleString():'',
    details.request_message?'Message: '+String(details.request_message):'',
    details.request_status_message?String(details.request_status_message):''
   ].filter(Boolean).join(' · '):'';
   const date=requestId?'':new Date(n.created_at).toLocaleString();
   let actionButtons='';
   const requestDecision=String(details.request_decision||'').toLowerCase();
   const requestStatus=String(details.request_status||'missing').toLowerCase();
   if(requestId&&requestStatus==='pending'){
    actionButtons='<div class="row"><button data-account-request-decision="allow" data-request-id="'+safe(requestId)+'" data-notification-id="'+safe(n.id)+'">Allow account creation</button><button data-account-request-decision="block" data-request-id="'+safe(requestId)+'" data-notification-id="'+safe(n.id)+'">Block account creation</button></div>';
   }else if(requestId){
    const statusLabels={approving:'review in progress',approved:'approved',blocked:'blocked',cancelled:'cancelled',missing:'no longer available','account-mismatch':'needs a fresh signup request'};
    const statusLabel=statusLabels[requestStatus]||'not actionable';
    actionButtons='<div class="row"><span class="pill">Request '+safe(statusLabel)+'</span>'+(n.read_at?'':'<button data-notify-read="'+safe(n.id)+'">Dismiss notification</button>')+'</div>';
   }else if(banAppeal){
    actionButtons='<div class="row"><button data-open-ban-appeals="1" data-notification-id="'+safe(n.id)+'" data-notification-read="'+(n.read_at?'1':'0')+'">Review appeal</button>'+(n.read_at?'':'<button data-notify-read="'+safe(n.id)+'">Mark read</button>')+'</div>';
   }else if(!n.read_at){
    actionButtons='<button data-notify-read="'+safe(n.id)+'">Mark read</button>';
   }
   return item((n.read_at?'':'● ')+n.title,[n.body,requestMeta,date].filter(Boolean).join(' · '),actionButtons);
  }).join('')||'<p class="muted">No account notifications yet.</p>';
 }else{
  output+='<p class="muted">'+(account?'Account notifications could not be loaded.':'Sign in to Cosmic Account to see private account notifications.')+'</p>';
 }
 if(account&&accountResult?.ok===false)output+='<p class="muted">Account notifications are temporarily unavailable: '+safe(friendlyCloudError(accountResult.error))+'. The separate account-request queue above can still be refreshed.</p>';
 if(siteResult?.ok===false)output+='<p class="muted">Global notices could not be reached. They will retry on the next refresh.</p>';
 if(!Array.isArray(updatesResult))output+='<p class="muted">Update News could not be reached. It will retry on the next refresh.</p>';
 host.innerHTML=output;
 host.querySelectorAll('[data-notify-read]').forEach(button=>button.addEventListener('click',()=>run('notification_read',{id:button.dataset.notifyRead},loadNotifications)));
 host.querySelectorAll('[data-account-request-decision]').forEach(button=>button.addEventListener('click',async()=>{
  const decision=button.dataset.accountRequestDecision,requestId=button.dataset.requestId,notificationId=button.dataset.notificationId;
  const siblings=[...host.querySelectorAll('[data-account-request-decision]')].filter(node=>node.dataset.requestId===requestId);
  siblings.forEach(node=>node.disabled=true);
  const result=await run('account_request_decide',{request_id:requestId,notification_id:notificationId,decision},loadNotifications);
  if(!result)siblings.forEach(node=>node.disabled=false);

 }));
 host.querySelectorAll('[data-open-ban-appeals]').forEach(button=>button.addEventListener('click',async()=>{
  const result=await run('site_ban_appeals_list',{},async data=>{
   await loadBanAppeals(data);
   $('ban-appeal-queue')?.scrollIntoView({behavior:'smooth',block:'center'});
  });
  if(result&&button.dataset.notificationRead!=='1'){
   await run('notification_read',{id:button.dataset.notificationId},loadNotifications);
  }
 }));
}
async function loadAdmin(){
 if(!isOwner()){$('dev-gate').textContent='Owner account required; administrative APIs enforce this server-side.';return;}
 $('dev-gate').textContent='Owner session detected. Server still checks each administrative request.';$('dev-tools').classList.remove('hide');
 const data=await call('feature_flags_get');
 $('feature-flags').innerHTML=(data.flags||[]).map(f=>'<label class="item"><input type="checkbox" data-flag="'+safe(f.key)+'" '+(f.enabled?'checked':'')+'>'+safe(f.key.replace(/_/g,' '))+'<br><small>'+safe(f.note||'Default enabled unless explicitly disabled')+'</small></label>').join('');
 $('feature-flags').querySelectorAll('[data-flag]').forEach(b=>b.addEventListener('change',()=>run('feature_flag_set',{key:b.dataset.flag,enabled:b.checked},loadAdmin)));
}
async function refreshAll(){
 if(!$('account-state')||!$('main-content'))return;
 account=readAccount();
 if($('back-games'))$('back-games').href=(location.hostname.endsWith('.github.io')?'/cosmic/':'/')+'pages/lessons/lessons.html';
 const params=new URLSearchParams(location.search),publicName=params.get('profile');
 if(publicName){$('main-content').classList.add('hide');await renderPublicProfile(publicName);return;}
 $('account-state').textContent=account?'Signed in as '+account.username+'. Cloud features use this account.':'No Cloud account found. Open Games and sign in from Cosmic Account before saving features.';
 if(!account){
  // The owner queue can still explain a missing/expired saved token. It is
  // intentionally independent from notifications and remains outside dev-tools.
  await Promise.allSettled([loadNotifications(),loadAccountRequests(),loadDeviceLoginRequests()]);
  status('Sign in to use account-scoped Cloud features. Global notices and Update News remain available without signing in.',true);
  return;
 }
 status('Loading your Cloud data…');
 const results=await Promise.allSettled([loadAchievements(),loadQuizzes(),loadGuides(),loadTickets(),loadYouTube(),loadSync(),loadWorkspaces(),loadNotifications(),loadPushControls(),loadAdmin(),loadAccountRequests(),loadDeviceLoginRequests(),loadLearningPaths(),loadPlayerShowcase()]);
 const failed=results.filter(x=>x.status==='rejected');
 if(failed.length)status(failed.length+' section(s) could not load. '+failed.map(x=>x.reason?.message||'Unknown error').join(' · '),true);else status('All available feature sections loaded.');
}
async function renderPublicProfile(username){
 const host=$('public-profile-view');host.classList.remove('hide');
 try{
  const data=await call('public_profile_get',{username}),p=data.profile||{},showcase=p.showcase||{},visibility=showcase.visibility||{};
  if(!p.enabled){host.innerHTML='<h2>Profile not public</h2><p class="muted">This user has not enabled public profile sharing.</p>';return;}
  const list=(heading,values)=>Array.isArray(values)&&values.length?'<section><h2>'+heading+'</h2><ul>'+values.map(value=>'<li>'+safe(value)+'</li>').join('')+'</ul></section>':'';
  let sections='';
  if(visibility.favorites)sections+=list('Featured games',showcase.featured_games);
  if(visibility.badges)sections+=list('Featured badges',showcase.featured_badges);
  if(visibility.guides)sections+=list('Contributed guides',showcase.featured_guides);
  if(visibility.communities)sections+=list('Community contributions',showcase.featured_communities);
  if(visibility.intro)sections+='<section><h2>About</h2><p>'+safe(showcase.introduction||'')+'</p><p class="muted">'+safe(showcase.preferred_categories||'')+'</p></section>';
  host.innerHTML='<div class="public-avatar" style="background:'+safe(p.avatar_color||'#2dccff')+'">'+safe((p.display_name||p.username||'?').slice(0,1).toUpperCase())+'</div><h1>'+safe(p.display_name||p.username)+'</h1><p class="muted">@'+safe(p.username)+'</p><p>'+safe(p.bio||'')+'</p>'+((p.selected_badges||[]).map(b=>'<span class="pill">'+safe(b)+'</span>').join(' '))+'<h2>Favorites</h2>'+((p.favorites||[]).map(item=>'<p>'+safe(item.item_name)+' · '+safe(item.kind)+'</p>').join('')||'<p class="muted">No public favorites shared.</p>')+sections;
 }catch(error){host.innerHTML='<h2>Profile unavailable</h2><p class="muted">'+safe(error.message)+'</p>';}
}

const FEATURE_TOUR_STEPS=[
 {id:'achievements',title:'Feature 1 of 30 · Achievements & XP',text:'Review your account XP, level, unlocks, and progress. Refresh progress to reload your saved state. Game-reported scores are untrusted and do not automatically grant XP.'},
 {id:'accessibility',title:'Feature 2 of 30 · Accessibility Profiles',text:'Save per-game touch scale, contrast, reduced-motion preferences, and supported key remaps. Sign in to save profiles to Cosmic Cloud. Cross-origin games keep their browser security boundaries.'},
 {id:'quizzes',title:'Feature 3 of 30 · Community quizzes and attempts',text:'Create quiz drafts, submit packs for approval, play published quizzes, and review your server-graded score history.'},
 {id:'support',title:'Feature 4 of 30 · Support Tickets & Reports',text:'Submit help requests, bug reports, content reports, or feature suggestions. Your tickets and reply threads appear in this section, with status updates where supported.'},
 {id:'youtube-library',title:'Feature 5 of 30 · YouTube Library',text:'Save videos to Watch Later or History, create playlists, add videos to a playlist, open saved videos, and remove items.'},
 {id:'sync-controls',title:'Feature 6 of 30 · Sync Preferences',text:'Choose which categories to include in your Cloud Profile sync flow. Saving preferences does not automatically overwrite local or Cloud data. Use the Cloud Conflict Center below to compare snapshots and explicitly resolve a conflict; stale choices are rejected and local-only device data is preserved.'},
 {id:'spaces-workspaces',title:'Feature 7 of 30 · Cosmic Spaces Workspaces',text:'Save named layouts of Cosmic surfaces, then stage and apply them in Cosmic Spaces. Share a saved workspace with an accepted friend as a read-only copy; shares expire after 30 days and can be revoked. Refresh or delete your saved workspaces here.'},
 {id:'public-profile',title:'Feature 8 of 30 · Public Profile',text:'Set a display name, bio, and avatar color. Public profiles remain private until you enable sharing and save. Never put sensitive information in a public bio.'},
 {id:'notifications',title:'Feature 9 of 30 · Notifications and browser push',text:'See in-app updates and account notices, enable browser push when the Worker keys are configured, and choose which notification categories can reach each subscribed device.'},
 {id:'developer',title:'Feature 10 of 30 · Developer Dashboard',text:'Owner-only tools include custom achievement definitions, feature flags, aggregate diagnostics, and moderation queues. The backend independently enforces these permissions.'},
 {id:'feature-group-dms',title:'Feature 11 of 30 · Private group conversations',text:'Open Cosmic Chat from the card to create a group with two to fourteen people. Invited members must accept before they can see the private group history.'},
 {id:'quiz-attempts',title:'Feature 12 of 30 · Quiz attempts and score history',text:'Start an approved quiz, answer its shuffled questions, and submit it. Cosmic Cloud grades the attempt and stores your score and result history.'},
 {id:'game-guides',title:'Feature 13 of 30 · Community Game Guides',text:'Browse approved guides, open their text, report content, or save your own guide drafts and submit them for moderation. Invite an accepted friend to co-author an unpublished draft; revision checks prevent stale edits, and only the guide owner can submit it for moderation. Spoilers can be flagged.'},
 {id:'feature-ban-appeals',title:'Feature 14 of 30 · Permanent-ban appeals',text:'Banned members can request a review from their Cosmic access-restricted screen. The owner appeal queue is in the Developer Dashboard; overturning a decision clears the related ban records.'},
 {id:'push-controls',title:'Feature 15 of 30 · Browser push notifications',text:'Enable push only after the server has its VAPID keys configured and you grant browser permission. Choose which account event categories can reach each subscribed device.'},
 {id:'feature-ai-coach',title:'Feature 16 of 30 · AI Game Coach',text:'Open a game and press the Game Coach button in its Cosmic game shell. Ask for help with rules, controls, or hints. The coach receives the game title and your question only; it cannot see or control the game.'},
 {id:'feature-group-dms',title:'Feature 17 of 30 · Live Chat',text:'Cosmic Chat uses a live connection for new messages, edits, reactions, and typing indicators. It reconnects when needed and falls back to polling if a live connection is unavailable. Group conversations remain private to accepted members.'},
 {id:'youtube-community',title:'Feature 18 of 30 · Cosmic YouTube Discussions',text:'Open a video in Cosmic YouTube to comment below the player, reply, react, edit or delete your own recent comments, and report comments. These are separate from YouTube’s own comment system.'},
 {id:'continue-watching',title:'Feature 19 of 30 · Continue Watching',text:'Signed-in accounts save playback position and duration to the existing YouTube cloud library. Unfinished videos appear in Continue Watching, with a prompt to resume from the last saved position.'},
 {id:'social-activity',title:'Feature 20 of 30 · Friends Activity Feed',text:'Activity sharing is off by default. Choose whether friends can see recent games, achievements, or published content. Pause or clear your activity, or hide individual feed items. Only accepted friends can view shared activity.'},
 {id:'cosmic-hub-feed',title:'Feature 21 of 30 · Cosmic Hub + Apps Activity Feed',text:'The opt-in friends feed also appears in Cosmic Hub and Apps, so you can see accepted friends’ updates without opening the Feature Center. Sharing stays off until each person turns it on.'},
 {id:'quiz-duels',title:'Feature 22 of 30 · Quiz Duels',text:'Challenge an accepted friend using an approved quiz. Both players receive the same shuffled question order, can submit one attempt each, and see server-graded scores after both finish.'},
 {id:'account-export',title:'Feature 23 of 30 · Account Archive',text:'In Cosmic Studio → Account Security & Data, export your existing cloud and local data as a versioned JSON archive. It includes supported chat, social, quiz, guide, YouTube, Spaces, accessibility, support, appeal, and profile records. Studio follows 500-row pages until every collection is downloaded; credentials are redacted.'},
 {id:'creator-analytics',title:'Feature 24 of 30 · Creator Analytics',text:'Owners of approved Cosmic extensions can see aggregate installation counts, active installations during the last 30 days, and version adoption in Studio. Installer identities are hashed and not shown to publishers.'},
 {id:'activity-journal',title:'Feature 25 of 30 · Scalable Activity Journal',text:'Large game-activity profiles are automatically moved to a per-account lazy journal at a size threshold. Cosmic preserves existing stats and recent activity, loads records as needed, and keeps the old profile recoverable if storage fails.'},
 {id:'feature-communities',title:'Feature 26 of 30 · Cosmic Communities',text:'Create private, persistent text communities in Cosmic Chat. Invite accepted friends; invitees must accept before they can read channels. Owners and admins can manage channels and membership.'},
 {id:'feature-audio-calls',title:'Feature 27 of 30 · Friend Audio Calls',text:'Open a one-to-one DM with an accepted friend to reveal the Audio call button. The recipient must accept before microphone capture starts. Calls are audio-only, are not recorded by Cosmic, and use STUN without a TURN relay, so some networks may not connect.'},
 {id:'learning-paths',title:'Feature 28 of 30 · Cosmic Learning Paths',text:'Explore published paths made from approved guides, quizzes, and catalog games. The authoring tool is currently owner-only and no sample paths are seeded. Game and guide steps are acknowledged by the learner; quiz steps require a completed server-graded attempt.'},
 {id:'cloud-conflict-center',title:'Feature 29 of 30 · Cloud Conflict Resolution',text:'Compare local and Cloud snapshots before choosing which version to keep. Cosmic rejects stale choices with a compare-and-swap check and preserves local-only device data when applying Cloud values.'},
 {id:'self-repair',title:'Feature 30 of 30 · Self-Repair Center',text:'Run privacy-safe diagnostics and use the non-destructive shell refresh or account revalidation actions. Self-Repair does not clear saved data, unregister the service worker, or sign you out.'},
{id:'community-events',title:'Feature 31 of 39 · Cosmic Community Events',text:'Create events with title, description, start/end times, time zone, featured game, Room code, and attendance limit. Members RSVP (Going/Maybe/Not Going), get reminders, and see past events. Restricted to owners/mods.'},
{id:'player-showcase',title:'Feature 32 of 39 · Player Showcase',text:'Feature favorite games, earned badges, approved guides, community contributions, and an intro with preferred categories. Each section has separate visibility control. Private by default, explicit opt-in.'},
{id:'guide-companion',title:'Feature 33 of 39 · Game Guide Companion Mode',text:'Open an approved guide with Play With Guide to launch the game and guide side-by-side in Spaces. Step navigator, spoiler-hidden hints, mark steps complete. Mobile collapses to a panel.'},
{id:'cosmic-handoff',title:'Feature 34 of 39 · Cosmic Handoff',text:'Send game cards, YouTube videos, guides, Pr-xy URLs, or Spaces workspaces to your other signed-in devices. Handoff inbox shows title, source, expiration. Not full browser sync — just the specific link.'},
{id:'live-presence',title:'Feature 35 of 39 · Cosmic Live Presence',text:'Friends see "Playing [Game]" in Chat and Hub when you launch a game. Opt-in, expires after 90s no heartbeat. Click to open game or join Room. Respects friend/block relationships.'},
{id:'discovery-engine',title:'Feature 36 of 39 · Cosmic Discovery Engine',text:'Personalized lanes: Because You Played, Something New, Quick Picks, Play With Friends, Backlog Picks. Each explains why. Not interested control. Uses profile + catalog data.'},
{id:'playtime-insights',title:'Feature 37 of 39 · Cosmic Playtime Insights',text:'Game shell tracks foreground tab time. Weekly/monthly summaries: minutes, sessions, games, top categories. Automatic. Labels numbers as estimates.'},
{id:'quest-board',title:'Feature 38 of 39 · Cosmic Quest Board',text:'Weekly objectives: explore 3 categories, try new game, attend event, read guide, complete quiz. Progress on trusted actions. Modest XP/badges. No daily check-ins.'}
];
let featureTourRoot=null,featureTourIndex=0,featureTourTarget=null;
function stopFeatureGuide(){
 if(featureTourTarget)featureTourTarget.classList.remove('cfc-tour-target');
 featureTourTarget=null;
 featureTourRoot?.remove();featureTourRoot=null;
 try{document.getElementById('cfc-tour-style')?.remove()}catch(_){}
}
function renderFeatureGuideStep(){
 if(!featureTourRoot)return;
 const step=FEATURE_TOUR_STEPS[featureTourIndex];
 const target=$(step.id);
 if(!target){status('Could not find the section for '+step.title,true);stopFeatureGuide();return;}
 if(featureTourTarget)featureTourTarget.classList.remove('cfc-tour-target');
 featureTourTarget=target;
 target.classList.add('cfc-tour-target');
 target.scrollIntoView({behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
 featureTourRoot.querySelector('#cfc-tour-title').textContent=step.title;
 featureTourRoot.querySelector('#cfc-tour-text').textContent=step.text;
 featureTourRoot.querySelector('#cfc-tour-counter').textContent='Step '+(featureTourIndex+1)+' of '+FEATURE_TOUR_STEPS.length;
 featureTourRoot.querySelector('#cfc-tour-back').disabled=featureTourIndex===0;
 featureTourRoot.querySelector('#cfc-tour-next').textContent=featureTourIndex===FEATURE_TOUR_STEPS.length-1?'Finish':'Next';
}
async function createCommunityEvent() {
  if (!account) throw new Error('Sign in to create events.');
  const title = $('event-title').value.trim();
  const description = $('event-description').value.trim();
  const game = $('event-game').value.trim();
  const room = $('event-room').value.trim();
  const start = $('event-start').value;
  const end = $('event-end').value;
  const tz = $('event-tz').value.trim();
  const limit = Number($('event-limit').value);
  if (!title || !start || !end) throw new Error('Title, start time, and end time are required.');
  try {
    const result = await call('community_event_create', { title, description, game, room_code: room, start_time: start, end_time: end, timezone: tz, attendance_limit: limit || 0 });
    status('Event created: ' + result.event.title);
    $('event-title').value = ''; $('event-description').value = ''; $('event-game').value = ''; $('event-room').value = ''; $('event-start').value = ''; $('event-end').value = ''; $('event-tz').value = ''; $('event-limit').value = '';
    loadCommunityEvents();
  } catch (error) {
    status(friendlyCloudError(error), true);
  }
}

async function loadCommunityEvents() {
  try {
    const data = await call('community_event_list');
    const list = $('event-list');
    if (!list) return;
    list.innerHTML = (data.events || []).map(event => {
      const created = new Date(event.created_at).toLocaleString();
      const start = new Date(event.start_time).toLocaleString();
      const end = new Date(event.end_time).toLocaleString();
      const isOwner = event.owner === account.username;
      const canManage = isOwner || event.moderators?.includes(account.username);
      return `<article class="item" style="margin-bottom:16px;">
        <strong>${safe(event.title)}</strong>
        <div style="color:var(--muted);font-size:0.85rem;margin:4px 0;">${safe(event.description)}</div>
        <small>🎮 ${safe(event.featured_game || 'No featured game')} · 📍 ${safe(event.room_code || 'No Room')} · 🕐 ${start} - ${end} (${safe(event.timezone)}) · 👥 ${event.attendees_going || 0}/${event.attendance_limit || '∞'}</small>
        <div style="margin-top:8px;">
          <button class="primary" data-event-rsvp="going" data-event-id="${safe(event.id)}">Going</button>
          <button data-event-rsvp="maybe" data-event-id="${safe(event.id)}">Maybe</button>
          <button data-event-rsvp="not-going" data-event-id="${safe(event.id)}">Not Going</button>
          ${canManage ? `<button data-event-delete="${safe(event.id)}" style="margin-left:8px;color:#ff6b6b;">Delete</button>` : ''}
        </div>
      </article>`;
    }).join('') || '<p class="muted">No community events yet.</p>';
    
    list.querySelectorAll('[data-event-rsvp]').forEach(b => b.addEventListener('click', async () => {
      await call('community_event_rsvp', { event_id: b.dataset.eventId, response: b.dataset.eventRsvp });
      status('RSVP recorded.');
      loadCommunityEvents();
    }));
    list.querySelectorAll('[data-event-delete]').forEach(b => b.addEventListener('click', async () => {
      if (!confirm('Delete this event?')) return;
      await call('community_event_delete', { event_id: b.dataset.eventDelete });
      status('Event deleted.');
      loadCommunityEvents();
    }));
  } catch (error) {
    status(friendlyCloudError(error), true);
  }
}

function parseShowcaseList(id){
 return String($(id)?.value||'').split(/[\r\n,]+/).map(value=>value.trim()).filter(Boolean).slice(0,10);
}
async function loadPlayerShowcase(){
 if(!$('player-showcase')||!account)return;
 try{
  const data=await call('showcase-get',{username:account.username});
  const showcase=data.showcase||{},visibility=showcase.visibility||{};
  $('showcase-games').value=(showcase.featured_games||[]).join('\n');
  $('showcase-badges-list').value=(showcase.featured_badges||[]).join('\n');
  $('showcase-guides-list').value=(showcase.featured_guides||[]).join('\n');
  $('showcase-communities-list').value=(showcase.featured_communities||[]).join('\n');
  $('showcase-favorites').checked=visibility.favorites===true;
  $('showcase-badges').checked=visibility.badges===true;
  $('showcase-guides').checked=visibility.guides===true;
  $('showcase-communities').checked=visibility.communities===true;
  $('showcase-intro').checked=visibility.intro===true;
  $('showcase-categories').value=showcase.preferred_categories||'';
  $('showcase-intro-text').value=showcase.introduction||'';
  if($('showcase-status'))$('showcase-status').textContent='Showcase settings loaded.';
 }catch(error){if($('showcase-status'))$('showcase-status').textContent='Could not load Showcase: '+friendlyCloudError(error);}
}
async function savePlayerShowcase(){
 if(!account)throw new Error('Sign in to save showcase settings.');
 try{
  await call('showcase-save',{
   featured_games:parseShowcaseList('showcase-games'),
   featured_badges:parseShowcaseList('showcase-badges-list'),
   featured_guides:parseShowcaseList('showcase-guides-list'),
   featured_communities:parseShowcaseList('showcase-communities-list'),
   introduction:$('showcase-intro-text').value.trim(),
   preferred_categories:$('showcase-categories').value.trim(),
   visibility:{
    favorites:$('showcase-favorites').checked,
    badges:$('showcase-badges').checked,
    guides:$('showcase-guides').checked,
    communities:$('showcase-communities').checked,
    intro:$('showcase-intro').checked
   }
  });
  if($('showcase-status'))$('showcase-status').textContent='Showcase settings saved.';
  await loadPlayerShowcase();
 }catch(error){if($('showcase-status'))$('showcase-status').textContent='Could not save Showcase: '+friendlyCloudError(error);}
}

async function launchGuideCompanion() {
  if (!account) throw new Error('Sign in to use Guide Companion.');
  const guideId = $('companion-guide-id').value.trim();
  if (!guideId) throw new Error('Enter a guide ID.');
  try {
    const result = await window.CosmicSpaces.playWithGuide(guideId);
    if (result.ok) {
      status('Guide Companion launched in Cosmic Spaces.');
    } else {
      status('Could not launch: ' + result.error, true);
    }
  } catch (error) {
    status(friendlyCloudError(error), true);
  }
}

async function sendCosmicHandoff() {
  if (!account) throw new Error('Sign in to send handoffs.');
  const url = $('handoff-url').value.trim();
  const title = $('handoff-title').value.trim();
  const type = $('handoff-type').value;
  if (!url || !title) throw new Error('URL and title are required.');
  try {
    await call('handoff_send', { url, title, type });
    status('Handoff sent to your other devices.');
    $('handoff-url').value = ''; $('handoff-title').value = '';
    loadHandoffInbox();
  } catch (error) {
    status(friendlyCloudError(error), true);
  }
}

async function loadHandoffInbox() {
  try {
    const data = await call('handoff_list');
    const inbox = $('handoff-inbox');
    if (!inbox) return;
    inbox.innerHTML = (data.handoffs || []).map(h => {
      const created = new Date(h.created_at).toLocaleString();
      const expires = new Date(h.expires_at).toLocaleString();
      return `<article class="item" style="margin-bottom:12px;">
        <strong>${safe(h.title)}</strong> (${safe(h.type)})
        <div style="color:var(--muted);font-size:0.8rem;margin:4px 0;">Source: ${safe(h.source_device)} · Sent ${created} · Expires ${expires}</div>
        <div class="row" style="margin-top:8px;">
          <button class="primary" data-handoff-open="${safe(h.id)}">Open</button>
          <button data-handoff-dismiss="${safe(h.id)}">Dismiss</button>
        </div>
      </article>`;
    }).join('') || '<p class="muted">No handoff items.</p>';
    
    inbox.querySelectorAll('[data-handoff-open]').forEach(b => b.addEventListener('click', async () => {
      const handoff = (await call('handoff_list')).handoffs.find(h => h.id === b.dataset.handoffOpen);
      if (handoff) window.open(handoff.url, '_blank');
    }));
    inbox.querySelectorAll('[data-handoff-dismiss]').forEach(b => b.addEventListener('click', async () => {
      await call('handoff_dismiss', { handoff_id: b.dataset.handoffDismiss });
      loadHandoffInbox();
    }));
  } catch (error) {
    status(friendlyCloudError(error), true);
  }
}

function startFeatureGuide(){
 stopFeatureGuide();
 window.dispatchEvent(new CustomEvent('cosmic-feature-guide-start'));
 const style=document.createElement('style');
 style.id='cfc-tour-style';
 style.textContent='.cfc-tour-target{outline:4px solid #2dccff!important;outline-offset:5px!important;box-shadow:0 0 0 8px rgba(45,204,255,.22),0 0 28px rgba(45,204,255,.35)!important;scroll-margin-block:120px!important;position:relative;z-index:2147483646!important}';
 document.head.appendChild(style);
 featureTourIndex=0;
 featureTourRoot=document.createElement('div');
 featureTourRoot.id='cosmic-feature-tour-overlay';
 featureTourRoot.setAttribute('role','region');
 featureTourRoot.setAttribute('aria-label','Cosmic 30-feature guided tour');
 featureTourRoot.innerHTML='<section id="cosmic-feature-tour-box" role="dialog" aria-modal="false" aria-labelledby="cfc-tour-title" style="position:fixed;right:18px;bottom:18px;width:min(420px,calc(100vw - 28px));max-height:calc(100vh - 36px);overflow:auto;z-index:2147483647;box-sizing:border-box;padding:18px;border:1px solid #2dccff;border-radius:16px;background:rgba(5,14,22,.98);color:#effaff;box-shadow:0 22px 70px #000b;font:14px/1.5 system-ui,sans-serif"><div style="display:flex;justify-content:space-between;gap:12px;color:#2dccff;font-weight:900;letter-spacing:.1em;font-size:10px"><span>COSMIC FEATURE GUIDE</span><span id="cfc-tour-counter"></span></div><h2 id="cfc-tour-title" style="font-size:18px;margin:8px 0;color:#f6fcff"></h2><p id="cfc-tour-text" style="margin:0;color:#bfd2dd"></p><div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;margin-top:16px"><button id="cfc-tour-back" type="button">Back</button><button id="cfc-tour-exit" type="button">Exit tour</button><button id="cfc-tour-next" class="primary" type="button">Next</button></div></section>';
 document.body.appendChild(featureTourRoot);
 featureTourRoot.querySelectorAll('button').forEach(button=>{button.style.cssText+=';padding:8px 12px;border:1px solid #31718d;border-radius:9px;background:#0b2533;color:#e9faff;font:750 12px system-ui;cursor:pointer';});
 featureTourRoot.querySelector('#cfc-tour-next').style.cssText+=';background:#2dccff;color:#03151e;border-color:#2dccff';
 featureTourRoot.querySelector('#cfc-tour-back').addEventListener('click',()=>{featureTourIndex=Math.max(0,featureTourIndex-1);renderFeatureGuideStep();});
 featureTourRoot.querySelector('#cfc-tour-next').addEventListener('click',()=>{if(featureTourIndex===FEATURE_TOUR_STEPS.length-1){stopFeatureGuide();return;}featureTourIndex++;renderFeatureGuideStep();});
 featureTourRoot.querySelector('#cfc-tour-exit').addEventListener('click',stopFeatureGuide);
 renderFeatureGuideStep();
}
window.addEventListener('cosmic-feature-center-tour-start',startFeatureGuide);

function bind(id,fn){$(id)?.addEventListener('click',()=>Promise.resolve().then(fn).catch(reportError));}
bind('start-feature-tour',startFeatureGuide);
bind('invite-guide-collaborator',async()=>{
 if(!lastGuideDraftId)throw new Error('Open or save an unpublished guide draft first.');
 const member=$('guide-collaborator-username').value.trim();if(!member)throw new Error('Enter an accepted Cosmic friend username.');
 await call('guide_collaborator_invite',{id:lastGuideDraftId,member});$('guide-collaborator-username').value='';status('Guide collaboration invitation sent.');await loadGuides();
});
bind('load-learning-paths',loadLearningPaths);bind('create-learning-path',createLearningPath);bind('publish-learning-path',publishLearningPath);
bind('review-cloud-conflict',reviewCloudConflict);bind('keep-local-cloud',()=>resolveCloudConflict('keep-local'));bind('use-cloud-version',()=>resolveCloudConflict('use-cloud'));

bind('refresh-all',refreshAll);bind('account-requests-refresh',()=>loadAccountRequests());bind('device-login-requests-refresh',()=>loadDeviceLoginRequests());bind('load-achievements',loadAchievements);bind('load-access',loadAccessibility);bind('save-access',saveAccessibility);bind('create-quiz',createQuiz);bind('submit-quiz',async()=>{if(!lastQuizDraftId)throw new Error('Create a draft first, then submit it for review.');await call('quiz_pack_submit',{id:lastQuizDraftId});status('Quiz submitted for staff approval.');await loadQuizzes();});bind('create-ticket',createTicket);bind('yt-save',saveYouTube);bind('yt-create-playlist',createPlaylist);bind('save-sync',saveSync);bind('save-workspace',saveWorkspace);bind('load-workspaces',loadWorkspaces);bind('save-public-profile',savePublicProfile);bind('load-notifications',loadNotifications);bind('clear-notifications',async()=>{await call('notifications_clear');status('Read notifications cleared.');await loadNotifications();});bind('load-quiz-history',loadQuizHistory);bind('save-guide',saveGuide);bind('load-guides',loadGuides);bind('submit-guide',async()=>{if(!lastGuideDraftId)throw new Error('Save your guide draft first.');await call('guide_submit',{id:lastGuideDraftId});$('submit-guide').disabled=true;status('Guide submitted for review.');await loadGuides();});bind('enable-push',enablePush);bind('disable-push',disablePush);bind('save-push-preferences',savePushPreferences);bind('load-ban-appeals',()=>run('site_ban_appeals_list',{},loadBanAppeals));bind('load-guide-queue',()=>run('guide_queue_list',{},loadGuideModeration));
bind('save-showcase',savePlayerShowcase);bind('launch-companion',launchGuideCompanion);bind('create-custom-achievement',async()=>{
 if(!isOwner())throw new Error('Only the Cosmic owner can create achievement definitions.');
 const button=$('create-custom-achievement');button.disabled=true;
 try{
  const achievement={title:$('custom-achievement-title').value.trim(),description:$('custom-achievement-description').value.trim(),xp:Number($('custom-achievement-xp').value),trigger_type:$('custom-achievement-trigger').value,threshold:Number($('custom-achievement-threshold').value),secret:$('custom-achievement-secret').checked};
  if(!achievement.title||!achievement.description||!Number.isFinite(achievement.xp)||!Number.isFinite(achievement.threshold))throw new Error('Add a title, description, XP amount, and threshold first.');
  const result=await call('achievement_create',achievement);
  if(!result.achievement?.id)throw new Error('Cosmic Cloud did not confirm that the achievement was saved.');
  status('Achievement created: '+result.achievement.title+'.');
  $('custom-achievement-title').value='';$('custom-achievement-description').value='';
  await loadAchievements();
 }finally{button.disabled=false;}
});bind('load-diagnostics',async()=>{$('diagnostics').textContent=JSON.stringify(await call('admin_diagnostics'),null,2);});
window.addEventListener('storage',e=>{if(!e.key||e.key===ACCOUNT_KEY)refreshAll();});
window.addEventListener('cosmic-account-changed',()=>{account=readAccount();refreshAll();});
window.addEventListener('cosmic-account-authenticated',()=>{account=readAccount();refreshAll();});
window.addEventListener('cosmic-account-logged-out',()=>{account=null;accountRequestQueueCache=null;refreshAll();});
if(!window.__COSMIC_FEATURE_NOTIFICATIONS_POLL__){
 window.__COSMIC_FEATURE_NOTIFICATIONS_POLL__=true;
 window.setInterval(()=>{loadNotifications().catch(()=>{});if(isOwner()){loadAccountRequests({quiet:true}).catch(()=>{});loadDeviceLoginRequests({quiet:true}).catch(()=>{});}},30000);
}
document.addEventListener('DOMContentLoaded',()=>{
 if(window.CosmicCloudProfile?.inspectConflict){/* conflict banner is raised by automatic sync; review stays user-controlled */}

 $('guide-search')?.addEventListener('input',()=>loadGuides().catch(reportError));
 refreshAll();
 if(new URLSearchParams(location.search).has('profile'))return;
 let tourAccount='anonymous';
 try{
  const savedAccount=JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'null');
  if(savedAccount?.username)tourAccount=String(savedAccount.username).toLowerCase().replace(/[^a-z0-9_.-]/g,'_').slice(0,100)||'anonymous';
 }catch(_){}
 const autoKey='cosmicFeatureCenterAutoTourCountV1::'+tourAccount;
 let opens=0;
 try{opens=Math.max(0,Number(localStorage.getItem(autoKey))||0)}catch(_){}
 // The Platform tour owns its Feature Center handoff while its saved step is
 // inside the Feature Center section. A URL handoff starts this guide explicitly.
 let platformTourOwnsFeatureStep=false;
 try{
  const weekly=JSON.parse(localStorage.getItem('cosmicWeeklyTourState')||'null');
  platformTourOwnsFeatureStep=!!(weekly?.active&&Number(weekly.step)>=20&&Number(weekly.step)<=49);
 }catch(_){}
 const platformTourHandoff=new URLSearchParams(location.search).get('cosmicPlatformTour')==='1';
 if(platformTourHandoff){
  setTimeout(()=>{
   if(window.CosmicStartFeatureCenterTour)window.CosmicStartFeatureCenterTour();
   else startFeatureGuide();
   try{const nextUrl=new URL(location.href);nextUrl.searchParams.delete('cosmicPlatformTour');history.replaceState(null,'',nextUrl.href)}catch(_){}
  },900);
 }else if(opens<2&&!platformTourOwnsFeatureStep){
  try{localStorage.setItem(autoKey,String(opens+1))}catch(_){}
  setTimeout(startFeatureGuide,750);
 }
},{once:true});
})();