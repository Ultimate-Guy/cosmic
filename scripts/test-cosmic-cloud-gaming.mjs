import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {GAMES, ROUTES, chooseRoute, gameTarget, PROVIDER_ORIGIN} from '../apps/cosmic-cloud-gaming/catalog.mjs';
import {SELF_HOSTED_STREAM_URL, selfHostedTarget} from '../apps/cosmic-cloud-gaming/self-host.mjs';
import {toProxyOptionUrl, decodeToken, NOTES_PROXY_OPTION_STORAGE_KEY} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';
assert.equal(new Set(GAMES.map(g=>g.id)).size,GAMES.length);
assert.ok(GAMES.length>=10);
for (const game of GAMES) {
  const target=gameTarget(game.id);
  assert.equal(new URL(target).origin,PROVIDER_ORIGIN);
  for (const route of ROUTES) {
    const u=new URL(toProxyOptionUrl(route,target));
    assert.notEqual(u.origin,PROVIDER_ORIGIN,'no direct fallback');
    const token=u.pathname.match(/\/p\/([^/]+)\//)?.[1];
    assert.ok(token); assert.equal(decodeToken(token),target);
  }
}
assert.equal(gameTarget('../outside'),null);
assert.equal(SELF_HOSTED_STREAM_URL,'','a streaming host is opt-in, not a fake default');
assert.equal(selfHostedTarget('https://stream.example.test/session/'),'https://stream.example.test/session/');
for(const value of ['','http://host.test','javascript:alert(1)','https://u:p@host.test/','https://host.test/?token=secret','https://host.test/#secret']) assert.equal(selfHostedTarget(value),null);
assert.equal(chooseRoute('angelfern'),'futurniture','fixed-destination routes cannot be used');
class Element {
  constructor(){this.children=[];this.listeners={};this.hidden=false;this.value='';this.className='';this.textContent='';this.src='';this.title='';this.classList={add(){},remove(){}};}
  addEventListener(name,fn){this.listeners[name]=fn;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  focus(){this.focused=true;}
  click(){this.listeners.click?.();}
}
const names=['games-grid','search','game-frame','player','route','player-name','empty','featured-play','close','focus','fullscreen','self-host-play','self-host-status','player-notice'];
const elements=Object.fromEntries(names.map(n=>[n,new Element()]));
const saved=new Map([[NOTES_PROXY_OPTION_STORAGE_KEY,'mnm']]);
const document={getElementById:id=>elements[id],createElement:()=>new Element(),body:new Element()};
const localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
const src=fs.readFileSync('apps/cosmic-cloud-gaming/app.mjs','utf8').replace(/^import .*;\n/gm,'');
vm.runInNewContext(src,{document,localStorage,GAMES,ROUTES,chooseRoute,gameTarget,NOTES_PROXY_OPTION_STORAGE_KEY,toProxyOptionUrl,SELF_HOSTED_STREAM_URL,selfHostedTarget});
assert.equal(elements.route.value,'mnm');
assert.equal(elements['self-host-play'].listeners.click,undefined,'unconfigured host cannot launch');
assert.equal(elements['games-grid'].children.length,GAMES.length);
elements.search.value='minecraft';elements.search.listeners.input();
assert.equal(elements['games-grid'].children.length,1);
elements['games-grid'].children[0].click();
assert.equal(elements.player.hidden,false); assert.equal(elements['player-name'].textContent,'Minecraft Trial');
assert.equal(elements['game-frame'].src,toProxyOptionUrl('mnm',gameTarget('minecraft')));
elements.focus.click();assert.equal(elements['game-frame'].focused,true);
elements.close.click();assert.equal(elements.player.hidden,true);assert.equal(elements['game-frame'].src,'about:blank');
elements.search.value='not a game';elements.search.listeners.input();assert.equal(elements.empty.hidden,false);
assert.ok(fs.readFileSync('apps/app.html','utf8').includes('allow="fullscreen; autoplay; gamepad;'));
assert.ok(JSON.parse(fs.readFileSync('apps/apps.json','utf8')).some(app=>app.path==='cosmic-cloud-gaming/index.html'));
console.log('Cloud gaming launcher tests passed: catalog, fixed targets, proxy routing, search, launch, close and focus.');
