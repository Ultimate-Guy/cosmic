import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source=await readFile(new URL('./cosmic-global-state.js',import.meta.url),'utf8');
const settingsHtml=await readFile(new URL('../settings/settings.html',import.meta.url),'utf8');
const settingsJs=await readFile(new URL('../settings/settings.js',import.meta.url),'utf8');

class Element {
  constructor(tagName){
    this.tagName=tagName.toUpperCase();
    this.children=[];
    this.attributes={};
    this.style={};
    this.listeners={};
    this.classNames=new Set();
    this.classList={
      add:name=>this.classNames.add(name),
      remove:name=>this.classNames.delete(name),
      contains:name=>this.classNames.has(name)
    };
  }
  append(...elements){elements.forEach(element=>this.appendChild(element));}
  appendChild(element){element.parentNode=this;this.children.push(element);return element;}
  addEventListener(type,listener){(this.listeners[type]??=[]).push(listener);}
  setAttribute(name,value){this.attributes[name]=String(value);}
  focus(){document.activeElement=this;}
  remove(){if(!this.parentNode)return;this.parentNode.children=this.parentNode.children.filter(child=>child!==this);this.parentNode=null;}
  get isConnected(){return !!this.parentNode;}
}

const documentListeners={};
const windowListeners={};
const storage=new Map();
const document={
  visibilityState:'visible',
  activeElement:null,
  listeners:documentListeners,
  addEventListener(type,listener){(documentListeners[type]??=[]).push(listener);},
  createElement:tag=>new Element(tag),
  getElementById:()=>null,
  head:new Element('head'),
  documentElement:new Element('html'),
  body:new Element('body')
};
const appState=new Element('main');
document.body.appendChild(appState);
appState.focus();
const localStorage={
  getItem:key=>storage.has(key)?storage.get(key):null,
  setItem:(key,value)=>storage.set(key,String(value))
};
const window={
  listeners:windowListeners,
  addEventListener(type,listener){(windowListeners[type]??=[]).push(listener);},
  setInterval:()=>1,
  matchMedia:()=>({matches:true})
};
const sandbox={
  window,document,localStorage,
  location:{hostname:'cosmic.example',origin:'https://cosmic.example'},
  fetch:async()=>({ok:false}),
  requestAnimationFrame:callback=>callback(),
  setTimeout,
  clearTimeout,
  URL,Date,Number,Math,String,JSON
};
vm.runInNewContext(source,sandbox);
vm.runInNewContext(source,sandbox);

const privacy=window.CosmicPrivacyCover;
assert.ok(privacy,'Shared Cosmic pages expose the privacy-cover controls');
assert.equal(privacy.isEnabled(),false,'Auto Privacy Cover defaults to off');
assert.equal(documentListeners.visibilitychange.length,1,'Duplicate script loading does not add another visibility listener');

const onVisibilityChange=()=>documentListeners.visibilitychange[0]();
document.visibilityState='hidden';
onVisibilityChange();
assert.equal(privacy.isActive(),false,'The cover does not activate while the setting is disabled');

privacy.setEnabled(true);
assert.equal(privacy.isEnabled(),true,'Auto Privacy Cover can be enabled in the existing local settings store');
onVisibilityChange();
assert.equal(privacy.isActive(),true,'The cover activates when the enabled Cosmic page becomes hidden');
assert.ok(document.body.children.includes(appState),'Activating the cover preserves the app page underneath');
const cover=document.body.children.find(element=>element.id==='cosmic-privacy-cover');
assert.ok(cover,'The cover is rendered in the current page');
assert.equal(cover.attributes['aria-modal'],'true','The cover is exposed as a modal to assistive technology');
assert.ok(cover.children[0].children.some(element=>element.textContent.includes('does not hide network activity')),'The cover clearly explains its privacy limits');
let tabPrevented=false;
cover.listeners.keydown[0]({key:'Tab',preventDefault(){tabPrevented=true;}});
assert.ok(tabPrevented&&document.activeElement===cover.children[0].children.at(-1),'Keyboard focus stays on the reveal control while covered');

document.visibilityState='visible';
onVisibilityChange();
assert.equal(privacy.isActive(),true,'Returning to the page does not automatically reveal the content');
cover.children[0].children.at(-1).listeners.click[0]();
await new Promise(resolve=>setTimeout(resolve,0));
assert.equal(privacy.isActive(),false,'The user can explicitly reveal the page');
assert.equal(cover.hidden,true,'The cover is dismissed after reveal');
assert.ok(document.body.children.includes(appState),'Revealing the page preserves the original app state');
assert.equal(document.activeElement,appState,'Revealing restores the previous focus when possible');

privacy.setEnabled(false);
document.visibilityState='hidden';
onVisibilityChange();
assert.equal(privacy.isActive(),false,'Auto Privacy Cover can be disabled');
privacy.activate();
assert.equal(privacy.isActive(),true,'Manual activation works even with automatic mode disabled');
cover.children[0].children.at(-1).listeners.click[0]();
await new Promise(resolve=>setTimeout(resolve,0));

assert.ok(settingsHtml.includes('id="privacyCoverToggle"')&&settingsHtml.includes('id="activatePrivacyCoverBtn"'),'Cosmic Settings provides an automatic toggle and manual action');
assert.ok(settingsJs.includes('CosmicPrivacyCover.setEnabled(privacyCoverToggle.checked)')&&settingsJs.includes('CosmicPrivacyCover.activate()'),'Cosmic Settings controls the shared privacy-cover implementation');
assert.ok(source.includes('@media(prefers-reduced-motion:reduce)'),'The privacy-cover transition respects reduced-motion preferences');



// Returning from a game is an intentional navigation, not a privacy-cover
// trigger. Verify both the API and the real Home-button ordering in the shell.
const gameShell=await readFile(new URL('../pages/lessons/game-shell.html',import.meta.url),'utf8');
const homeStart=gameShell.indexOf("homeButton.addEventListener('click',function(){");
const homeEnd=gameShell.indexOf('});',homeStart);
const homeClick=homeStart>=0&&homeEnd>homeStart?gameShell.slice(homeStart,homeEnd):'';
assert.ok(homeClick.includes('window.CosmicPrivacyCover?.prepareForNavigation?.()')&&
  homeClick.indexOf('window.CosmicPrivacyCover?.prepareForNavigation?.()')<homeClick.indexOf('location.assign(home)'),
  'the game Home action marks its intentional navigation before leaving the shell');
assert.equal(typeof privacy.prepareForNavigation,'function','the shared privacy-cover API exposes a navigation handoff');
assert.equal(windowListeners.beforeunload.length,1,'the cover recognizes document unload navigation');
assert.equal(windowListeners.pagehide.length,1,'the cover recognizes pagehide navigation');

document.visibilityState='visible';
privacy.setEnabled(true);
privacy.prepareForNavigation();
document.visibilityState='hidden';
onVisibilityChange();
assert.equal(privacy.isActive(),false,'the privacy cover stays inactive during an intentional game Home navigation');
windowListeners.pageshow[0]({});
document.visibilityState='hidden';
onVisibilityChange();
assert.equal(privacy.isActive(),true,'the cover still activates normally after a page is restored');
cover.children[0].children.at(-1).listeners.click[0]();
await new Promise(resolve=>setTimeout(resolve,0));

console.log('Cosmic Auto Privacy Cover and game Home navigation regression tests passed.');
