#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const [client,featureClient]=await Promise.all([readFile(new URL('./cosmic-chat.js',import.meta.url),'utf8'),readFile(new URL('./cosmic-features.js',import.meta.url),'utf8')]);
const page=await readFile(new URL('../chat.html',import.meta.url),'utf8');

const attachmentCheck=worker.slice(worker.indexOf('function cosmicChatAttachmentError('),worker.indexOf('function cosmicChatRoleBadge('));
const attachmentError=vm.runInNewContext(attachmentCheck+';cosmicChatAttachmentError',{atob});
function testGif(bytes){
  const image=Buffer.alloc(bytes);
  image.write('GIF89a');
  return 'data:image/gif;base64,'+image.toString('base64');
}
assert.equal(attachmentError(testGif(600*1024)),null,'larger files than the old binary cap are supported');
assert.equal(attachmentError(testGif(1024*1024)),null,'exactly 1 MiB is accepted');
assert.equal(attachmentError(testGif(1024*1024+1)),'image-too-large','above 1 MiB is rejected');
assert.equal(attachmentError(testGif(32).replace('image/gif','image/png')),'invalid-image','attachment MIME must match the file header');
const css=await readFile(new URL('../css/cosmic-chat.css',import.meta.url),'utf8');
const lessons=await readFile(new URL('../pages/lessons/lessons.html',import.meta.url),'utf8');
const account=await readFile(new URL('./cosmic-required-account.js',import.meta.url),'utf8');

const helperStart=worker.indexOf('function cosmicChatMessageReward(');
const helperEnd=worker.indexOf('\nclass UsernameRegistry {',helperStart);
assert.ok(helperStart>=0&&helperEnd>helperStart,'chat helper functions must be present before the Durable Object class');
const expose = [
  'globalThis.__chat = {',
  '  filter: cosmicChatFilter,',
  '  roleBadge: cosmicChatRoleBadge,',
  '  staff: cosmicChatStaff,',
  '  admin: cosmicChatAdmin,',
  '  level: cosmicChatLevel,',
  '  sharedLevel: cosmicLevelForXp,',
  '  effectiveXp: cosmicChatEffectiveXp,',
  '  messageRewards: cosmicChatMessageReward,',
  '  achievementXpAward: cosmicAchievementXpAward,',
  '  duration: cosmicChatDuration,',
  '  channels: COSMIC_CHAT_CHANNELS,',
  '  badges: COSMIC_CHAT_BADGES',
  '};'
].join('\n');
const context={};
vm.runInNewContext(worker.slice(helperStart,helperEnd)+'\n'+expose,context,{filename:'cosmic-chat-helpers.js'});
const chat=context.__chat;

assert.ok(worker.includes('async chatProfileView('),'profiles expose a persisted server-backed profile view');
assert.equal(chat.effectiveXp(100,50,-25),125,'owner adjustments apply to chat and achievement XP totals');
assert.equal(chat.effectiveXp(20,10,-100),0,'the XP total never falls below zero');
assert.equal(chat.effectiveXp(-10,5,0),0,'negative source values cannot create negative XP');
assert.ok(worker.includes('CREATE TABLE IF NOT EXISTS cosmic_chat_xp_adjustments'),'owner XP removals persist as durable adjustment records');
assert.ok(worker.includes('function cosmicChatEffectiveXp('),'all XP displays share one total-XP calculator');
assert.ok(worker.includes('cosmicChatEffectiveXp(p?.xp,achievementXp.get(username),xpAdjustments.get(username))'),'member list totals include owner XP adjustments');
assert.ok(worker.includes('cosmicChatEffectiveXp(profileMap.get(name)?.xp,achievementXpMap.get(name),xpAdjustmentMap.get(name))'),'message-level XP includes owner adjustments');
assert.ok(worker.includes('cosmicChatEffectiveXp(row.xp,row.achievement_xp,row.xp_adjustment)'),'leaderboard XP includes owner adjustments');
assert.ok(worker.includes('cosmicChatEffectiveXp(messageXp,achievementXp,ownerAdjustments)')&&worker.includes('owner_adjustments:ownerAdjustments'),'profile progress includes owner adjustments');
assert.ok(worker.includes('ORDER BY MAX(0,p.xp+COALESCE(a.achievement_xp,0)+COALESCE(x.xp_adjustment,0)) DESC'),'the leaderboard sorts by adjusted total XP');
const xpCommandStart=worker.indexOf("if(command==='removexp'){");
const xpCommandEnd=worker.indexOf("if(command==='dm')",xpCommandStart);
assert.ok(xpCommandStart>=0&&xpCommandEnd>xpCommandStart,'/removexp exists in the server command handler');
const xpCommand=worker.slice(xpCommandStart,xpCommandEnd);
assert.ok(xpCommand.includes("if(!isOwner)return reply('Only the Cosmic owner can remove XP.')"),'the Worker restricts XP removal to the owner');
assert.ok(xpCommand.includes('transactionSync')&&xpCommand.includes('Math.min(Number(rawAmount),before)'),'XP deductions are atomic and clamped to the current total');
const xpInsertAt=xpCommand.indexOf("'INSERT INTO cosmic_chat_xp_adjustments");
const xpVerifyAt=xpCommand.indexOf("'SELECT id FROM cosmic_chat_xp_adjustments WHERE id=? AND username=? AND delta=?'");
assert.ok(xpInsertAt>=0&&xpVerifyAt>xpInsertAt&&xpCommand.includes('if(!saved)throw new Error(\'xp-adjustment-verification-failed\')')&&!xpCommand.includes('saved?.rowsWritten'),
  'XP removal verifies the persisted adjustment row instead of relying on SQLite index-inclusive rowsWritten counts');
