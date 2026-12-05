import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {HOME_URL, ROBLOX_URL, ROUTES, CLOUD_ROUTE_STORAGE_KEY, chooseRoute} from '../apps/cosmic-cloud-gaming/catalog.mjs';
import {toProxyOptionUrl, decodeToken, NOTES_PROXY_OPTION_STORAGE_KEY} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';

for (const target of [HOME_URL, ROBLOX_URL]) {
  assert.equal(new URL(target).origin, 'https://nowgg.fun');
  for (const route of ROUTES) {
    const url = new URL(toProxyOptionUrl(route, target));
    assert.notEqual(url.origin, new URL(target).origin);
    const token = url.pathname.match(/\/p\/([^/]+)\//)?.[1];
    assert.ok(token);
    assert.equal(decodeToken(token), target);
  }
}
assert.equal(chooseRoute('direct'), 'futurniture', 'old direct option must not silently bypass the proxy');
assert.equal(chooseRoute('angelfern'), 'futurniture');

class Element {
  constructor() { this.listeners = {}; this.value = ''; this.textContent = ''; this.src = ''; }
  addEventListener(name, fn) { this.listeners[name] = fn; }
  focus() { this.focused = true; }
  click() { return this.listeners.click?.(); }
  get selectedOptions() { return [{textContent: {futurniture:'Option 1',mnm:'Option 2',query:'Option 5',cosmic:'Option 6'}[this.value]}]; }
}
const elements = Object.fromEntries(['game-frame','route','status','home','roblox','restart','focus','fullscreen','player','cover','cover-title','cover-message','show-game'].map(id => [id, new Element()]));
const document = {getElementById: id => elements[id],body:{classList:{add(){}}}};
const window = {}; window.parent = window;
const saved = new Map([[NOTES_PROXY_OPTION_STORAGE_KEY, 'mnm']]);
const localStorage = {getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
let confirmRestart = false;
const src = fs.readFileSync('apps/cosmic-cloud-gaming/app.mjs','utf8').replace(/^import .*;\n/gm,'');
vm.runInNewContext(src,{document,window,localStorage,HOME_URL,ROBLOX_URL,CLOUD_ROUTE_STORAGE_KEY,chooseRoute,NOTES_PROXY_OPTION_STORAGE_KEY,toProxyOptionUrl,confirm:()=>confirmRestart});
assert.equal(elements.route.value,'mnm');
assert.equal(elements['game-frame'].src,'','opening the Cosmic launcher makes no proxy request');
elements.home.click();
assert.equal(elements['game-frame'].src,toProxyOptionUrl('mnm',HOME_URL),'the full provider site opens only through the selected proxy');
assert.equal(elements.cover.hidden,false);
elements['show-game'].click();
assert.equal(elements.cover.hidden,true);
elements.roblox.click();
assert.equal(elements['game-frame'].src,toProxyOptionUrl('mnm',ROBLOX_URL));
elements.route.value='cosmic';elements.route.listeners.change();
assert.equal(saved.get(CLOUD_ROUTE_STORAGE_KEY),'cosmic');
assert.equal(saved.get(NOTES_PROXY_OPTION_STORAGE_KEY),'mnm');
assert.equal(elements['game-frame'].src,toProxyOptionUrl('mnm',ROBLOX_URL),'changing route must not interrupt a live session');
elements.restart.click();
assert.equal(elements['game-frame'].src,toProxyOptionUrl('mnm',ROBLOX_URL),'cancelling restart preserves the session');
confirmRestart = true; elements.restart.click();
assert.equal(elements['game-frame'].src,toProxyOptionUrl('cosmic',ROBLOX_URL));
elements.home.click(); assert.equal(elements['game-frame'].src,toProxyOptionUrl('cosmic',HOME_URL));
elements.focus.click(); assert.equal(elements['game-frame'].focused,true);
assert.ok(JSON.parse(fs.readFileSync('apps/apps.json','utf8')).some(app=>app.path==='cosmic-cloud-gaming/index.html'));
const markup=fs.readFileSync('apps/cosmic-cloud-gaming/index.html','utf8');
assert.ok(!markup.includes('A few things to know')&&!markup.includes('<footer>'),'bottom description removed');
assert.ok(!/nowgg\.fun|frogiesarcade/i.test(markup),'Cosmic shell does not display provider branding');
assert.ok(!markup.includes('Your streaming host'),'the rejected host UI stays removed');
assert.ok(!fs.existsSync('apps/cosmic-cloud-gaming/self-host.mjs')&&!fs.existsSync('docs/cosmic-cloud-gaming-self-host.md'));
console.log('Cloud Gaming tests passed: provider homepage, fixed destinations, proxy selection, session preservation and focus.');
