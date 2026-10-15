#!/usr/bin/env node
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [worker, accountGate, wrapper, shell, lessons, hub, enhancements] = await Promise.all([
  read('../worker.js'),
  read('./cosmic-required-account.js'),
  read('./cosmic-wrapper-controls.js'),
  read('../pages/lessons/game-shell.html'),
  read('../pages/lessons/lessons.html'),
  read('./cosmic-hub.js'),
  read('./cosmic-platform-enhancements.js')
]);

// Browser-facing registry responses must go through the Worker's CORS wrapper.
const routeChecks = [
  {needle: "if (url.pathname === '/api/accounts/login'", expected: "return forwardRegistryPath(request, env, '/login');"},
  {needle: "if (url.pathname === '/api/accounts/password'", expected: "return forwardRegistryPath(request, env, '/password');"},
  {needle: "if (url.pathname === '/api/cosmic-profile' && request.method === 'POST'", expected: "return forwardRegistryPath(request, env, '/profile');"},
  {needle: "if (url.pathname === '/api/cosmic-events'", expected: "return forwardRegistryPath(request, env, '/events');"},
  {needle: "if (url.pathname === '/api/admin/cosmic-event'", expected: "return forwardRegistryPath(request, env, '/events');"},
  {needle: "if ((url.pathname === '/api/usernames/reserve'", expected: "return forwardRegistryPath(request, env, target);"},
  {needle: "if (url.pathname.startsWith('/api/rooms/')", expected: "return forwardRegistryPath(request, env, '/rooms/'+code);"}
];
for (const {needle, expected} of routeChecks) {
  const index = worker.indexOf(needle);
  assert.ok(index >= 0, 'missing Worker route: ' + needle);
  assert.ok(worker.slice(index, index + 1200).includes(expected), needle + ' must add browser-facing CORS headers');
}
const profileGetStart = worker.indexOf("if (url.pathname === '/api/cosmic-profile' && request.method === 'GET')");
const profileGetEnd = worker.indexOf("if (url.pathname === '/api/cosmic-events'", profileGetStart);
assert.ok(profileGetStart >= 0 && profileGetEnd > profileGetStart, 'profile verification route must exist');
assert.ok(worker.slice(profileGetStart, profileGetEnd).includes('return forwardJsonResponse(request, internal);'),
  'new-account profile verification must add browser-facing CORS headers');
assert.ok(!worker.includes("return env.USERNAME_REGISTRY.get(id).fetch(new Request(new URL('/login',request.url),request));"),
  'login must not return a raw Durable Object response without CORS');
assert.ok(!worker.includes("return env.USERNAME_REGISTRY.get(id).fetch(new Request(new URL('/password',request.url),request));"),
  'password changes must not return a raw Durable Object response without CORS');

// Exercise the actual response wrapper against an internal response with no CORS headers.
const helperStart = worker.indexOf('const ALLOWED_ORIGINS = new Set([');
const helperEnd = worker.indexOf('\nasync function hmacKey', helperStart);
assert.ok(helperStart >= 0 && helperEnd > helperStart, 'CORS response helpers must exist');
const context = {Set, Headers, Response, Request, URL};
vm.runInNewContext(worker.slice(helperStart, helperEnd), context, {filename:'worker-cors-helpers.js'});
const origin = 'https://ultimate-guy.github.io';
const incoming = new Request('https://cosmicv2.v75ultimate.workers.dev/api/usernames/reserve', {
  method:'POST', headers:{Origin:origin,'Content-Type':'application/json'},
  body:JSON.stringify({username:'ExampleUser',password:'test-only-password'})
});
const internal = new Response(JSON.stringify({ok:true,username:'exampleuser',account_token:'test-token'}), {
  status:201, headers:{'Content-Type':'application/json'}
});
const outgoing = await context.forwardJsonResponse(incoming, internal);
assert.equal(outgoing.headers.get('Access-Control-Allow-Origin'), origin, 'forwarding must attach the Pages origin');
assert.equal(outgoing.headers.get('Content-Type').split(';')[0], 'application/json', 'forwarding must retain JSON');
assert.equal((await outgoing.json()).ok, true, 'forwarding must preserve successful account data');