assert.ok(xpCommand.includes("'xp-remove'")&&xpCommand.includes('cosmic_chat_xp_adjustments'),'XP removal is recorded and audited');
assert.ok(client.includes('/removexp @username amount [reason]')&&client.includes('Owner only — roles, badges, titles, XP'),'the command guide documents owner-only XP removal');
assert.ok(client.includes('p.level_required')&&client.includes('progress*100'),'chat profile progress uses the same dynamic level threshold as Achievements');
assert.ok(client.includes("dateStyle:'medium',timeStyle:'short'"),'message timestamps show the sent date and local time');
assert.ok(worker.includes('created_at:now,filtered:'),'the server returns the authoritative send timestamp for posted messages');
const generalReward=chat.messageRewards('general','');
assert.equal(generalReward.levelXp,1,'only main #general messages grant direct level XP');
assert.equal(generalReward.chatMessageAchievement,1,'only #general messages progress chat-message XP achievements');
for(const channel of ['gaming','help','memes','announcements','art','mod-chat']){
 const reward=chat.messageRewards(channel,'');
 assert.equal(reward.levelXp,0,channel+' messages grant no level XP');
 assert.equal(reward.chatMessageAchievement,0,channel+' messages do not progress chat-message XP achievements');
}
const dmReward=chat.messageRewards('dm:alice:bob','bob');
assert.equal(dmReward.levelXp,0,'one-to-one DMs grant no level XP');
assert.equal(dmReward.dmMessageAchievement,1,'DM achievement progress remains available');
const groupReward=chat.messageRewards('group:group-fixture','');
assert.equal(groupReward.levelXp,0,'group DMs grant no level XP');
assert.equal(groupReward.dmMessageAchievement,1,'group DM activity cannot be converted into chat-message XP');
assert.equal(chat.achievementXpAward('dm_message',50),0,'DM achievements award zero total level XP');
assert.equal(chat.achievementXpAward('chat_message',25),25,'general-chat achievements continue awarding XP');
assert.ok(worker.includes("const unlocked=body.record_visit===false?[]:await this.featureCounter(user,'visit',1,false)")&&featureClient.includes("achievementPageVisitRecorded=false")&&featureClient.includes("record_visit:!achievementPageVisitRecorded"),'opening the Feature Center advances visits once per page load while manual refreshes do not progress it');
assert.ok(worker.includes('xp_breakdown:{')&&worker.includes('chat_messages:messageXp')&&worker.includes('achievements:achievementXp')&&worker.includes('owner_adjustments:ownerAdjustments'),'chat level totals retain their three traceable XP sources');
assert.ok(client.includes('profile-xp-breakdown')&&client.includes('XP sources · Chat:'),'chat profile UI shows where XP came from');
assert.ok(worker.includes("if(selected.channel==='general')await this.featureCounter(user,'search',1,false)"),'searching private channels does not progress XP achievements');
assert.ok(worker.includes("if(row.channel==='general')unlocked=await this.featureCounter(user,'bookmark',count,true)"),'bookmarking private messages does not progress XP achievements');
assert.ok(worker.includes("if(!['direct_message','group_dm_message'].includes(String(row.type||'')))await this.featureCounter(user,'notification_read',1,false)"),'reading a private-message notification does not indirectly generate XP');
assert.ok(worker.includes("id,type FROM cosmic_notifications WHERE id=? AND username=?"),'notification types are checked before notification-read achievements');
assert.ok(worker.includes("if(action==='profile-save')"),'profile settings are persisted through the authenticated chat API');
assert.ok(worker.includes("if(action==='backup-codes-generate')"),'backup codes are generated by the authenticated chat API');
assert.ok(worker.includes('async accountPasswordRecovery(request)'), 'password recovery is server-side and privileged');
assert.ok(worker.includes("url.pathname === '/api/site-ban-check'"),'site access checks are exposed through the Worker');
assert.ok(worker.includes('async cosmicSiteBanForUsername(username,request=null)'), 'legacy chat bans are upgraded through one shared site-ban resolver');
const legacyBanStart=worker.indexOf('async cosmicSiteBanForUsername(username,request=null)');
const legacyBanEnd=worker.indexOf('async accountForToken(username, token, request=null)',legacyBanStart);
const legacyBanResolver=worker.slice(legacyBanStart,legacyBanEnd);
for(const marker of ["FROM cosmic_chat_bans WHERE username=?","INSERT OR IGNORE INTO cosmic_chat_site_bans","UPDATE account_sessions SET revoked_at=?","FROM cosmic_chat_device_sessions WHERE username=?","FROM cosmic_chat_visitor_sessions WHERE username=?","cosmic_chat_device_bans","cosmic_chat_ip_bans"]){
  assert.ok(legacyBanResolver.includes(marker),'legacy ban migration must '+marker);
}
assert.ok(legacyBanResolver.includes("device_key=? AND username<>?")&&legacyBanResolver.includes("visitor_key=? AND username<>?"),'legacy migration must preserve devices and networks shared by other accounts');
assert.ok(legacyBanResolver.includes("// Also record the browser/network that is making this very check.")&&legacyBanResolver.includes("INSERT OR IGNORE INTO cosmic_chat_device_bans")&&legacyBanResolver.includes("INSERT OR IGNORE INTO cosmic_chat_ip_bans"),'current profiles and networks are blocked for existing as well as migrated bans');
const accountLoginStart=worker.indexOf('async accountLogin(request)');
const accountLoginEnd=worker.indexOf('async accountPassword(',accountLoginStart);
assert.ok(accountLoginStart>=0&&accountLoginEnd>accountLoginStart&&worker.slice(accountLoginStart,accountLoginEnd).includes('cosmicSiteBanForUsername(key,request)'),'password login rejects both current and legacy permanent bans');
const siteBanCheckStart=worker.indexOf("if (url.pathname === '/site-ban-check' && request.method === 'GET')");
const siteBanCheckEnd=worker.indexOf("if (url.pathname === '/login' && request.method === 'POST')",siteBanCheckStart);
assert.ok(siteBanCheckStart>=0&&siteBanCheckEnd>siteBanCheckStart&&worker.slice(siteBanCheckStart,siteBanCheckEnd).includes('cosmicSiteBanForUsername(username,request)'),'the site-wide ban-status endpoint promotes and reports legacy bans');
assert.ok(worker.slice(siteBanCheckStart,siteBanCheckEnd).includes('LEFT JOIN cosmic_chat_site_bans')&&worker.slice(siteBanCheckStart,siteBanCheckEnd).includes('for(const legacy of legacyBans)await this.cosmicSiteBanForUsername(legacy.username,null)'),'the first site check proactively activates every historical ban without waiting for the banned member to return');
assert.ok(account.includes("warning.setAttribute('aria-label','Warning')")&&account.includes("card.append(warning,eyebrow,title,reason,explanation)"),'the full-screen account block displays an accessible warning symbol');
assert.ok(worker.includes('aria-label="Warning">⚠️</div>'),'the server-rendered site-block page displays a warning symbol');
assert.ok(worker.includes("if(command==='suspendmod')"),'staff roles can be temporarily suspended');
assert.ok(worker.includes("if(command==='unsuspendmod')"),'temporary staff suspensions can be lifted');
assert.ok(worker.includes("exclusive_network_keys_blocked"),'site bans record and report exclusive known-network blocks');
assert.ok(worker.includes('lookupUnavailable:true')&&worker.includes("error:'moderation-check-unavailable'"),
  'site-wide ban enforcement fails closed when the moderation database cannot be checked');
