(()=>{'use strict';
if(window.__COSMIC_YOUTUBE_COMMUNITY__)return;window.__COSMIC_YOUTUBE_COMMUNITY__=true;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features':'/api/cosmic-features';
const ACCOUNT_KEY='cosmicCloudAccountV1', $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={player:null,apiLoading:false,ready:false,current:null,pendingResume:0,lastSaved:0,progressTimer:null,comments:[],commentBefore:0,commentsMore:false,loadingComments:false,apiTimer:null,bufferTimer:null,fallbackAttemptedFor:null,fallbackActive:false};
function auth(){try{const x=JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'null');if(x?.username&&(x.account_token||x.accountToken))return {username:String(x.username),account_token:String(x.account_token||x.accountToken)}}catch(_){}return null}
async function call(action,extra={}){const a=auth();if(!a)throw Error('Sign in to a Cosmic account to use Cloud comments and resume.');const r=await fetch(API,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...extra,...a})});let d={};try{d=await r.json()}catch(_){}if(!r.ok||d.ok===false)throw Error(d.message||d.error||('Request failed ('+r.status+')'));return d}
function toast(text){const node=$('toast');if(node&&window.toast){window.toast(text);return;}if(node){node.textContent=text;node.classList.add('show');}}
function setFallbackNotice(message,mode='info'){
 const node=$('youtubeFallbackStatus');if(!node)return;
 node.textContent=message||'';
 node.classList.toggle('hidden',!message);
 node.classList.remove('is-working','is-active','is-error');
 if(message&&mode)node.classList.add('is-'+mode);
}
function clearPlayerTimers(){
 if(state.apiTimer){clearTimeout(state.apiTimer);state.apiTimer=null;}
 if(state.bufferTimer){clearTimeout(state.bufferTimer);state.bufferTimer=null;}
}
function clearPrxyFallback(){
 if(!state.fallbackActive)return;
 const wrapper=$('playerWrap'),oldFrame=$('youtubePlayer');
 if(state.player){try{state.player.destroy()}catch(_){}}
 state.player=null;state.ready=false;state.apiLoading=false;state.fallbackActive=false;state.fallbackAttemptedFor=null;
 if(oldFrame)oldFrame.remove();
 if(wrapper){
  wrapper.classList.remove('prxy-shell-fallback');
  const frame=document.createElement('iframe');
  frame.id='youtubePlayer';frame.title='YouTube video player';
  frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
  frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';frame.src='about:blank';
  wrapper.appendChild(frame);
 }
 setFallbackNotice('','');
}
async function tryAutomaticPrxyFallback(reason){
 const item=state.current;
 if(!item?.id||state.fallbackAttemptedFor===item.id||state.fallbackActive)return;
 state.fallbackAttemptedFor=item.id;
 clearPlayerTimers();
 setFallbackNotice('YouTube could not play this video. Checking Cosmic Pr-xy…','working');
 try{
  const {buildYouTubePrxyFallback}=await import('./cosmic-youtube-prxy-fallback.mjs?v=youtube-prxy-fallback-v3');
  const route=await buildYouTubePrxyFallback(item.id,{storage:window.localStorage,fetchImpl:window.fetch.bind(window)});
  if(state.current?.id!==item.id)return;
  const wrapper=$('playerWrap');if(!wrapper)throw new Error('The video player area is unavailable.');
  if(state.progressTimer){clearInterval(state.progressTimer);state.progressTimer=null;}
  const oldPlayer=state.player;state.player=null;state.ready=false;state.apiLoading=false;
  if(oldPlayer){try{oldPlayer.destroy();}catch(_){}}
  const oldFrame=$('youtubePlayer');if(oldFrame)oldFrame.remove();
  const frame=document.createElement('iframe');
  frame.id='youtubePlayer';
  frame.title='YouTube video opened through Cosmic Pr-xy';
  frame.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen';
  frame.allowFullscreen=true;
  frame.referrerPolicy='strict-origin-when-cross-origin';
  frame.src=route.url;
  if(route.optionId==='desync'||route.optionId==='math'){
   frame.style.height='calc(100% + 88px)';
   frame.style.transform='translateY(-88px)';
  }
  wrapper.appendChild(frame);
  wrapper.classList.toggle('prxy-shell-fallback',route.optionId==='desync'||route.optionId==='math');
  state.fallbackActive=true;
  setFallbackNotice('Switched to Cosmic Pr-xy ('+route.optionLabel+'). The site may still restrict playback inside an embedded browser.','active');
 }catch(error){
  if(state.current?.id!==item.id)return;
  state.fallbackActive=false;
  const detail=error?.message||'The proxy check failed.';
  setFallbackNotice('Cosmic Pr-xy could not open this video: '+detail,'error');
  console.warn('Cosmic YouTube automatic Pr-xy fallback failed:',reason,error);
 }
}
async function handleYouTubePlayerError(code){
 const value=Number(code);
 const videoId=state.current?.id;
 try{
  const {shouldFallbackForYouTubeError}=await import('./cosmic-youtube-prxy-fallback.mjs?v=youtube-prxy-fallback-v3');
  if(state.current?.id!==videoId)return;
  if(shouldFallbackForYouTubeError(value)){
   void tryAutomaticPrxyFallback('YouTube player error '+value);
   return;
  }
 }catch(error){
  console.warn('Could not load Cosmic YouTube Pr-xy error handling:',error);
  setFallbackNotice('Cosmic Pr-xy could not load its playback error handler.','error');
  return;
 }
 if(value===100){
  setFallbackNotice('This video is private, removed, or unavailable on YouTube. Cosmic Pr-xy cannot make an unavailable video accessible.','error');
 }else if(value===2){
  setFallbackNotice('YouTube rejected this video ID, so Cosmic Pr-xy was not started.','error');
 }else{
  setFallbackNotice('YouTube reported playback error '+value+'.','error');
 }
}
function ensureCommentsPanel(){
 let host=$('cosmicYoutubeComments');if(host)return host;
 const old=document.querySelector('.comment-placeholder');if(!old)return null;
 host=document.createElement('section');host.id='cosmicYoutubeComments';host.className='cosmic-youtube-comments';
 host.innerHTML='<div class="section-heading"><div><span class="section-kicker">COSMIC COMMUNITY</span><h2>Cosmic comments</h2></div><div><label for="cosmic-comment-sort" class="muted">Sort </label><select id="cosmic-comment-sort"><option value="newest">Newest</option><option value="popular">Popular</option></select><span id="cosmic-comment-count" class="muted"></span></div></div><p class="muted">These discussions belong to Cosmic and are separate from comments on YouTube.</p><div id="cosmic-comment-composer"></div><div id="cosmic-comment-list" aria-live="polite"></div><button id="cosmic-comment-more" type="button" hidden>Load older comments</button><div id="cosmic-comment-status" class="muted" role="status"></div>';
 old.replaceWith(host);
 const style=document.createElement('style');style.textContent='.cosmic-youtube-comments{margin:20px 0;padding:18px;border:1px solid var(--border,rgba(127,170,195,.25));border-radius:16px;background:var(--surface,rgba(15,25,36,.7))}.cosmic-comment{padding:14px 0;border-bottom:1px solid var(--border,rgba(127,170,195,.2));overflow-wrap:anywhere}.cosmic-comment-meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.cosmic-comment-body{white-space:pre-wrap;margin:8px 0}.cosmic-comment-reply{margin:10px 0 0 18px;padding-left:12px;border-left:2px solid var(--border,rgba(127,170,195,.25))}.cosmic-comment-actions{display:flex;gap:6px;flex-wrap:wrap}.cosmic-youtube-comments textarea{width:100%;min-height:74px;box-sizing:border-box}.cosmic-youtube-comments button{margin:4px 4px 4px 0}';
 document.head.appendChild(style);
 $('cosmic-comment-more').addEventListener('click',()=>loadComments(true));
 $('cosmic-comment-sort').addEventListener('change',()=>{state.commentBefore=0;loadComments(false)});
 renderComposer();return host;
}
function renderComposer(){
 const host=$('cosmic-comment-composer');if(!host)return;host.replaceChildren();
 const a=auth();if(!a){const p=document.createElement('p');p.className='muted';p.textContent='Sign in to your Cosmic account to join this video discussion.';host.appendChild(p);return;}
 const form=document.createElement('form');const ta=document.createElement('textarea');ta.maxLength=2000;ta.placeholder='Add a comment to the Cosmic discussion…';ta.required=true;
 const submit=document.createElement('button');submit.type='submit';submit.className='primary-button';submit.textContent='Comment';
 form.append(ta,submit);form.addEventListener('submit',async e=>{e.preventDefault();const content=ta.value.trim();if(!content||!state.current?.id)return;submit.disabled=true;try{await call('youtube_comment_create',{video_id:state.current.id,content});ta.value='';state.commentBefore=0;await loadComments(false);statusComments('Comment posted.');}catch(error){statusComments(error.message)}finally{submit.disabled=false;}});
 host.appendChild(form);
}
function statusComments(message){const n=$('cosmic-comment-status');if(n)n.textContent=String(message||'')}
function renderComment(row,reply=false){
 const wrap=document.createElement('article');wrap.className=reply?'cosmic-comment-reply':'cosmic-comment';
 const meta=document.createElement('div');meta.className='cosmic-comment-meta';
 const who=document.createElement('strong');who.textContent='@'+row.username;
 const when=document.createElement('small');when.textContent=new Date(Number(row.created_at)||Date.now()).toLocaleString()+(row.edited_at?' · edited':'');
 meta.append(who,when);wrap.appendChild(meta);
 const body=document.createElement('p');body.className='cosmic-comment-body';body.textContent=row.content||'[comment removed]';wrap.appendChild(body);
 if(row.deleted_at)return wrap;
 const actions=document.createElement('div');actions.className='cosmic-comment-actions';
 (row.reactions||[]).forEach(reaction=>{const b=document.createElement('button');b.type='button';b.textContent=reaction.emoji+' '+reaction.count;b.addEventListener('click',()=>call('youtube_comment_react',{comment_id:row.id,emoji:reaction.emoji}).then(()=>loadComments(false)).catch(e=>statusComments(e.message)));actions.appendChild(b);});
 const like=document.createElement('button');like.type='button';like.textContent='👍 React';like.addEventListener('click',()=>call('youtube_comment_react',{comment_id:row.id,emoji:'👍'}).then(()=>loadComments(false)).catch(e=>statusComments(e.message)));actions.appendChild(like);
 if(row.username===auth()?.username){
  const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.addEventListener('click',async()=>{const text=prompt('Edit your Cosmic comment',row.content);if(text===null)return;try{await call('youtube_comment_edit',{comment_id:row.id,content:text});await loadComments(false);}catch(e){statusComments(e.message)}});actions.appendChild(edit);
  const remove=document.createElement('button');remove.type='button';remove.textContent='Delete';remove.addEventListener('click',async()=>{if(!confirm('Delete this Cosmic comment?'))return;try{await call('youtube_comment_delete',{comment_id:row.id});await loadComments(false)}catch(e){statusComments(e.message)}});actions.appendChild(remove);
 }else{
  const report=document.createElement('button');report.type='button';report.textContent='Report';report.addEventListener('click',async()=>{const reason=prompt('Why should a moderator review this comment?');if(!reason)return;try{await call('youtube_comment_report',{comment_id:row.id,reason});statusComments('Report sent to Cosmic moderators.')}catch(e){statusComments(e.message)}});actions.appendChild(report);
 }
 if(!reply){const answer=document.createElement('button');answer.type='button';answer.textContent='Reply';answer.addEventListener('click',()=>renderReplyComposer(wrap,row.id));actions.appendChild(answer);}
 wrap.appendChild(actions);
 (row.replies||[]).forEach(item=>wrap.appendChild(renderComment(item,true)));
 return wrap;
}
function renderReplyComposer(parent,parentId){
 if(parent.querySelector('.cosmic-reply-form'))return;
 const form=document.createElement('form');form.className='cosmic-reply-form';const ta=document.createElement('textarea');ta.maxLength=2000;ta.required=true;ta.placeholder='Write a reply…';const b=document.createElement('button');b.type='submit';b.textContent='Reply';form.append(ta,b);
 form.addEventListener('submit',async e=>{e.preventDefault();b.disabled=true;try{await call('youtube_comment_create',{video_id:state.current.id,parent_id:parentId,content:ta.value.trim()});await loadComments(false)}catch(error){statusComments(error.message)}finally{b.disabled=false}});
 parent.appendChild(form);ta.focus();
}
async function loadComments(append=false){
 if(!state.current?.id||state.loadingComments)return;const host=ensureCommentsPanel();if(!host)return;
 if(!auth()){renderComposer();$('cosmic-comment-list').textContent='Sign in to see and join Cosmic comments.';return;}
 state.loadingComments=true;statusComments('Loading Cosmic discussion…');
 try{
  const data=await call('youtube_comments_list',{video_id:state.current.id,before:append?state.commentBefore:0,limit:25,sort:$('cosmic-comment-sort')?.value||'newest'});
  if(!append){state.comments=[];state.commentBefore=0;}
  state.comments.push(...(data.comments||[]));state.commentsMore=!!data.has_more;state.commentBefore=Number(data.next_before)||state.commentBefore;
  const list=$('cosmic-comment-list');if(!append)list.replaceChildren();
  (data.comments||[]).forEach(item=>list.appendChild(renderComment(item)));
  $('cosmic-comment-more').hidden=!state.commentsMore;$('cosmic-comment-count').textContent=state.comments.length+' loaded';
  statusComments(state.comments.length?'':'Be the first to comment on this video in Cosmic.');
 }catch(error){statusComments(error.message)}finally{state.loadingComments=false;}
}
function continueHost(){
 let host=$('cosmicContinueWatching');if(host)return host;
 const home=$('homeContent');if(!home)return null;
 host=document.createElement('section');host.id='cosmicContinueWatching';host.className='cosmic-continue-watching';
 const heading=document.createElement('div');heading.className='section-heading';heading.innerHTML='<div><span class="section-kicker">YOUR CLOUD LIBRARY</span><h2>Continue Watching</h2></div><button type="button" id="cosmic-continue-refresh" class="text-button">Refresh</button>';
 const grid=document.createElement('div');grid.className='video-grid';grid.id='cosmic-continue-grid';host.append(heading,grid);home.parentNode.insertBefore(host,home);
 $('cosmic-continue-refresh').addEventListener('click',renderContinueWatching);return host;
}
async function renderContinueWatching(){
 const host=continueHost();if(!host)return;const grid=$('cosmic-continue-grid');
 if(!auth()){host.hidden=true;return;}host.hidden=false;grid.textContent='Loading…';
 try{
  const data=await call('youtube_list',{kind:'history',limit:100});
  const items=(data.items||[]).filter(x=>Number(x.playback_seconds)>0&&!x.completed_at&&Number(x.duration_seconds)>0).slice(0,12);
  grid.replaceChildren();if(!items.length){host.hidden=true;return;}
  items.forEach(row=>{
   const card=document.createElement('article');card.className='video-card compact';
   const title=document.createElement('strong');title.textContent=row.title;
   const channel=document.createElement('small');channel.textContent=row.channel||'YouTube';
   const progress=document.createElement('div');progress.style.cssText='height:5px;background:rgba(127,170,195,.25);border-radius:8px;overflow:hidden;margin:9px 0';
   const bar=document.createElement('span');bar.style.cssText='display:block;height:100%;background:var(--accent,#2dccff);width:'+Math.min(100,100*Number(row.playback_seconds)/Number(row.duration_seconds))+'%';progress.appendChild(bar);
   const resume=document.createElement('small');resume.textContent='Resume at '+formatTime(row.playback_seconds)+' · '+Math.round(100*Number(row.playback_seconds)/Number(row.duration_seconds))+'%';
   const b=document.createElement('button');b.type='button';b.textContent='Continue';b.addEventListener('click',()=>window.watchItem?.({id:row.video_id,title:row.title,channel:row.channel,thumb:'https://i.ytimg.com/vi/'+row.video_id+'/hqdefault.jpg'}));
   card.append(title,channel,progress,resume,b);grid.appendChild(card);
  });
 }catch(error){grid.textContent=error.message;}
}
function formatTime(value){const n=Math.max(0,Math.floor(Number(value)||0)),m=Math.floor(n/60),s=n%60;return m+':'+String(s).padStart(2,'0')}
async function saveProgress(force=false){
 if(!auth()||!state.current?.id||!state.player?.getCurrentTime)return;
 let playback=0,duration=0;try{playback=Number(state.player.getCurrentTime())||0;duration=Number(state.player.getDuration())||0}catch(_){}
 if(duration<=0)return;const now=Date.now();if(!force&&now-state.lastSaved<55000)return;state.lastSaved=now;
 try{await call('youtube_progress',{video_id:state.current.id,title:state.current.title,channel:state.current.channel,playback_seconds:playback,duration_seconds:duration});renderContinueWatching();}catch(_){}
}
function initPlayerApi(){
 if(state.player||state.apiLoading)return;
 if(window.YT?.Player){buildPlayer();return;}
 state.apiLoading=true;const prior=window.onYouTubeIframeAPIReady;
 window.onYouTubeIframeAPIReady=()=>{state.apiLoading=false;clearPlayerTimers();try{prior?.()}catch(_){}buildPlayer();};
 const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;
 script.onerror=()=>{state.apiLoading=false;clearPlayerTimers();void tryAutomaticPrxyFallback('YouTube player API failed to load');};
 state.apiTimer=setTimeout(()=>{if(state.apiLoading&&!window.YT?.Player){state.apiLoading=false;void tryAutomaticPrxyFallback('YouTube player API timed out');}},12000);
 document.head.appendChild(script);
}
function buildPlayer(){
 if(state.player||!$('youtubePlayer')||!window.YT?.Player)return;
 try{
  state.player=new YT.Player('youtubePlayer',{events:{
   onReady:()=>{state.ready=true;if(state.apiTimer){clearTimeout(state.apiTimer);state.apiTimer=null;}if(state.pendingResume>0){try{state.player.seekTo(state.pendingResume,true)}catch(_){}state.pendingResume=0;}if(state.progressTimer)clearInterval(state.progressTimer);state.progressTimer=setInterval(()=>saveProgress(false),60000);},
   onStateChange:e=>{
    if(e.data===YT.PlayerState.PLAYING){if(state.bufferTimer){clearTimeout(state.bufferTimer);state.bufferTimer=null;}if(!state.fallbackActive)setFallbackNotice('','');}
    if(e.data===YT.PlayerState.BUFFERING){
     if(state.bufferTimer)clearTimeout(state.bufferTimer);
     const videoId=state.current?.id;
     state.bufferTimer=setTimeout(()=>{
      if(state.current?.id!==videoId||state.fallbackActive)return;
      let stillBuffering=false;try{stillBuffering=state.player?.getPlayerState?.()===YT.PlayerState.BUFFERING}catch(_){}
      if(stillBuffering)void tryAutomaticPrxyFallback('YouTube remained in buffering for 18 seconds');
     },18000);
    }else if(state.bufferTimer){clearTimeout(state.bufferTimer);state.bufferTimer=null;}
    if(e.data===YT.PlayerState.PAUSED||e.data===YT.PlayerState.ENDED)saveProgress(true);
    if(e.data===YT.PlayerState.ENDED)renderContinueWatching();
   },
   onError:e=>handleYouTubePlayerError(e.data)
  }});
 }catch(error){state.player=null;void tryAutomaticPrxyFallback('YouTube player could not initialize');}
}
async function watch(item){
 if(!item?.id)return;
 if(state.current?.id!==item.id||state.fallbackActive){
  clearPlayerTimers();
  state.fallbackAttemptedFor=null;
  clearPrxyFallback();
 }
 state.pendingResume=0;
 state.current=item;renderComposer();loadComments(false);initPlayerApi();
 try{
  if(auth()){
   const d=await call('youtube_list',{kind:'history',limit:100}),row=(d.items||[]).find(x=>x.video_id===item.id);
   if(row&&!row.completed_at&&Number(row.playback_seconds)>10&&Number(row.duration_seconds)-Number(row.playback_seconds)>30){
    if(confirm('Continue this video from '+formatTime(row.playback_seconds)+'?'))state.pendingResume=Number(row.playback_seconds)||0;
   }
  }
 }catch(_){}
 if(state.player&&state.ready){const resumeTo=state.pendingResume;state.pendingResume=0;try{state.player.loadVideoById(item.id);if(resumeTo>0)state.player.seekTo(resumeTo,true)}catch(_){}} 
}
function leave(){clearPlayerTimers();clearPrxyFallback();}
window.CosmicYoutubeCommunity={watch,leave,loadComments,saveProgress,renderContinueWatching};
window.addEventListener('pagehide',()=>{if(state.progressTimer)clearInterval(state.progressTimer);saveProgress(true)});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{ensureCommentsPanel();renderContinueWatching()},{once:true});else{ensureCommentsPanel();renderContinueWatching();}
})();