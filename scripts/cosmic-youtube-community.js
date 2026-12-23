(()=>{'use strict';
if(window.__COSMIC_YOUTUBE_COMMUNITY__)return;window.__COSMIC_YOUTUBE_COMMUNITY__=true;
const API=location.hostname.endsWith('.github.io')?'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features':'/api/cosmic-features';
const ACCOUNT_KEY='cosmicCloudAccountV1', $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const state={player:null,apiLoading:false,ready:false,current:null,proxyFallbackId:null,pendingResume:0,pendingVideoId:null,lastSaved:0,progressTimer:null,comments:[],commentBefore:0,commentsMore:false,loadingComments:false,apiTimer:null,bufferTimer:null,readyWatchTimer:null,usingStandardEmbed:false};
function auth(){try{const x=JSON.parse(localStorage.getItem(ACCOUNT_KEY)||'null');if(x?.username&&(x.account_token||x.accountToken))return {username:String(x.username),account_token:String(x.account_token||x.accountToken)}}catch(_){}return null}
async function call(action,extra={}){const a=auth();if(!a)throw Error('Sign in to a Cosmic account to use Cloud comments and resume.');const headers={'Content-Type':'application/json'};try{const devId=localStorage.getItem('cosmicDeviceIdV1');if(devId&&/^[a-f0-9]{32}$/i.test(devId))headers['X-Cosmic-Device']=devId;}catch(_){}const r=await fetch(API,{method:'POST',cache:'no-store',credentials:'include',headers,body:JSON.stringify({action,...extra,...a})});let d={};try{d=await r.json()}catch(_){}if(!r.ok||d.ok===false)throw Error(d.message||d.error||('Request failed ('+r.status+')'));return d}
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
 if(state.readyWatchTimer){clearTimeout(state.readyWatchTimer);state.readyWatchTimer=null;}
}
function showPlayerFailure(message){
 const player=$('youtubePlayer');
 if(player?.tagName==='IFRAME')player.classList.add('is-failed');
 let notice=$('youtubePlayerFailure');
 if(!notice){
  notice=document.createElement('div');
  notice.id='youtubePlayerFailure';notice.className='yt-player-failure';
  notice.setAttribute('role','status');
  $('playerWrap')?.append(notice);
 }
 notice.textContent=message;
 setFallbackNotice(message,'error');
}
const handoffRequests={Watch:0,Short:0};
function closeHandoff(kind,panel){
 handoffRequests[kind]++;
 if(panel){panel.hidden=true;panel.replaceChildren();}
}
function closePrxyFallback(){state.proxyFallbackId=null;closeHandoff('Watch',$('youtubePrxyFallback'));}
function closeShortPrxyFallback(){closeHandoff('Short',$('shortPrxyFallback'));}
async function showHandoff(kind,id,{manual=false,frame}={}){
 const shorts=kind==='Short';
 const panel=$(shorts?'shortPrxyFallback':'youtubePrxyFallback');
 const view=$(shorts?'shortsView':'watchView');
 if(!id||!panel||view.classList.contains('hidden')||(shorts&&!frame?.isConnected))return;
 if(!manual&&(shorts?!panel.hidden:state.proxyFallbackId===id))return;
 if(!shorts)state.proxyFallbackId=id;
 const request=++handoffRequests[kind];
 try{
  const {buildYouTubePrxyFallback}=await import('./cosmic-youtube-prxy-fallback.mjs?v=in-page-prxy-v2');
  if(request!==handoffRequests[kind]||view.classList.contains('hidden')||(shorts?!frame.isConnected:state.current?.id!==id))return;
  const route=buildYouTubePrxyFallback(id,location.href,{shorts});
  const card=document.createElement('section');card.className='yt-prxy-handoff';
  card.innerHTML='<strong>Continue in Cosmic Pr-xy</strong><p>Open Cosmic Pr-xy here, then copy and paste the selected link into its address bar.</p><label>Selected YouTube link<input class="inline-input" type="url" readonly></label><div class="yt-prxy-actions"><button class="text-button" type="button" data-copy>Copy link</button><button class="primary-button" type="button" data-open>Open Cosmic Pr-xy here</button><button class="text-button" type="button" data-close>Dismiss</button></div><p role="status"></p>';
  const input=card.querySelector('input'),open=card.querySelector('[data-open]'),status=card.querySelector('[role="status"]');
  input.value=route.videoUrl;
  open.onclick=()=>{
   if(new URL(route.launchUrl).origin!==location.origin){
    const hosted=new URL('/youtube/youtube.html',route.launchUrl);
    hosted.hash=(shorts?'short=':'v=')+route.videoUrl;
    location.assign(hosted.href);
    return;
   }
   const app=document.createElement('iframe');
   app.className='yt-prxy-frame';app.title='Cosmic Pr-xy';
   app.src=route.launchUrl;
   card.appendChild(app);
   open.disabled=true;
   status.textContent='Paste the selected link into Cosmic Pr-xy after it loads.';
  };
  card.querySelector('[data-copy]').onclick=async()=>{
   try{await navigator.clipboard.writeText(input.value);status.textContent='Link copied.';}
   catch(_){input.focus();input.select();status.textContent='Copy the selected link manually.';}
  };
  card.querySelector('[data-close]').onclick=()=>{
   if(shorts){closeShortPrxyFallback();frame.closest('.short-feed-item')?.querySelector('[data-short-proxy]')?.focus();}
   else{closePrxyFallback();$('watchProxyBtn')?.focus();}
  };
  panel.replaceChildren(card);panel.hidden=false;
  if(manual)open.focus();
 }catch(_){
  if(request!==handoffRequests[kind])return;
  const message='Could not prepare the Cosmic Pr-xy link. Try again.';
  if(shorts){closeShortPrxyFallback();$('shortMessage').textContent=message;}
  else{closePrxyFallback();setFallbackNotice(message,'error');}
 }
}
function openVideoThroughPrxy({manual=false,playbackError=false}={}){
 if($('watchView')?.classList.contains('hidden'))return;
 if(playbackError)showPlayerFailure('Direct YouTube playback failed. Use Proxy or try Alt Player.');
 return showHandoff('Watch',state.current?.id,{manual});
}
function switchStandardEmbed(videoId){
 const id=videoId||state.current?.id;
 if(!id)return;
 closePrxyFallback();
 clearPlayerTimers();
 const playerFrame=$('youtubePlayer');
 if(!playerFrame)return;
 playerFrame.classList.remove('is-failed');
 $('youtubePlayerFailure')?.remove();
 state.usingStandardEmbed=!state.usingStandardEmbed;
 state.ready=false;
 state.player=null;
 playerFrame.referrerPolicy='strict-origin-when-cross-origin';
 if(state.usingStandardEmbed){
  playerFrame.src=`https://www.youtube.com/embed/${encodeURIComponent(id)}?autoplay=1&playsinline=1&rel=0`;
  setFallbackNotice('Switched to standard YouTube embed (compatibility mode).','info');
 }else{
  playerFrame.src=`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=1&playsinline=1&enablejsapi=1&origin=${encodeURIComponent(location.origin)}`;
  setFallbackNotice('Switched back to privacy-enhanced YouTube player.','info');
 }
}
function openShortThroughPrxy(id,frame,{manual=false}={}){
 return showHandoff('Short',id,{frame,manual});
}
function handleYouTubePlayerError(code){
 const value=Number(code);
 if(value===100){
  showPlayerFailure('This video is private, removed, or unavailable on YouTube.');
 }else if(value===2){
  showPlayerFailure('YouTube rejected this video ID.');
 }else if([5,101,150,151,153].includes(value)){
  void openVideoThroughPrxy({playbackError:true});
 }else{
  showPlayerFailure('YouTube reported playback error '+value+'. Open the video on YouTube to continue.');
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
function attachShortPlayers(){
 if(!window.YT?.Player)return;
 document.querySelectorAll('#shortFeed iframe[data-short-video]').forEach(frame=>{
  if(frame.dataset.cosmicShortPlayer==='true')return;
  frame.dataset.cosmicShortPlayer='true';
  try{
   new YT.Player(frame,{events:{onError:event=>{
    const code=Number(event.data);
    if([5,101,150,151,153].includes(code)){
     void openShortThroughPrxy(frame.dataset.shortVideo,frame);
    }
   }}});
  }catch(error){
   frame.dataset.cosmicShortPlayer='false';
   console.warn('Cosmic YouTube could not attach playback diagnostics to a Short:',error);
  }
 });
}
function watchShorts(){
 if(window.YT?.Player)attachShortPlayers();
 else initPlayerApi();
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
 if(window.YT?.Player){if(state.current)buildPlayer();attachShortPlayers();return;}
 state.apiLoading=true;const prior=window.onYouTubeIframeAPIReady;
 window.onYouTubeIframeAPIReady=()=>{state.apiLoading=false;clearPlayerTimers();try{prior?.()}catch(_){}if(state.current)buildPlayer();attachShortPlayers();};
 const script=document.createElement('script');script.src='https://www.youtube.com/iframe_api';script.async=true;
 script.onerror=()=>{state.apiLoading=false;clearPlayerTimers();if(state.current)void openVideoThroughPrxy();else $('shortMessage').textContent='YouTube playback diagnostics could not load; use a Short’s Try proxy button if it does not play.';};
 state.apiTimer=setTimeout(()=>{if(state.apiLoading&&!window.YT?.Player){state.apiLoading=false;if(state.current)void openVideoThroughPrxy();else $('shortMessage').textContent='YouTube playback diagnostics timed out; use a Short’s Try proxy button if it does not play.';}},7000);
 document.head.appendChild(script);
}
function buildPlayer(){
 const playerFrame=$('youtubePlayer');
 if(state.player||!playerFrame||!window.YT?.Player)return;
 try{
  playerFrame.referrerPolicy='strict-origin-when-cross-origin';
  const targetVideoId=state.current?.id||'';
  state.readyWatchTimer=setTimeout(()=>{
   if(!state.ready&&state.current?.id===targetVideoId&&!state.proxyFallbackId){
    void openVideoThroughPrxy();
   }
  },7500);
  state.player=new YT.Player(playerFrame,{events:{
   onReady:()=>{state.ready=true;if(state.apiTimer){clearTimeout(state.apiTimer);state.apiTimer=null;}if(state.readyWatchTimer){clearTimeout(state.readyWatchTimer);state.readyWatchTimer=null;}if(state.pendingVideoId){const videoId=state.pendingVideoId;state.pendingVideoId=null;state.player.loadVideoById(videoId);}if(state.pendingResume>0){try{state.player.seekTo(state.pendingResume,true)}catch(_){}state.pendingResume=0;}if(state.progressTimer)clearInterval(state.progressTimer);state.progressTimer=setInterval(()=>saveProgress(false),60000);},
   onStateChange:e=>{
    if(state.readyWatchTimer){clearTimeout(state.readyWatchTimer);state.readyWatchTimer=null;}
    if(e.data===YT.PlayerState.PLAYING){if(state.bufferTimer){clearTimeout(state.bufferTimer);state.bufferTimer=null;}setFallbackNotice('','');}
    if(e.data===YT.PlayerState.BUFFERING){
     if(state.bufferTimer)clearTimeout(state.bufferTimer);
     const videoId=state.current?.id;
     state.bufferTimer=setTimeout(()=>{
      if(state.current?.id!==videoId)return;
      let stillBuffering=false;try{stillBuffering=state.player?.getPlayerState?.()===YT.PlayerState.BUFFERING}catch(_){}
      if(stillBuffering)setFallbackNotice('YouTube is still buffering. Try Proxy or Alt Player below if playback stalls.','error');
     },18000);
    }else if(state.bufferTimer){clearTimeout(state.bufferTimer);state.bufferTimer=null;}
    if(e.data===YT.PlayerState.PAUSED||e.data===YT.PlayerState.ENDED)saveProgress(true);
    if(e.data===YT.PlayerState.ENDED)renderContinueWatching();
   },
   onError:e=>{if(state.readyWatchTimer){clearTimeout(state.readyWatchTimer);state.readyWatchTimer=null;}handleYouTubePlayerError(e.data);}
  }});
 }catch(error){state.player=null;void openVideoThroughPrxy();}
}
async function watch(item){
 if(!item?.id)return;
 if(state.current?.id!==item.id){
  closePrxyFallback();
  clearPlayerTimers();
  state.proxyFallbackId=null;
  state.usingStandardEmbed=false;
  setFallbackNotice('','');
 }
 state.pendingResume=0;
 state.current=item;
 $('youtubePlayer')?.classList.remove('is-failed');
 $('youtubePlayerFailure')?.remove();
 renderComposer();loadComments(false);initPlayerApi();
 try{
  if(auth()){
   const d=await call('youtube_list',{kind:'history',limit:100}),row=(d.items||[]).find(x=>x.video_id===item.id);
   if(row&&!row.completed_at&&Number(row.playback_seconds)>10&&Number(row.duration_seconds)-Number(row.playback_seconds)>30){
    if(confirm('Continue this video from '+formatTime(row.playback_seconds)+'?'))state.pendingResume=Number(row.playback_seconds)||0;
   }
  }
 }catch(_){}
 if(state.player&&state.ready){const resumeTo=state.pendingResume;state.pendingResume=0;try{state.player.loadVideoById(item.id);if(resumeTo>0)state.player.seekTo(resumeTo,true)}catch(_){}}
 else if(state.player)state.pendingVideoId=item.id;
}
function seekTo(seconds){
 if(state.player&&state.ready&&typeof state.player.seekTo==='function'){
  try{state.player.seekTo(Number(seconds)||0,true);return true;}catch(_){}
 }
 return false;
}
function leave(){closePrxyFallback();closeShortPrxyFallback();clearPlayerTimers();}
window.CosmicYoutubeCommunity={watch,leave,loadComments,saveProgress,renderContinueWatching,openShortThroughPrxy,closeShortPrxyFallback,openVideoThroughPrxy,switchStandardEmbed,seekTo,watchShorts,hasPlayer:()=>Boolean(state.player&&state.ready)};
window.addEventListener('pagehide',()=>{if(state.progressTimer)clearInterval(state.progressTimer);saveProgress(true)});
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>{ensureCommentsPanel();renderContinueWatching()},{once:true});else{ensureCommentsPanel();renderContinueWatching();}
})();