assert.ok(worker.includes("const body=await request.clone().json();")&&worker.includes("target.searchParams.set('username',username)"),
  'site-ban checks resolve the submitted account username on signup and account API requests');
assert.ok(worker.includes("cosmicDeviceIdFromRequest(request)"),'moderation uses a random first-party device identifier rather than browser hardware fingerprinting');
assert.ok(worker.includes("INSERT INTO cosmic_chat_device_sessions(username,device_key,last_seen_at)"),'verified requests register each known browser profile for an account');
assert.ok(worker.includes("SELECT device_key FROM cosmic_chat_device_sessions WHERE username=?"),'/ban finds the target’s known browser profiles');
assert.ok(worker.includes("INSERT OR REPLACE INTO cosmic_chat_device_bans(device_key,username,banned_by,reason,created_at)"),'/ban permanently blocks exclusive browser profiles');
assert.ok(worker.includes("DELETE FROM cosmic_chat_device_bans WHERE username = ?"),'/unban removes the target’s browser-profile bans');
assert.ok(worker.includes("if(shouldCheckGlobalSiteBan(request,url))"),'global site-ban lookup runs only for HTML navigations');
assert.ok(worker.includes("if(path.startsWith('/api/'))return false;"),'API requests do not trigger a second global moderation lookup');
assert.ok(worker.includes("if(await this.cosmicSiteBanForUsername(key,request))return null;"),'authenticated API handlers still enforce account bans');
assert.ok(worker.includes("const usernameBan=await this.cosmicSiteBanForUsername(username,request);"),'signup checks permanent bans within the existing account request');
assert.ok(worker.includes("continuing with public content."),'public pages still render during a moderation-service outage');
assert.ok(account.includes("siteBanPromise=workerCheckedNavigation?Promise.resolve(false):enforcePermanentSiteBan()"),'Worker-served pages do not repeat the site-ban lookup from the account script');
assert.ok(worker.includes("if (url.pathname === '/api/site-ban-appeals' && ['GET','POST'].includes(request.method))"),'site-ban appeals are explicitly routed to the registry handler where the account is authenticated');
assert.ok(worker.includes("You are banned from Cosmic"),'banned visitors receive a standalone no-controls page');
assert.ok(account.includes("window.__COSMIC_SHOW_SITE_BAN__=showPermanentSiteBan"),'the account gate can replace its current page with the permanent ban state');
assert.ok(worker.includes("UPDATE account_sessions SET revoked_at=? WHERE username=? AND revoked_at IS NULL"),'/ban revokes all active account sessions');
const banStart=worker.indexOf("if(command==='ban'||command==='unban'){"),banEnd=worker.indexOf("    if(command==='suspendmod'){",banStart);
assert.ok(banStart>=0&&banEnd>banStart,'server /ban and /unban command handlers exist');
const banHandler=worker.slice(banStart,banEnd);
for(const marker of ["if(target.key===actor)","cosmic_chat_site_bans","cosmic_chat_device_sessions","cosmic_chat_ip_bans","cosmic_chat_device_bans","exclusive_device_profiles_blocked","exclusive_network_keys_blocked","UPDATE account_sessions SET revoked_at"]){
 assert.ok(banHandler.includes(marker),'/ban must include '+marker);
}
assert.ok(banHandler.includes("DELETE FROM cosmic_chat_device_bans WHERE username = ?"),'/unban removes browser-profile bans');
const accountStart=worker.indexOf('async accountForToken(username, token, request=null)');
const accountEnd=worker.indexOf("async reserve(username, password",accountStart);
const accountCheck=worker.slice(accountStart,accountEnd);
assert.ok(accountCheck.includes('cosmic_chat_device_bans')&&accountCheck.includes('rememberCosmicDevice'),'account authentication both enforces device bans and remembers successful device profiles');
assert.ok(client.includes('async function showProfile('),'member names open a profile popup');
assert.ok(client.includes('Save profile and preferences'),'profile and preferences have an explicit save action');
assert.ok(client.includes('Recent direct messages')&&client.includes('Group conversations'),'the private-conversations inbox shows recent DMs and group conversations');
assert.ok(client.includes("request('notifications')"),'notifications can be listed and marked read');
assert.ok(client.includes("credentials:'include'")&&client.includes("X-Cosmic-Device"),'chat requests include the same persistent device identifier');
assert.ok(client.includes("window.__COSMIC_SHOW_SITE_BAN__?.(data)"),'an active chat page switches to the permanent ban screen when the Worker blocks it');
assert.ok(client.includes("request('mentions')"),'mentions are loaded from the server');
assert.ok(client.includes("request('backup-codes-generate')"),'settings can generate backup login codes');
assert.ok(client.includes('/api/accounts/password-recovery'),'settings include privileged account password recovery');
assert.ok(page.includes('chat-open-notifications'),'the notification button exists in the chat toolbar');
assert.ok(account.includes('data-backup-toggle'),'the account login UI supports backup-code login');
assert.ok(account.includes('async function enforcePermanentSiteBan()'),'the account gate checks permanent site bans on page load');
assert.ok(account.includes('cosmic-permanent-site-ban'),'a site ban shows a blocking screen rather than a dismissible login prompt');
assert.ok(css.includes('.profile-card'),'the profile popup styling is present');
assert.ok(client.includes("Sending chat messages adds a small amount of XP")||client.includes("Sending messages earns a small amount of XP"),'the chat tour explains message XP');
assert.ok(client.includes("title:'Your direct message inbox'"),'the tour explains the new DM inbox');
assert.ok(client.includes("title:'Create and manage Cosmic Communities'"),'the Chat tour covers private Cosmic Communities.');
assert.ok(client.includes("title:'Audio calls with accepted friends'"),'the Chat tour explains where audio calls appear and that the recipient must accept.');
assert.ok(client.includes('cosmicChatTourCompletedV2')&&client.includes('cosmicChatTourAutoOpenCountV2:'),'returning chat accounts receive the revised tour.');
assert.ok(!client.includes('Cosmic does not create group DMs.'),'the Chat tour no longer claims group conversations do not exist.');
assert.ok(client.includes("title:'Profile and chat settings'"),'the tour explains profile and settings controls');

