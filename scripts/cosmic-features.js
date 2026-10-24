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
let account=null,lastQuizDraftId='';
function readAccount(){try{const x=JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'null');if(x&&x.username&&(x.account_token||x.accountToken))return {username:String(x.username),account_token:String(x.account_token||x.accountToken)}}catch(_){}return null;}
function status(message,error=false){const el=$('global-status');if(!el)return;el.textContent=message;el.className='status'+(error?' error':' good');}
async function call(action,extra={}){
  if(!account&&action!=='public_profile_get')throw new Error('Sign in to a Cosmic Cloud account first.');
  const body={action,...extra};
  if(account){body.username=account.username;body.account_token=account.account_token;}
  const response=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const type=(response.headers.get('content-type')||'').toLowerCase();
  const data=type.includes('application/json')?await response.json():{ok:false,error:'invalid-response'};
  if(!response.ok||data.ok===false)throw new Error(data.message||data.error||('Request failed ('+response.status+')'));
  return data;
}
function reportError(error){status(error?.message||String(error),true);}
function item(title,sub,actions=''){return '<article class="item"><b>'+safe(title)+'</b>'+(sub?'<br><small>'+safe(sub)+'</small>':'')+actions+'</article>';}
async function run(action,extra={},onSuccess){try{status('Saving…');const data=await call(action,extra);status('Saved.');if(onSuccess)await onSuccess(data);return data}catch(e){reportError(e);return null;}}
function isOwner(){return String(account?.username||'').toLowerCase()==='thedevilangel';}
async function loadAchievements(){
 const data=await call('achievement_list'),p=data.progress||{};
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
async function loadQuizzes(){
 const data=await call('quiz_pack_list');
 $('quiz-list').innerHTML=(data.packs||[]).map(p=>item(p.title,p.description+' · '+p.status+(p.mine?' · Your draft':''),p.mine&&['draft','rejected'].includes(p.status)?'<button data-quiz-submit="'+safe(p.id)+'">Submit for review</button>':'')).join('')||'<p class="muted">No quiz packs yet. Create an original draft above.</p>';
 $('quiz-list').querySelectorAll('[data-quiz-submit]').forEach(b=>b.addEventListener('click',()=>run('quiz_pack_submit',{id:b.dataset.quizSubmit},loadQuizzes)));
 if(isOwner())await loadAdminQuizQueue();
}
async function createQuiz(){
 let questions;try{questions=JSON.parse($('quiz-questions').value)}catch(_){throw new Error('Questions must be valid JSON.')}
 if(!Array.isArray(questions))throw new Error('Questions must be a JSON array.');
 const result=await call('quiz_pack_create',{title:$('quiz-title').value,description:$('quiz-description').value,questions});
 lastQuizDraftId=result.pack.id;status('Draft saved. Review it, then submit for approval.');await loadQuizzes();
}
async function loadAdminQuizQueue(){
 const host=$('admin-quizzes');if(!isOwner()||!host)return;
 const data=await call('quiz_pack_list');
 host.innerHTML='<h3>Staff quiz review queue</h3>'+((data.packs||[]).filter(x=>x.status==='pending').map(q=>item(q.title,q.description+' · by '+q.created_by,'<button data-quiz-approve="'+safe(q.id)+'">Approve</button><button data-quiz-reject="'+safe(q.id)+'">Reject</button>')).join('')||'<p class="muted">No pending quizzes.</p>');
 host.querySelectorAll('[data-quiz-approve],[data-quiz-reject]').forEach(b=>b.addEventListener('click',()=>run('quiz_pack_review',{id:b.dataset.quizApprove||b.dataset.quizReject,status:b.hasAttribute('data-quiz-approve')?'approved':'rejected'},loadQuizzes)));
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
async function loadWorkspaces(){
 const data=await call('workspace_list');
 $('workspace-list').innerHTML=(data.workspaces||[]).map(w=>item(w.name,((w.layout?.items||[]).length)+' saved surface(s) · updated '+new Date(w.updated_at).toLocaleString(),'<button data-workspace-open="'+safe(w.workspace_id)+'">Stage in Spaces</button><button data-workspace-delete="'+safe(w.workspace_id)+'">Delete</button>')).join('')||'<p class="muted">No saved workspaces yet.</p>';
 $('workspace-list').querySelectorAll('[data-workspace-open]').forEach(b=>b.addEventListener('click',()=>{const w=data.workspaces.find(x=>x.workspace_id===b.dataset.workspaceOpen);if(!w)return;try{localStorage.setItem('cosmicSpacesWorkspacePendingV1',JSON.stringify(w));status('Workspace staged. Open Cosmic Spaces to apply this saved layout.')}catch(_){status('Could not stage this workspace.',true)}}));
 $('workspace-list').querySelectorAll('[data-workspace-delete]').forEach(b=>b.addEventListener('click',()=>run('workspace_delete',{workspace_id:b.dataset.workspaceDelete},loadWorkspaces)));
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
      body:(node.querySelector('p')?.textContent||'').trim(),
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
 addNotice('Live Announcement',site?.announcement);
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
  output+=(accountData.notifications||[]).map(n=>item((n.read_at?'':'● ')+n.title,n.body+' · '+new Date(n.created_at).toLocaleString(),n.read_at?'':'<button data-notify-read="'+safe(n.id)+'">Mark read</button>')).join('')||'<p class="muted">No account notifications yet.</p>';
 }else{
  output+='<p class="muted">'+(account?'Account notifications could not be loaded.':'Sign in to Cosmic Account to see private account notifications.')+'</p>';
 }
 if(siteResult?.ok===false)output+='<p class="muted">Global notices could not be reached. They will retry on the next refresh.</p>';
 if(!Array.isArray(updatesResult))output+='<p class="muted">Update News could not be reached. It will retry on the next refresh.</p>';
 host.innerHTML=output;
 host.querySelectorAll('[data-notify-read]').forEach(button=>button.addEventListener('click',()=>run('notification_read',{id:button.dataset.notifyRead},loadNotifications)));
}
async function loadAdmin(){
 if(!isOwner()){$('dev-gate').textContent='Owner account required; administrative APIs enforce this server-side.';return;}
 $('dev-gate').textContent='Owner session detected. Server still checks each administrative request.';$('dev-tools').classList.remove('hide');
 const data=await call('feature_flags_get');
 $('feature-flags').innerHTML=(data.flags||[]).map(f=>'<label class="item"><input type="checkbox" data-flag="'+safe(f.key)+'" '+(f.enabled?'checked':'')+'>'+safe(f.key.replace(/_/g,' '))+'<br><small>'+safe(f.note||'Default enabled unless explicitly disabled')+'</small></label>').join('');
 $('feature-flags').querySelectorAll('[data-flag]').forEach(b=>b.addEventListener('change',()=>run('feature_flag_set',{key:b.dataset.flag,enabled:b.checked},loadAdmin)));
}
async function refreshAll(){
 account=readAccount();
 if($('back-games'))$('back-games').href=(location.hostname.endsWith('.github.io')?'/cosmic/':'/')+'pages/lessons/lessons.html';
 const params=new URLSearchParams(location.search),publicName=params.get('profile');
 if(publicName){$('main-content').classList.add('hide');await renderPublicProfile(publicName);return;}
 $('account-state').textContent=account?'Signed in as '+account.username+'. Cloud features use this account.':'No Cloud account found. Open Games and sign in from Cosmic Account before saving features.';
 if(!account){
  await loadNotifications();
  status('Sign in to use account-scoped Cloud features. Global notices and Update News remain available without signing in.',true);
  return;
 }
 status('Loading your Cloud data…');
 const results=await Promise.allSettled([loadAchievements(),loadQuizzes(),loadTickets(),loadYouTube(),loadSync(),loadWorkspaces(),loadNotifications(),loadAdmin()]);
 const failed=results.filter(x=>x.status==='rejected');
 if(failed.length)status(failed.length+' section(s) could not load. '+failed.map(x=>x.reason?.message||'Unknown error').join(' · '),true);else status('All available feature sections loaded.');
}
async function renderPublicProfile(username){
 const host=$('public-profile-view');host.classList.remove('hide');
 try{
  const data=await call('public_profile_get',{username});const p=data.profile||{};
  if(!p.enabled){host.innerHTML='<h2>Profile not public</h2><p class="muted">This user has not enabled public profile sharing.</p>';return;}
  host.innerHTML='<div class="public-avatar" style="background:'+safe(p.avatar_color||'#2dccff')+'">'+safe((p.display_name||p.username||'?').slice(0,1).toUpperCase())+'</div><h1>'+safe(p.display_name||p.username)+'</h1><p class="muted">@'+safe(p.username)+'</p><p>'+safe(p.bio||'')+'</p>'+((p.selected_badges||[]).map(b=>'<span class="pill">'+safe(b)+'</span>').join(' '))+'<h2>Favorites</h2>'+((p.favorites||[]).map(f=>item(f.item_name,f.kind)).join('')||'<p class="muted">No public favorites shared.</p>');
 }catch(e){host.innerHTML='<h2>Profile unavailable</h2><p class="muted">'+safe(e.message)+'</p>';}
}
function bind(id,fn){$(id)?.addEventListener('click',()=>Promise.resolve().then(fn).catch(reportError));}
bind('start-feature-tour',()=>{if(typeof window.CosmicStartFeatureCenterTour==='function')window.CosmicStartFeatureCenterTour();else window.dispatchEvent(new CustomEvent('cosmic-platform-tour-request',{detail:{stepTitle:'Feature 1 of 10 · Achievements & XP'}}));});
bind('refresh-all',refreshAll);bind('load-achievements',loadAchievements);bind('load-access',loadAccessibility);bind('save-access',saveAccessibility);bind('create-quiz',createQuiz);bind('submit-quiz',async()=>{if(!lastQuizDraftId)throw new Error('Create a draft first, then submit it for review.');await call('quiz_pack_submit',{id:lastQuizDraftId});status('Quiz submitted for staff approval.');await loadQuizzes();});bind('create-ticket',createTicket);bind('yt-save',saveYouTube);bind('yt-create-playlist',createPlaylist);bind('save-sync',saveSync);bind('save-workspace',saveWorkspace);bind('load-workspaces',loadWorkspaces);bind('save-public-profile',savePublicProfile);bind('load-notifications',loadNotifications);bind('clear-notifications',async()=>{await call('notifications_clear');status('Read notifications cleared.');await loadNotifications();});bind('create-custom-achievement',async()=>{const achievement={title:$('custom-achievement-title').value,description:$('custom-achievement-description').value,xp:Number($('custom-achievement-xp').value),trigger_type:$('custom-achievement-trigger').value,threshold:Number($('custom-achievement-threshold').value),secret:$('custom-achievement-secret').checked};await call('achievement_create',achievement);status('Custom achievement definition created.');await loadAchievements();});bind('load-diagnostics',async()=>{$('diagnostics').textContent=JSON.stringify(await call('admin_diagnostics'),null,2);});
window.addEventListener('storage',e=>{if(!e.key||e.key===ACCOUNT_KEY)refreshAll();});
if(!window.__COSMIC_FEATURE_NOTIFICATIONS_POLL__){
 window.__COSMIC_FEATURE_NOTIFICATIONS_POLL__=true;
 window.setInterval(()=>{loadNotifications().catch(()=>{});},30000);
}
document.addEventListener('DOMContentLoaded',refreshAll,{once:true});
})();