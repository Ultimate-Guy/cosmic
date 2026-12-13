import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code=fs.readFileSync(new URL('./cosmic-quick-exit.js',import.meta.url),'utf8');
const preferences=new Map([['cosmic-panic-key','F8'],['cosmic-panic-url','https://example.com/exit']]);
const redirects=[];
const handlers=[];
const window={top:{location:{assign:url=>redirects.push(url)}},addEventListener:(type,handler,capture)=>{assert.equal(type,'keydown');assert.equal(capture,true);handlers.push(handler);}};
const realm={window,URL,localStorage:{getItem:key=>preferences.get(key)}};
vm.runInNewContext(code,realm);vm.runInNewContext(code,realm);
assert.equal(handlers.length,1);
function press(key,overrides={}) {
  let cancelled=false;
  const event={key,target:{},preventDefault(){cancelled=true;},stopImmediatePropagation(){},...overrides};
  handlers[0](event);
  return cancelled;
}
assert.equal(press('F7'),false);
assert.equal(press('F8',{repeat:true}),false);
assert.equal(press('F8',{isComposing:true}),false);
assert.equal(press('F8',{target:{isContentEditable:true}}),false);
assert.equal(press('F8',{composedPath:()=>[{closest:()=>({})}]}),false);
preferences.set('cosmic-panic-mode','decoy');
assert.equal(press('F8'),false);
preferences.set('cosmic-panic-mode','redirect');
preferences.set('cosmic-panic-url','javascript:void(0)');
assert.equal(press('F8'),false);
preferences.set('cosmic-panic-url','https://example.com/exit');
window.CosmicPanic={};assert.equal(press('F8'),false);delete window.CosmicPanic;
assert.equal(press('F8'),true);
assert.deepEqual(redirects,['https://example.com/exit']);
console.log('Quick-exit shortcut: exactly one listener, no typed-field interception, safe navigation, and existing panic handler compatibility.');