const filtered=chat.filter('That shit is a bitch; assistant is okay.');
assert.match(filtered,/\*{4}/,'basic profanity should be masked on the server');
assert.match(filtered,/\*{5}/,'longer profanity should be fully masked');
assert.ok(filtered.includes('assistant is okay'),'filter should not replace innocent words containing a substring');
assert.equal(chat.roleBadge('owner').id,'owner_crown','owner gets the permanent crown identity');
assert.equal(chat.roleBadge('admin').id,'admin_shield','Admin gets the administrator badge');
assert.equal(chat.roleBadge('mod').id,'moderator_shield','Mod gets the regular shield badge');
assert.equal(chat.staff('admin'),true,'Admin is recognized as staff');
assert.equal(chat.admin('admin'),true,'Admin receives admin-specific permissions');
assert.equal(chat.admin('mod'),false,'Mod does not receive admin-only powers');
assert.equal(chat.level(0).level,1,'chat level starts at level one');
assert.equal(chat.level(99).xp_to_next,1,'XP progress to the next level is calculated');
assert.equal(chat.level(100).level,2,'chat XP advances to level two after the first 100 XP');
assert.equal(chat.level(249).level,2,'level two continues until its full 150 XP requirement is earned');
assert.equal(chat.level(249).xp_into_level,149,'level two progress follows the Achievements curve');
assert.equal(chat.level(250).level,3,'chat advances to level three at 250 total account XP');
assert.equal(chat.level(250).level_required,200,'level three threshold matches Achievements');
assert.equal(chat.level(250).progress,0,'new levels start at zero progress');
assert.equal(chat.roleBadge('temp_mod').id,'temp_mod_shield','Temp Mod gets a visibly different shield badge');
assert.equal(chat.duration('10m'),600000,'moderation duration parser should parse minutes');
assert.equal(chat.duration('2d'),172800000,'moderation duration parser should parse days');
assert.equal(chat.duration('1m'),60000,'minimum Temp Mod duration must be accepted');
assert.equal(chat.duration('30m'),1800000,'custom minute durations must be accepted');
assert.equal(chat.duration('12h'),43200000,'custom hour durations must be accepted');
assert.equal(chat.duration('14d'),1209600000,'custom day durations must be accepted');
assert.equal(chat.duration('30d'),2592000000,'maximum Temp Mod duration must be accepted');
assert.equal(chat.duration('0m'),null,'zero duration must be rejected');
assert.equal(chat.duration('59s'),null,'sub-minute duration must be rejected');
assert.equal(chat.duration('10s'),null,'mute/role duration must enforce the minimum one minute');
assert.equal(chat.duration('31d'),null,'temporary role duration must be capped at 30 days');
assert.ok(chat.channels.some(channel=>channel.id==='general'),'shared server has a general channel');
assert.ok(chat.channels.some(channel=>channel.id==='announcements'),'shared server has announcements');
assert.ok(chat.channels.some(channel=>channel.id==='mod-chat'),'staff-only channel is defined');
assert.ok(chat.badges.length>=10,'owner has a useful set of assignable cosmetic badges');
assert.ok(worker.includes('Temp Mod duration: 1m, 30m, 1h, 1d, 7d, up to 30d'),'server help must document flexible Temp Mod durations');

