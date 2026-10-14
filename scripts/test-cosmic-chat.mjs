#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const worker=await readFile(new URL('../worker.js',import.meta.url),'utf8');
const client=await readFile(new URL('./cosmic-chat.js',import.meta.url),'utf8');
const page=await readFile(new URL('../chat.html',import.meta.url),'utf8');
const css=await readFile(new URL('../css/cosmic-chat.css',import.meta.url),'utf8');
const lessons=await readFile(new URL('../pages/lessons/lessons.html',import.meta.url),'utf8');

const helperStart=worker.indexOf('const COSMIC_CHAT_OWNER =');
const helperEnd=worker.indexOf('\nclass UsernameRegistry {',helperStart);
assert.ok(helperStart>=0&&helperEnd>helperStart,'chat helper functions must be present before the Durable Object class');
const expose = [
  'globalThis.__chat = {',
  '  filter: cosmicChatFilter,',
  '  roleBadge: cosmicChatRoleBadge,',
  '  duration: cosmicChatDuration,',
  '  channels: COSMIC_CHAT_CHANNELS,',
  '  badges: COSMIC_CHAT_BADGES',
  '};'
].join('\n');
const context={};
vm.runInNewContext(worker.slice(helperStart,helperEnd)+'\n'+expose,context,{filename:'cosmic-chat-helpers.js'});
const chat=context.__chat;

const filtered=chat.filter('That shit is a bitch; assistant is okay.');
assert.match(filtered,/\*{4}/,'basic profanity should be masked on the server');
assert.match(filtered,/\*{5}/,'longer profanity should be fully masked');
assert.ok(filtered.includes('assistant is okay'),'filter should not replace innocent words containing a substring');
assert.equal(chat.roleBadge('owner').id,'owner_crown','owner gets the permanent crown identity');
assert.equal(chat.roleBadge('mod').id,'moderator_shield','Mod gets the regular shield badge');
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
  'cosmic_chat_presence','cosmic_chat_blocks','cosmic_chat_settings','cosmic_chat_reports'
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
  "if(['role','badge','unbadge','clearwarnings'].includes(command)&&!isOwner)",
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
assert.ok(roleHandler.includes("cosmicChatDuration(args[2]||'1d',24*60*60*1000)"),'Temp Mod must parse the owner-selected duration with a clear default');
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
for(const label of ['Games','Apps','YouTube','Settings','Chat']){
  assert.ok(navMarkup.includes('>'+label+'</'),'Lessons navigation must include '+label);
}
const navControlCount=(navMarkup.split('<button ').length-1)+(navMarkup.split('<a ').length-1);
assert.equal(navControlCount,5,'Lessons must expose exactly five navigation controls');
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
assert.ok(client.includes('Owner only — roles and badges'),'the command catalogue should include owner commands even for regular members');
assert.ok(client.includes('Temp Mod accepts 1 minute up to 30 days.'),'Temp Mod should support owner-chosen durations up to 30 days');
assert.ok(client.includes('/role @username temp_mod <duration>'),'Temp Mod help should document flexible durations');
assert.ok(lessons.includes('.nav-links button,.nav-links a'),'all navigation buttons should be compact');
assert.ok(lessons.includes('position:static; margin-left:auto'),'Lessons navigation should no longer overlap the Cosmic title');
assert.ok(lessons.includes('@media(max-width:760px)'),'Lessons navigation should wrap on narrower screens');
assert.ok(css.includes('overflow-wrap:anywhere'),'long text should wrap rather than break the layout');

console.log('Cosmic Chat tests passed: account-gated entry, persistent schema, profanity filtering, roles, owner badges, duration bounds, authenticated/rate-limited APIs, staff hierarchy, message reports/edits, direct messages, safe text rendering, and responsive layout.');
