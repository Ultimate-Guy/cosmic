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
assert.ok(toast.includes("action:'notification_read'")&&toast.includes('onDismiss:()=>{handleAccountNotification(id,a);markRead(id,a);}'), 'only explicit × dismissal marks an account notification read');
assert.ok(toast.includes("t.includes('achievement')") && toast.includes("t.includes('direct_message')"), 'achievement and direct-message notifications get suitable popup handling');
assert.ok(toast.includes("const featureApi = pages ? 'https://cosmicv2.v75ultimate.workers.dev/api/cosmic-features' : location.origin + '/api/cosmic-features'"), 'account notifications use an absolute same-origin API path outside GitHub Pages');
assert.ok(toast.includes('const POLL_EVERY_MS = 4000'), 'account notifications are checked promptly while Cosmic is open');
assert.ok(toast.includes("window.addEventListener('cosmic-account-changed'"), 'account changes trigger immediate notification refresh');
assert.ok(toast.includes("const active = () => document.visibilityState === 'visible'"), 'embedded-game focus cannot suppress visible top-level popups');
assert.ok(toast.includes("!Number(n.read_at||0)"), 'only server-unread notifications are eligible for popups');
assert.ok(toast.includes('handledIds')&&toast.includes("const NOTIFICATION_DISPLAY_VERSION='x-dismiss-v2'")&&toast.includes('baselineIds:[]'), 'first-run polling upgrades legacy baselines and surfaces all server-unread notifications');
assert.ok(toast.includes('function clearTransientToasts()')&&toast.includes("window.addEventListener('pagehide',clearTransientToasts)")&&!toast.includes('else clearTransientToasts()')&&!toast.includes('clearTransientToasts();\n    });'), 'tab visibility changes do not clear active popups; page navigation releases display claims without marking items read');
assert.ok(toast.includes('function claimShared('), 'tabs coordinate temporary display claims without marking notifications read');
assert.ok(!toast.includes('setTimeout(()=>card.remove(),9000)'), 'notification popups do not expire silently under a tab cloak');
assert.ok(toast.includes('if (window.top !== window.self || window.__COSMIC_NOTIFICATION_TOASTS_V2__) return;'), 'runtime refuses duplicate top-level initialization');
assert.ok(toast.includes('window.__COSMIC_NOTIFICATION_TOASTS_V2__ = true;'), 'runtime actually sets the V2 singleton guard');
assert.ok(!toast.includes('window.__COSMIC_NOTIFICATION_TOASTS_V1__ = true;'), 'runtime does not set a different version flag from the one it checks');
assert.ok(toast.includes('return card;'), 'popup rendering reports success so failed displays are not marked seen');
assert.ok(toast.includes('options.actions||[]')&&toast.includes('Allow account creation')&&toast.includes('Block')&&toast.includes('Click × to dismiss this notification.')&&toast.includes('Click × to dismiss this summary.'), 'owner review and overflow toasts remain visible until X is clicked');
assert.ok(toast.includes("action:'account_request_decide'")&&toast.includes("item.type==='account_signup_request'")&&!toast.includes("options.onActionComplete?.();finishToast(key,card);"), 'toast review actions no longer auto-dismiss');
assert.ok(toast.includes("requestStatus==='pending'")&&toast.includes("request_status")&&toast.includes('completeAccountRequestToasts'), 'only pending requests expose actions and duplicate active notifications update together');
assert.ok(features.includes("details.request_status_message?String(details.request_status_message):''"),'Feature Center explains when an interrupted request is retryable');
assert.ok(toast.includes("'request-cancelled'")&&toast.includes("'request-not-found'")&&toast.includes("'request-in-progress'"), 'toast errors distinguish stale, missing, and in-progress requests');
assert.ok(read('scripts/cosmic-features.js').includes('data-account-request-decision')&&read('scripts/cosmic-features.js').includes('Allow account creation')&&read('scripts/cosmic-features.js').includes('if(requestId&&!requestDecision)'), 'Feature Center keeps review actions available for previously read signup requests');
for (const type of ['global_notice','site_banner','global_message','broadcast','update_news']) assert.ok(toast.includes(type), 'handles ' + type);
assert.ok(toast.includes("querySelectorAll('.update')"), 'discovers newly published Update News cards');
assert.ok(toast.includes("querySelectorAll('p, li')"), 'notification update descriptions include all paragraphs and feature list items');
assert.ok(toast.includes("label:'Block account creation'")&&toast.includes('request_created_at')&&toast.includes('request_message'), 'owner signup toasts contain the request timestamp, optional message, and explicit allow/block actions');
assert.ok(toast.includes('setInterval(()=>pollAll()') || toast.includes('setInterval(() => { pollAll()'), 'polls for notifications while Cosmic stays open');
assert.ok(toast.includes('document.visibilityState') && !toast.includes('document.hasFocus'), 'visible top-level Cosmic tab produces popups even while a game iframe has focus');
assert.ok(toast.includes('cosmicSiteNotificationSeenV1:') && toast.includes('cosmicSitePublicNotificationSeenV1'), 'deduplicates account and public notification events');
assert.ok(toast.includes('cosmic-site-toast-host') && toast.includes('cosmic-site-toast'), 'renders a visible, accessible popup');
assert.ok(toast.includes('window.top !== window.self'), 'prevents iframe game pages from duplicating top-level toasts');

assert.ok(worker.includes('function injectCosmicNotificationToasts(html, pageUrl)'), 'Worker has a shared HTML injection helper');
assert.ok(worker.includes("const asset='scripts/cosmic-notification-toasts.js'"), 'Worker identifies existing notification script URLs');
assert.ok(worker.includes('const replacement=asset+\'?v=\'+version;'), 'Worker upgrades an existing cached notification-loader URL to the current runtime version');
assert.ok(worker.includes('injectCosmicNotificationToasts(await source.text(), url.href)'), 'ordinary HTML routes inject popups');
assert.ok(worker.includes('html = injectCosmicNotificationToasts(html, url.href)'), 'Hub HTML routes inject popups');
assert.ok(worker.includes('injectCosmicNotificationToasts(injectCosmicAdSuppressor'), 'game and UGS HTML routes inject popups');
assert.ok(accountGate.includes('scripts/cosmic-notification-toasts.js?v=cosmic-notification-toasts-v7-account-request-status'), 'shared account gate loads the current request-status notification runtime on static pages');
assert.ok(worker.includes("const version='cosmic-notification-toasts-v7-account-request-status'"),'Worker injection upgrades existing HTML loaders to the current notification runtime');
for (const [name,source] of [['Chat',chat],['Studio',studio],['Feature Center',features],['Hub',hub],['Command Center',home],['Updates',updates],['Games',lessons]]) {
  assert.ok(source.includes('cosmic-notification-toasts.js?v=cosmic-notification-toasts-v6-account-approval-details') || (name==='Chat' && source.includes('cosmic-required-account.js')), name+' loads the notification runtime');
}
console.log('Cosmic site-wide notification toast integration checks passed.');