for(const table of [
  'cosmic_chat_messages','cosmic_chat_roles','cosmic_chat_badges','cosmic_chat_reactions',
  'cosmic_chat_warnings','cosmic_chat_bans','cosmic_chat_mutes','cosmic_chat_mod_log',
  'cosmic_chat_presence','cosmic_chat_blocks','cosmic_chat_settings','cosmic_chat_reports',
  'cosmic_chat_device_sessions','cosmic_chat_device_bans'
]){
  assert.ok(worker.includes('CREATE TABLE IF NOT EXISTS '+table),'missing persistent schema: '+table);
}
for(const marker of [
  "if (url.pathname === '/api/chat')",
  "if (url.pathname === '/chat' && request.method === 'POST')",
  'const auth=await this.authenticatedAccount(request,body)',
  "this.consumeRateLimit('chat-send:'+user",
  "this.consumeRateLimit('chat-command:'+user",
  "this.consumeRateLimit('chat-report:'+user",
  "if(['role','badge','unbadge','clearwarnings','title'].includes(command)&&!isOwner&&!isAdmin)",
  "if(isAdmin&&['badge','unbadge','clearwarnings','title'].includes(command))",
  "if(['ban','unban','purge','pin','unpin','slowmode','lock','unlock','topic','announce','modlog','resolve'].includes(command)&&!canMod)",
  "if(action==='member-search')",
  "if(action==='report')",
  "if(action==='edit')",
  "if(action==='history')",
  "created_at < ? OR (created_at = ? AND id < ?)"
]){
  assert.ok(worker.includes(marker),'missing server route/security behavior: '+marker);
}

