import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {GAMES, ROUTES, CLOUD_ROUTE_STORAGE_KEY, chooseRoute, gameTarget, PROVIDER_ORIGIN} from '../apps/cosmic-cloud-gaming/catalog.mjs';
import {toProxyOptionUrl, decodeToken, NOTES_PROXY_OPTION_STORAGE_KEY} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';
assert.equal(new Set(GAMES.map(g=>g.id)).size,GAMES.length);
assert.ok(GAMES.length>=10);
for (const game of GAMES) {
  const target=gameTarget(game.id);
  assert.equal(new URL(target).origin,PROVIDER_ORIGIN);
  for (const route of ROUTES.filter(route => route !== 'direct')) {
    const u=new URL(toProxyOptionUrl(route,target));
    assert.notEqual(u.origin,PROVIDER_ORIGIN,'no direct fallback');
    const token=u.pathname.match(/\/p\/([^/]+)\//)?.[1];
    assert.ok(token); assert.equal(decodeToken(token),target);
  }
}
assert.equal(gameTarget('../outside'),null);
assert.equal(chooseRoute('angelfern'),'futurniture','fixed-destination routes cannot be used');
class Element {
  constructor(){this.children=[];this.listeners={};this.hidden=false;this.value='';this.className='';this.textContent='';this.src='';this.title='';this.classList={add(){},remove(){}};}
  addEventListener(name,fn){this.listeners[name]=fn;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  focus(){this.focused=true;}
  click(){this.listeners.click?.();}
}
const names=['games-grid','search','game-frame','player','route','player-name','empty','featured-play','close','focus','fullscreen','player-notice'];
const elements=Object.fromEntries(names.map(n=>[n,new Element()]));
const saved=new Map([[NOTES_PROXY_OPTION_STORAGE_KEY,'mnm']]);
const document={getElementById:id=>elements[id],createElement:()=>new Element(),body:new Element()};
const localStorage={getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v)};
const src=fs.readFileSync('apps/cosmic-cloud-gaming/app.mjs','utf8').replace(/^import .*;\n/gm,'');
vm.runInNewContext(src,{document,localStorage,GAMES,ROUTES,chooseRoute,gameTarget,CLOUD_ROUTE_STORAGE_KEY,NOTES_PROXY_OPTION_STORAGE_KEY,toProxyOptionUrl});
assert.equal(elements.route.value,'mnm');
assert.equal(elements['games-grid'].children.length,GAMES.length);
elements.search.value='minecraft';elements.search.listeners.input();
assert.equal(elements['games-grid'].children.length,1);
elements['games-grid'].children[0].click();
assert.equal(elements.player.hidden,false); assert.equal(elements['player-name'].textContent,'Minecraft Trial');
assert.equal(elements['game-frame'].src,toProxyOptionUrl('mnm',gameTarget('minecraft')));
elements.focus.click();assert.equal(elements['game-frame'].focused,true);
elements.close.click();
elements.route.value='direct'; elements.route.listeners.change();
assert.equal(saved.get(CLOUD_ROUTE_STORAGE_KEY),'direct');
assert.equal(saved.get(NOTES_PROXY_OPTION_STORAGE_KEY),'mnm','Cloud Gaming must not alter the shared proxy preference');
elements['featured-play'].click();
assert.equal(elements['game-frame'].src,gameTarget('roblox'),'direct route uses the fixed nowgg.fun destination');
elements.close.click();assert.equal(elements.player.hidden,true);assert.equal(elements['game-frame'].src,'about:blank');
elements.search.value='not a game';elements.search.listeners.input();assert.equal(elements.empty.hidden,false);
assert.ok(fs.readFileSync('apps/app.html','utf8').includes('allow="fullscreen; autoplay; gamepad;'));
assert.ok(JSON.parse(fs.readFileSync('apps/apps.json','utf8')).some(app=>app.path==='cosmic-cloud-gaming/index.html'));
const cloudMarkup=fs.readFileSync('apps/cosmic-cloud-gaming/index.html','utf8');
assert.ok(!cloudMarkup.includes('Your streaming host')&&!cloudMarkup.includes('self-host-play'),'the rejected host UI stays removed');
assert.ok(!fs.existsSync('apps/cosmic-cloud-gaming/self-host.mjs')&&!fs.existsSync('docs/cosmic-cloud-gaming-self-host.md'),'the rejected self-host implementation and guide stay removed');
console.log('Cloud gaming launcher tests passed: catalog, fixed targets, proxy routing, search, launch, close and focus.');
