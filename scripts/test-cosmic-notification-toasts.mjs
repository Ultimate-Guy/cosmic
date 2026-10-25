#!/usr/bin/env node
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = path => fs.readFileSync(path, 'utf8');
const worker = read('worker.js');
const toast = read('scripts/cosmic-notification-toasts.js');
const accountGate = read('scripts/cosmic-required-account.js');
const chat = read('chat.html');
const studio = read('cosmic-studio.html');
const features = read('cosmic-features.html');
const hub = read('cosmic-hub.html');
const home = read('index.html');
const updates = read('pages/lessons/updates.html');
const lessons = read('pages/lessons/lessons.html');

assert.ok(toast.includes("action:'notifications_list'"), 'polls the shared per-account notification store');
assert.ok(toast.includes("action:'notification_read'"), 'opening a notification marks it read');
assert.ok(toast.includes("type.includes('achievement')") && toast.includes("type.includes('direct_message')"), 'achievement and direct-message notifications get suitable popup handling');
for (const type of ['global_notice','site_banner','global_message','broadcast','update_news']) assert.ok(toast.includes(type), 'handles ' + type);
assert.ok(toast.includes("querySelectorAll('.update')"), 'discovers newly published Update News cards');
assert.ok(toast.includes('setInterval(()=>pollAll()') || toast.includes('setInterval(() => { pollAll()'), 'polls for notifications while Cosmic stays open');
assert.ok(toast.includes('document.visibilityState') && toast.includes('document.hasFocus'), 'only the active Cosmic tab produces popups');
assert.ok(toast.includes('cosmicSiteNotificationSeenV1:') && toast.includes('cosmicSitePublicNotificationSeenV1'), 'deduplicates account and public notification events');
assert.ok(toast.includes('cosmic-site-toast-host') && toast.includes('cosmic-site-toast'), 'renders a visible, accessible popup');
assert.ok(toast.includes('window.top !== window.self'), 'prevents iframe game pages from duplicating top-level toasts');

assert.ok(worker.includes('function injectCosmicNotificationToasts(html, pageUrl)'), 'Worker has a shared HTML injection helper');
assert.ok(worker.includes('injectCosmicNotificationToasts(await source.text(), url.href)'), 'ordinary HTML routes inject popups');
assert.ok(worker.includes('html = injectCosmicNotificationToasts(html, url.href)'), 'Hub HTML routes inject popups');
assert.ok(worker.includes('injectCosmicNotificationToasts(injectCosmicAdSuppressor'), 'game and UGS HTML routes inject popups');
assert.ok(accountGate.includes('scripts/cosmic-notification-toasts.js?v=cosmic-notification-toasts-v1'), 'shared account gate loads popups on static pages');
for (const [name,source] of [['Chat',chat],['Studio',studio],['Feature Center',features],['Hub',hub],['Command Center',home],['Updates',updates],['Games',lessons]]) {
  assert.ok(source.includes('cosmic-notification-toasts.js?v=cosmic-notification-toasts-v1') || (name==='Chat' && source.includes('cosmic-required-account.js')), name+' loads the notification runtime');
}
console.log('Cosmic site-wide notification toast integration checks passed.');