const roleHandlerStart=worker.indexOf("    if(command==='role'){");
const roleHandlerEnd=worker.indexOf(String.fromCharCode(10)+'    if(command===',roleHandlerStart+10);
assert.ok(roleHandlerStart>=0&&roleHandlerEnd>roleHandlerStart,'owner role command handler must exist');
const roleHandler=worker.slice(roleHandlerStart,roleHandlerEnd);
assert.ok(roleHandler.includes("if(target.key===COSMIC_CHAT_OWNER)return reply('The owner role is permanent.')"),'owner role must never be overwritten');
assert.ok(roleHandler.includes("cosmicChatDuration(args[target.consumed+1]||'1d',24*60*60*1000)"),'Temp Mod must parse the owner-selected duration after the resolved username, with a clear default');
assert.ok(worker.includes('const resolveTargetArgs=async(tokens)=>')&&worker.includes('return authorizeTarget(row.username,count)'),'moderation must consume multi-word usernames before reading role options');
assert.ok(roleHandler.includes('expiresAt=Date.now()+duration'),'Temp Mod role must store a concrete expiration timestamp');
assert.ok(roleHandler.includes('DELETE FROM cosmic_chat_roles WHERE username = ?'),'owner must be able to demote staff back to member');
assert.ok(roleHandler.includes('INSERT INTO cosmic_chat_roles (username,role,expires_at,assigned_by,updated_at)'),'role and expiry must persist in Worker-backed storage');
const roleResolverStart=worker.indexOf('  async chatRole(username) {');
const roleResolverEnd=worker.indexOf(String.fromCharCode(10)+'  async chatBlocked',roleResolverStart);
assert.ok(roleResolverStart>=0&&roleResolverEnd>roleResolverStart,'server role resolver must exist');
const roleResolver=worker.slice(roleResolverStart,roleResolverEnd);
assert.ok(roleResolver.includes("if(key===COSMIC_CHAT_OWNER)return 'owner'"),'owner crown must be permanent');
assert.ok(roleResolver.includes('Number(row.expires_at)<=Date.now()'),'expired Temp Mod role must stop granting permissions');
assert.ok(roleResolver.includes('DELETE FROM cosmic_chat_roles WHERE username = ?'),'expired staff role should be removed from persistent storage');

