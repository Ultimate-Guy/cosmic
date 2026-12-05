import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {CLOUD_GAMES, ROBLOX_URL, ROUTES, CLOUD_ROUTE_STORAGE_KEY, chooseRoute} from '../apps/cosmic-cloud-gaming/catalog.mjs';
import {toProxyOptionUrl, decodeToken, NOTES_PROXY_OPTION_STORAGE_KEY} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';

assert.ok(CLOUD_GAMES.length >= 10);
assert.equal(new Set(CLOUD_GAMES.map(g=>g.id)).size,CLOUD_GAMES.length);
for (const game of CLOUD_GAMES) {
  assert.equal(new URL(game.url).origin, 'https://nowgg.fun');
  for (const route of ROUTES) {
    const url = new URL(toProxyOptionUrl(route, game.url));
    assert.notEqual(url.origin, new URL(game.url).origin);
    const token = url.pathname.match(/\/p\/([^/]+)\//)?.[1];
    assert.ok(token);
    assert.equal(decodeToken(token), game.url);
  }
}
assert.equal(chooseRoute('direct'), 'futurniture');
assert.equal(chooseRoute('angelfern'), 'futurniture');
class Element {
  constructor() { this.listeners = {}; this.value = ''; this.textContent = ''; this.src = ''; this.hidden = false; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  focus() { this.focused = true; }
  click() { return this.listeners.click?.(); }
  get selectedOptions() { return [{textContent: {futurniture:'Option 1',query:'Option 10',cosmic:'Option 11'}[this.value]}]; }
}
const elements = Object.fromEntries(['game-frame','route','status','home','roblox','restart','focus','fullscreen','player','cover','cover-title','library','connecting','show-game','resume'].map(id => [id, new Element()]));
const cards=CLOUD_GAMES.map(g=>Object.assign(new Element(),{dataset:{cloudGame:g.id}}));
const document = {getElementById: id => elements[id],querySelectorAll:()=>cards,body:{classList:{add(){}}}};
const window = {CosmicOwnerApps:{getCloudGaming:async()=>({path:'cosmic-cloud-gaming/index.html'})},addEventListener(){}}; window.parent = window;
const saved = new Map([[NOTES_PROXY_OPTION_STORAGE_KEY, 'mnm']]);
const localStorage = {getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
let confirmRestart = false;
const src = fs.readFileSync('apps/cosmic-cloud-gaming/app.mjs','utf8').replace(/^import .*;\n/gm,'');
await vm.runInNewContext('(async()=>{'+src+'})()',{document,window,localStorage,CLOUD_GAMES,CLOUD_ROUTE_STORAGE_KEY,chooseRoute,NOTES_PROXY_OPTION_STORAGE_KEY,toProxyOptionUrl,confirm:()=>confirmRestart});
assert.equal(elements.route.value,'futurniture','removed saved route must migrate safely');
assert.equal(elements['game-frame'].src,'','Cosmic library makes no proxy request until a game is chosen');
elements.home.click();
assert.equal(elements['game-frame'].src,'','library does not load the provider catalog');
cards[1].click();
assert.equal(elements['game-frame'].src,toProxyOptionUrl('futurniture',CLOUD_GAMES[1].url));
assert.equal(elements.connecting.hidden,false);
elements['show-game'].click();assert.equal(elements.cover.hidden,true);
elements.roblox.click();assert.equal(elements['game-frame'].src,toProxyOptionUrl('futurniture',ROBLOX_URL));
elements.route.value='cosmic';elements.route.listeners.change();
assert.equal(saved.get(CLOUD_ROUTE_STORAGE_KEY),'cosmic');
assert.equal(saved.get(NOTES_PROXY_OPTION_STORAGE_KEY),'mnm');
assert.equal(elements['game-frame'].src,toProxyOptionUrl('futurniture',ROBLOX_URL),'changing route must not interrupt a live session');
elements.restart.click();assert.equal(elements['game-frame'].src,toProxyOptionUrl('futurniture',ROBLOX_URL));
confirmRestart = true; elements.restart.click();assert.equal(elements['game-frame'].src,toProxyOptionUrl('cosmic',ROBLOX_URL));
elements.home.click();assert.equal(elements['game-frame'].src,toProxyOptionUrl('cosmic',ROBLOX_URL),'opening library preserves session');
assert.equal(elements.resume.hidden,false);elements.resume.click();assert.equal(elements.cover.hidden,true);
elements.focus.click(); assert.equal(elements['game-frame'].focused,true);
const markup=fs.readFileSync('apps/cosmic-cloud-gaming/index.html','utf8');
assert.deepEqual([...markup.matchAll(/data-cloud-game="([^"]+)"/g)].map(m=>m[1]),CLOUD_GAMES.map(g=>g.id));
assert.ok(!markup.includes('<footer>')&&!/nowgg\.fun|frogiesarcade/i.test(markup));
assert.ok(!markup.includes('Your streaming host'));
assert.ok(!fs.existsSync('apps/cosmic-cloud-gaming/self-host.mjs')&&!fs.existsSync('docs/cosmic-cloud-gaming-self-host.md'));
console.log('Cloud Gaming tests passed: Cosmic catalog, fixed destinations, proxy selection and session preservation.');
