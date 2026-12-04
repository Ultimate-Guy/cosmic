#!/usr/bin/env node
import assert from 'node:assert/strict';
import { acquireLiveSessionCookie, liveSessionCookieHeader } from './cosmic-live-session.mjs';
const API=(process.env.COSMIC_API_ORIGIN||'https://cosmicv2.v75ultimate.workers.dev').replace(/\/+$/,'');
// The deployment marker is raw (non-API) content, so it is Entry-session gated.
// Exchange the entry code for the signed cookie so the marker is readable.
let deploymentSessionCookie='';
try{ if(process.env.COSMIC_ENTRY_ACCESS_CODE) deploymentSessionCookie=liveSessionCookieHeader(await acquireLiveSessionCookie(API,process.env.COSMIC_ENTRY_ACCESS_CODE)); }catch(_){}
const EXPECTED=process.env.COSMIC_EXPECTED_COMMIT||'';
const nonce=crypto.randomUUID().replace(/-/g,'').slice(0,12);
const username=process.env.COSMIC_FEATURES_TEST_USERNAME||'cosmic_features_ci_unconfigured';
const report={kind:'cosmic-features-live-e2e',startedAt:new Date().toISOString(),checks:[],cleanup:null};
let token=process.env.COSMIC_FEATURES_TEST_TOKEN||'',created=false,deleted=false;
async function request(path,{method='GET',body,headers={}}={}){
 const r=await fetch(API+path,{method,cache:'no-store',signal:AbortSignal.timeout(12000),headers:{Origin:API,...(body?{'Content-Type':'application/json'}:{}),...headers},...(body?{body:JSON.stringify(body)}:{})});
 const type=(r.headers.get('content-type')||'').toLowerCase(),raw=await r.text();let data;
 try{data=JSON.parse(raw)}catch(_){data={raw:raw.slice(0,400)}}
 assert.ok(type.includes('application/json'),path+' must return JSON; status '+r.status+': '+JSON.stringify(data));
 assert.equal(r.headers.get('access-control-allow-origin'),API,path+' must return configured CORS');
 return {response:r,data};
}
async function feature(action,extra={}){
 const x=await request('/api/cosmic-features',{method:'POST',body:{action,username,account_token:token,...extra}});
 assert.ok(x.response.ok&&x.data.ok===true,action+' failed: '+x.response.status+' '+JSON.stringify(x.data));
 return x.data;
}
function check(ok,label){assert.ok(ok,label);report.checks.push(label);}
async function cleanup(){
 if(!created||!token||deleted)return;
 try{
  const x=await request('/api/accounts/delete',{method:'POST',body:{username,account_token:token,confirm_username:username,password}});
  deleted=x.response.ok&&x.data.ok===true&&x.data.deleted===true;
  report.cleanup={attempted:true,deleted};
 }catch(e){report.cleanup={attempted:true,deleted:false,error:String(e)};}
}
try{
 const invalidCoach=await request('/api/ai',{method:'POST',body:{mode:'game_coach',username:'__cosmic_validation__',account_token:'__invalid_validation_token__',game:'2048',question:'What is the goal of this game?'}});
 check(invalidCoach.response.status===401&&invalidCoach.data.error==='unauthorized','AI Game Coach rejects an invalid account token before calling the provider');
 if(EXPECTED){
  let marker=null;const deadline=Date.now()+30000;
  while(Date.now()<deadline){
   try{const r=await fetch(API+'/deployment.json?verify='+encodeURIComponent(EXPECTED)+'&t='+Date.now(),{cache:'no-store',headers:{'Cache-Control':'no-cache',...(deploymentSessionCookie?{'Cookie':deploymentSessionCookie}:{})},signal:AbortSignal.timeout(5000)});if(r.ok){marker=await r.json();if(marker.source_commit===EXPECTED)break;}}catch(_){}
   await new Promise(resolve=>setTimeout(resolve,500));
  }
  check(marker?.source_commit===EXPECTED,'live deployment marker matches '+EXPECTED);
 }
 if(!token){
  const unauth=await request('/api/cosmic-features',{method:'POST',body:{action:'achievement_list'}});
  check(unauth.response.status===401&&unauth.data.error==='unauthorized','account-scoped features reject anonymous visitors');
   report.publicProfileLiveCheck='skipped: no opted-in test profile exists without a dedicated pre-approved CI account';
  report.outcome='passed';
  report.accountScopedChecks='skipped: configure COSMIC_FEATURES_TEST_USERNAME and COSMIC_FEATURES_TEST_TOKEN with a dedicated pre-approved CI account to run the account-scoped feature tests';
  report.finishedAt=new Date().toISOString();
  console.log('COSMIC_FEATURES_LIVE_E2E='+JSON.stringify(report,null,2));
 } else {
 check(true,'dedicated pre-approved CI account credentials are configured');
 const coach=await request('/api/ai',{method:'POST',body:{mode:'game_coach',username,account_token:token,game:'2048',question:'What is the goal of 2048?'}});
 assert.ok(coach.response.ok,'AI Game Coach request failed: '+coach.response.status+' '+JSON.stringify(coach.data));
 const coachContent=coach.data?.choices?.[0]?.message?.content;
 const coachText=typeof coachContent==='string'?coachContent:Array.isArray(coachContent)?coachContent.map(part=>typeof part==='string'?part:(typeof part?.text==='string'?part.text:'')).filter(Boolean).join('\\n'):'';
 check(coachText.trim().length>0,'authenticated AI Game Coach returns a non-empty answer using the configured free-model route');
 const achievements=await feature('achievement_list');
 check(Array.isArray(achievements.achievements)&&achievements.progress&&Number.isFinite(achievements.progress.xp),'achievement and XP center returns server progress');
 await feature('accessibility_save',{game_id:'cosmic-ci-fixture',profile:{touch_scale:1.15,high_contrast:true,reduced_motion:true,remaps:{ArrowUp:'w'}}});
 const access=await feature('accessibility_get',{game_id:'cosmic-ci-fixture'});
 check(access.profile.high_contrast===true&&access.profile.reduced_motion===true&&access.profile.touch_scale===1.15,'accessibility profile persists per game');
 await feature('sync_preferences_save',{preferences:{games:true,settings:false,youtube:true,missions:false,other:true}});
 const sync=await feature('sync_preferences_get');
 check(sync.preferences.settings===false&&sync.preferences.games===true,'per-category sync choices round-trip');
 const workspace=await feature('workspace_save',{name:'CI workspace',layout:{items:[{id:'games',name:'Games',type:'page',url:'/pages/lessons/lessons.html'}],active:'games'}});
 const spaces=await feature('workspace_list');
 check(spaces.workspaces.some(w=>w.workspace_id===workspace.workspace_id),'named Spaces workspace saves and lists');
 await feature('workspace_delete',{workspace_id:workspace.workspace_id});
 const publicSaved=await feature('public_profile_save',{display_name:'CI Public',bio:'temporary profile',avatar_color:'#2dccff',enabled:true,show_favorites:false,selected_badges:[]});
 const publicRead=await feature('public_profile_get',{username});
 check(publicRead.profile.enabled&&publicRead.profile.display_name==='CI Public','public profile appears only after explicit sharing');
 const anon=await request('/api/cosmic-features',{method:'POST',body:{action:'public_profile_get',username}});
 check(anon.response.ok&&anon.data.ok===true&&anon.data.profile.enabled,'public profile can be read without account credentials when opted in');
 const quiz=await feature('quiz_pack_create',{title:'CI quiz '+nonce,description:'Temporary review workflow test',questions:[{prompt:'Which option is correct?',choices:['A','B'],answer_index:0}]});
 await feature('quiz_pack_submit',{id:quiz.pack.id});
 const quizList=await feature('quiz_pack_list');
 check(quizList.packs.some(p=>p.id===quiz.pack.id&&p.status==='pending'),'quiz draft submits into a pending approval queue');
 const ticket=await feature('support_ticket_create',{type:'bug',subject:'CI test '+nonce,body:'Temporary feature API live test.'});
 await feature('support_ticket_reply',{id:ticket.ticket.id,body:'Follow-up detail'});
 const tickets=await feature('support_ticket_list');
 check(tickets.tickets.some(t=>t.id===ticket.ticket.id&&t.messages.length===2),'support tickets support account-scoped reply threads');
 const playlist=await feature('youtube_playlist_create',{title:'CI playlist '+nonce});
 await feature('youtube_save',{video_id:'dQw4w9WgXcQ',title:'Test video',channel:'Test channel',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',kind:'watchlist'});
 const yt=await feature('youtube_list',{kind:'watchlist'});
 check(yt.items.some(v=>v.video_id==='dQw4w9WgXcQ'&&v.title==='Test video'),'YouTube watchlist stores account-owned videos');
 await feature('youtube_save',{video_id:'dQw4w9WgXcQ',title:'Test video',channel:'Test channel',url:'https://www.youtube.com/watch?v=dQw4w9WgXcQ',kind:'playlist_item',playlist_id:playlist.playlist.id});
 const list=await feature('youtube_list',{kind:'playlist_item',playlist_id:playlist.playlist.id});
 check(list.items.length===1,'YouTube playlist items belong to the account playlist');
 await feature('youtube_remove',{video_id:'dQw4w9WgXcQ',kind:'watchlist'});
 await feature('youtube_playlist_delete',{id:playlist.playlist.id});
 const notifs=await feature('notifications_list');
 check(Array.isArray(notifs.notifications)&&Number.isFinite(notifs.unread_count),'notifications center returns read/unread counts');
 const forbidden=await request('/api/cosmic-features',{method:'POST',body:{action:'feature_flags_get',username,account_token:token}});
 check(forbidden.response.status===403&&forbidden.data.error==='forbidden','regular account cannot access developer feature flags');
 const diagnostics=await request('/api/cosmic-features',{method:'POST',body:{action:'admin_diagnostics',username,account_token:token}});
 check(diagnostics.response.status===403&&diagnostics.data.error==='forbidden','regular account cannot read admin diagnostics');
 await feature('record_sync');await feature('record_report');await feature('notifications_clear');
 report.outcome='passed';report.finishedAt=new Date().toISOString();
 console.log('COSMIC_FEATURES_LIVE_E2E='+JSON.stringify(report,null,2));
  }
}catch(error){report.outcome='failed';report.failure=String(error?.stack||error);throw error;}
finally{await cleanup();}