assert.ok(page.includes('scripts/cosmic-required-account.js'),'chat page must require a verified Cosmic account');
assert.ok(page.includes('scripts/cosmic-chat.js'),'chat page must load its interface');
assert.ok(page.includes('css/cosmic-chat.css'),'chat page must load its responsive styling');
assert.ok(lessons.includes("window.location.href='../../chat.html'"),'Lessons must expose the Chat navigation button');
const navStart=lessons.indexOf('<div class="nav-links">');
assert.ok(navStart>=0,'Lessons navigation must be present');
const navEnd=lessons.indexOf('</div>',navStart);
assert.ok(navEnd>navStart,'Lessons navigation must close correctly');
const navMarkup=lessons.slice(navStart,navEnd);
for(const label of ['Games','Apps','YouTube','Music','Settings','Chat']){
  assert.ok(navMarkup.includes('>'+label+'</'),'Lessons navigation must include '+label);
}
const navControlCount=(navMarkup.split('<button ').length-1)+(navMarkup.split('<a ').length-1);
assert.equal(navControlCount,6,'Lessons must expose exactly six navigation controls');
assert.ok(navMarkup.includes('href="lessons.html"')&&navMarkup.includes('aria-current="page"'),'Games link should point to the current Lessons page and identify it as current');
assert.ok(client.includes("request('bootstrap')"),'chat should initialize from server-backed account data');
assert.ok(client.includes("request('messages'"),'chat messages must come from authenticated server API');
assert.ok(client.includes("request('history'"),'older chat history must be cursor-paginated');
assert.ok(client.includes('Load older messages'),'users should have a history control when a channel has older messages');
assert.ok(css.includes('.history-load{'),'older-message controls must be styled');
assert.ok(client.includes("request('command'"),'slash commands must be handled by the server');
assert.ok(client.includes("request('member-search'"),'DM member discovery must support more than the first roster page');
assert.ok(client.includes("cosmic-account-authenticated"),'sign-in should open chat without a manual reload');
assert.ok(!/\.innerHTML\s*=/.test(client),'user-written chat content must never be inserted as HTML');
assert.ok(client.includes('textContent'), 'chat UI should render names and messages as text');
assert.ok(css.includes('@media(max-width:680px)'),'chat must have a mobile layout');
assert.ok(css.includes('width:100%;max-width:none;height:100vh;height:100dvh'),'chat should use the full viewport rather than a narrow centered card');
assert.ok(css.includes('grid-template-columns:clamp(195px,17vw,280px) minmax(0,1fr) clamp(220px,19vw,310px)'),'chat workspace should give its centered main column the available width');
assert.ok(css.includes('.chat-tour-card{'),'first-visit tour needs a clear guided-tour panel');
assert.ok(css.includes('.tour-highlight{'),'tour should highlight each UI area');
assert.ok(css.includes('grid-template-rows:165px minmax(0,1fr)'),'mobile layout should fit the chat in the screen');
assert.ok(page.includes('class="chat-home-button" href="pages/lessons/lessons.html"'),'chat needs a Home button linking to games');
assert.ok(page.includes('id="chat-tour-start"'),'chat needs a manual replay button for the tour');
assert.ok(client.includes("content.toLowerCase()==='/commands'"),'/commands should open the full command list');
assert.ok(client.includes('function maybeStartFirstVisitTour()'),'tour should run on first visit');
assert.ok(client.includes("localStorage.getItem(TOUR_KEY)==='1'"),'tour completion should prevent unwanted repeated auto-tours');
assert.ok(client.includes('Owner only — roles, badges, titles, XP'),'the command catalogue should include owner commands even for regular members');
assert.ok(client.includes('assign Temp Mod for 1m–30d'),'Temp Mod help should document owner-chosen durations up to 30 days');
assert.ok(client.includes('/role @username temp_mod duration'),'Temp Mod help should document flexible durations');
assert.ok(lessons.includes('.nav-links button,.nav-links a'),'all navigation buttons should be compact');
assert.ok(lessons.includes('position:static; margin-left:auto'),'Lessons navigation should no longer overlap the Cosmic title');
assert.ok(lessons.includes('@media(max-width:760px)'),'Lessons navigation should wrap on narrower screens');
assert.ok(css.includes('overflow-wrap:anywhere'),'long text should wrap rather than break the layout');


assert.ok(client.includes("body:JSON.stringify({action,...extra,username:account.username,account_token:account.account_token})"),
  'action arguments must never override the authenticated Cosmic username or token');
for (const action of ['friend-request','friend-cancel','friend-accept','friend-decline','friend-remove','unblock-user']) {
  assert.ok(client.includes("request('"+action+"',{target:"),
    action+' must send the other member in a dedicated target field');
}
for (const action of ['friend-request','friend-cancel','friend-accept','friend-decline','friend-remove','unblock-user']) {
  assert.ok(!client.includes("request('"+action+"',{username:"),
    action+' must not overwrite the authenticated username');
}
assert.ok(worker.includes("if(action==='friend-request'){\n      const target=String(body.target||'').trim().toLowerCase();"),
  'Worker must read a friend-request recipient separately from the authenticated account');
assert.ok(worker.includes("if(action==='friend-cancel'){\n      const target=String(body.target||'').trim().toLowerCase();\n      if(!target||target===user)return this.json({ok:false,error:'invalid-target'},400);"),
  'Worker must validate a friend-cancel target instead of trusting or defaulting it');