assert.ok(accountGate.includes("const error = new Error('account-service-unavailable')"), 'network failure should become a stable API error');
assert.ok(accountGate.includes("'invalid-api-response':'Cosmic Cloud returned an unexpected response. Please try again.'"), 'invalid API responses should show a useful error');

assert.ok(wrapper.includes("document.querySelector('iframe')"), 'frame selection must prefer an iframe over canvases');
assert.ok(!wrapper.includes('else if (document.documentElement.requestFullscreen)'), 'fullscreen must never fall back to the full document');
assert.ok(wrapper.includes("const source = frame.tagName === 'IFRAME' && frame.src && frame.src !== 'about:blank' ? frame.src : '';"), 'pop-out must only open a dedicated game iframe');
assert.ok(!wrapper.includes(': location.href;'), 'pop-out must never fall back to the whole host page');
assert.ok(shell.includes('cosmic-wrapper-controls.js?build=wrapper-v6'), 'game shell must fetch the updated wrapper controls');

assert.ok(lessons.includes('.card-actions { display:grid; grid-template-columns:1fr; gap:8px; }'), 'game cards should have a single action column');
assert.ok(lessons.includes('<div class="card-actions"><button class="play-btn"'), 'game cards should keep the Play button');
assert.ok(!lessons.includes('onclick="openBlank('), 'game cards must not expose a Blank button');
assert.ok(!lessons.includes('>Blank</button>'), 'game cards must not render a Blank button');


// Recently-played and starred launch targets must resolve valid file URLs without
// blindly concatenating a second index.html, and must preserve external game URLs.
const launchFix = await read('./cosmic-launch-fix.js');
const launchWindow = {};
const launchDocument = {addEventListener(){}};
const launchContext = {
  window: launchWindow,
  document: launchDocument,
  location: {
    hostname:'ultimate-guy.github.io',
    origin:'https://ultimate-guy.github.io',
    href:'https://ultimate-guy.github.io/cosmic/pages/lessons/lessons.html'
  },
  URL
};
vm.runInNewContext(launchFix, launchContext, {filename:'cosmic-launch-fix.js'});
assert.ok(launchWindow.CosmicGameLauncher, 'quick-launch helper must be available for shared launch handling');
const localLaunch = new URL(launchWindow.CosmicGameLauncher.target({
  kind:'game',name:'2048',path:'pages/lessons/2048/index.html'
}));
const localGameUrl = localLaunch.searchParams.get('game');
assert.equal(localGameUrl,'https://ultimate-guy.github.io/cosmic/pages/lessons/2048/index.html',
  'local game URL must not append a duplicate index.html');
assert.equal(localLaunch.searchParams.get('name'),'2048','quick-launch shell should retain the game name');
assert.ok(!localGameUrl.includes('index.htmlindex.html'),'local quick-launch URL must not contain a duplicated entry filename');
const externalSource='https://cosmicv2.v75ultimate.workers.dev/ugs/cl1.html?ref=active';
const externalLaunch = new URL(launchWindow.CosmicGameLauncher.target({
  kind:'game',name:'UGS test',path:externalSource
}));
assert.equal(externalLaunch.searchParams.get('game'),externalSource,
  'external UGS URL and query string must survive quick launch unchanged');
assert.ok(hub.includes('function gameSourceUrl(item)')&&hub.includes('shell.searchParams.set(\\'game\\',target.href)'),
  'Cosmic Hub shortcuts must use a URL resolver that understands external and local games');
assert.ok(enhancements.includes('function itemSource(x)')&&enhancements.includes('shell.searchParams.set(\\'game\\',itemSource(x).href)'),
  'Continue/recent shortcuts must use the same path-safe pattern');

console.log('Cosmic account API/CORS, game iframe-only fullscreen/pop-out, single-button game cards, and recent/starred launch tests passed.');