assert.ok(worker.includes("if(action==='friend-accept'||action==='friend-decline'){\n      const sender=String(body.target||'').trim().toLowerCase();"),
  'Worker must read the incoming request sender as a separate target');
assert.ok(worker.includes("if(action==='friend-remove'){\n      const target=String(body.target||'').trim().toLowerCase();"),
  'Worker must read the friend-to-remove as a separate target');
assert.ok(worker.includes("if(action==='unblock-user'){\n      const target=String(body.target||'').trim().toLowerCase();"),
  'Worker must read the account-to-unblock as a separate target');

const workerChatStart=worker.indexOf('async chat(request)');
const workerChatEnd=worker.indexOf('async featureProgress(',workerChatStart);
const workerChatBody=worker.slice(workerChatStart,workerChatEnd);
assert.equal((workerChatBody.match(/if\(action==='member-search'\)/g)||[]).length,1,'member search must have one reachable Worker implementation');
assert.ok(worker.includes("async chatMemberSummaries(currentUser,limit=250,search='')"),'member summaries support bounded server-side search');
assert.ok(worker.includes("if(!isOwner&&!isAdmin)return reply('Only the Owner or Admin can post announcements.')"),'/announce enforces Owner/Admin permission server-side');
assert.ok(worker.includes("if(!args[0])return reply('Usage: /unmute @username')"),'/unmute without a target returns usage guidance');
assert.ok(worker.includes('Unknown channel. Use a valid channel ID or omit it for the current channel.'),'/lock and /unlock reject invalid channel IDs rather than silently targeting the current channel');
assert.ok(worker.includes("if(args[0]&&(!/^\\d{1,2}$/.test(args[0])||Number(args[0])<1||Number(args[0])>50))"),'/purge validates an explicit count between 1 and 50');
assert.ok(worker.includes("if(args[0]&&(!/^\\d{1,2}$/.test(args[0])||Number(args[0])<1||Number(args[0])>30))"),'/modlog validates an explicit count between 1 and 30');
assert.ok(worker.includes("deleted_ids:deleted.map(row=>row.id)"),'message polls identify recently soft-deleted messages');
assert.ok(worker.includes("SELECT id,username,created_at,channel FROM cosmic_chat_messages WHERE id=? AND deleted_at IS NULL"),'message edit lookup includes channel access');
assert.ok(worker.includes("const visible=await this.chatReadMessages(auth,role,message.channel,body.peer||'');"),'editing and deleting validate actual channel or DM access');
assert.ok(worker.includes("async chatGroupAction(auth,body,action)")&&worker.includes("SELECT g.id,g.name,g.created_by,g.created_at,g.updated_at,m.status,m.role FROM cosmic_chat_groups"),'Worker persists and lists accepted/invited group memberships');
assert.ok(worker.includes("group_dm_invite")&&worker.includes("group_dm_joined"),'group invitations and accepted memberships create account notifications');
assert.ok(worker.includes("if(channel.startsWith('group:'))")&&worker.includes("membership.status!=='accepted'"),'group message reads and sends require accepted membership');
assert.ok(worker.indexOf("if(action==='group-invites'){")<worker.indexOf("if(!id)return this.json({ok:false,error:'missing-group-id'}"),'group invite listing does not require a group ID');
assert.ok(worker.includes("function cosmicChatStreakState(profile,today,yesterday)"),'streaks share a server-side state rule');
assert.ok(worker.includes("if(action==='streak-status')")&&worker.includes("if(action==='streak-claim')"),'streak status and claim use authenticated Worker actions');
assert.ok(worker.includes("streak_claim_day TEXT NOT NULL DEFAULT ''")&&worker.includes("ALTER TABLE cosmic_chat_profiles ADD COLUMN streak_claim_day"),'existing chat profiles migrate to daily claims');
assert.ok(worker.includes("this.state.storage.transactionSync(()=>{")&&worker.includes("streak-claim-not-saved"),'claims are atomic and verified from stored data');
assert.ok(!worker.includes('f.friend_username')&&!worker.includes("f.status = 'accepted'"),'chatBootstrap must query cosmic_chat_friends using user_a/user_b rather than nonexistent username/status columns');
assert.ok(worker.includes("CASE WHEN f.user_a = ? THEN f.user_b ELSE f.user_a END AS friend_username"),'chatBootstrap resolves friend presence via user_a/user_b');
console.log('Cosmic Chat tests passed: account-gated entry, persistent schema, roles, hierarchy, channel-safe edits/deletes, member search, commands, and responsive layout.');
