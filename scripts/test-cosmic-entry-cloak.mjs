import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from "node:fs";
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const [entryCloak,lessons,commandCenter,gameShell,indexHtml,panicScript]=await Promise.all([
  read('./cosmic-entry-cloak.js'),
  read('../pages/lessons/lessons.html'),
  read('./cosmic-command-center.js'),
  read('../pages/lessons/game-shell.html'),
  read('../index.html'),
  read('./cosmic-panic.js')
]);

assert.ok(indexHtml.includes('scripts/cosmic-entry-cloak.js'),
  'Root Command Center (index.html) must load the pre-redirect Auto Cloak launcher');
assert.ok(indexHtml.indexOf('scripts/cosmic-entry-cloak.js')<indexHtml.indexOf('location.replace(entryUrl.href)'),
  'Root Auto Cloak must run before the unauthenticated Entry redirect');
assert.ok(panicScript.includes("sessionStorage.removeItem('cosmicCloakSessionV1')")&&
  panicScript.includes("sessionStorage.removeItem('cosmicAutoCloakSkipSessionV1')"),
  'Panic key navigation must clear session cloak flags so reopening Cosmic re-triggers Auto Cloak');

assert.ok(lessons.includes('scripts/cosmic-entry-cloak.js?v=cosmic-entry-cloak-v8'),
  'Games Entry must load the pre-Entry cloak launcher');
assert.ok(lessons.indexOf('scripts/cosmic-entry-cloak.js')<lessons.indexOf('scripts/cosmic-required-account.js'),
  'Auto Cloak launcher must run before the Cosmic account/Entry gate');

assert.ok(entryCloak.includes("const PREF_KEY = 'cosmicAutoCloakV3'")&&
  entryCloak.includes("const PROMPT_KEY = 'cosmicAutoCloakPromptV3'"),
  'the pre-Entry launcher must use the same saved Auto Cloak preference as Settings');
assert.ok(entryCloak.includes("if (enabled) {")&&
  entryCloak.includes("if (openCloaked(preference.type)) return;")&&
  entryCloak.includes("document.addEventListener('click', launchFromEntry, true)")&&
  entryCloak.includes("document.addEventListener('keydown', launchFromEntry, true)")&&
  entryCloak.includes("if (openCloaked(preference.type))"),
  'Auto Cloak attempts to launch immediately and retries on Entry interaction if blocked');
assert.ok(entryCloak.includes("event.target?.closest?.('#password-gate')")&&
  entryCloak.includes("event.target?.id === 'pass-field'")&&
  !entryCloak.includes("button[onclick*=\"checkPass\"]"),
  'the first Entry interaction launches the saved cloak before password submission');
assert.ok(entryCloak.includes("document.getElementById('pass-field')?.focus()"),
  'the cloaked Entry screen focuses the password field for typing');
assert.ok(entryCloak.includes('if (panel)')&&entryCloak.includes('cosmic-auto-cloak-status'),
  'popup blocking leaves normal Cosmic Entry usable and displays an inline status');
assert.ok(entryCloak.includes("entryUrl.searchParams.set('cosmicCloakShell', '1')")&&
  entryCloak.includes("frame.src=target"),
  'the cloaked window must load the Cosmic Entry page before the user enters credentials');
assert.ok(entryCloak.includes("sessionStorage.setItem(CLOAK_SESSION_KEY, '1')")&&
  entryCloak.includes("params.get('cosmicCloakShell') === '1'"),
  'the cloaked Entry tab must be marked so a later Command Center cannot launch a second cloak');
assert.ok(entryCloak.includes("panel.querySelectorAll('[data-cloak]')")&&
  entryCloak.includes("button.addEventListener('click', () => openCloaked"),
  'the new-window launch must happen directly from a real user click, avoiding a popup-test window that consumes activation');
assert.ok(entryCloak.includes("window.open('about:blank', '_blank')")&&
  entryCloak.includes("window.open(blobUrl, '_blank')"),
  'both About:Blank and Blob cloak launch modes remain available');
assert.ok(entryCloak.includes("data-continue")&&
  entryCloak.includes("Continue without cloaking")&&
  entryCloak.includes("sessionStorage.setItem(SKIP_SESSION_KEY, '1')"),
  'users can continue normally when a browser blocks popups or they do not want to cloak');
assert.ok(entryCloak.includes("if (error) {")&&
  entryCloak.includes('Your browser blocked the new window'),
  'popup blocking must show a recoverable message instead of trapping the user');

assert.ok(commandCenter.includes("sessionStorage.getItem('cosmicCloakSessionV1')==='1'"),
  'Command Center recognizes the cloak session created before Entry');
const boot=commandCenter.slice(commandCenter.lastIndexOf('async function boot()'));
assert.ok(boot.includes("const savedAutoCloak=autoCloakPreference()")&&
  boot.includes("!isCloakShell()&&savedAutoCloak?.enabled")&&
  boot.includes("autoCloak(savedAutoCloak.type)"),
  'Command Center attempts the saved cloak immediately on startup, but never inside a cloak shell');
assert.ok(commandCenter.includes("launchCloakShell(type,true,true)"),
  'a manually selected cloak from an explicit user click must preserve popup activation');

assert.ok(gameShell.includes("entryAccessGranted=sessionStorage.getItem('cosmicGamesAccessGrantedV1')==='1'")&&
  !gameShell.includes("cloudAccount=JSON.parse(localStorage.getItem('cosmicCloudAccountV1')||'null')"),
  'game iframe startup must use the existing Entry access grant without an extra Cloud-token gate');


const iconSnapshot=entryCloak.match(/window\.CosmicShellIcons = Object\.freeze\(\{([\s\S]+?)\}\);/)?.[1];
assert.ok(iconSnapshot,'the synchronous shell snapshot is available before popup launch');
const iconNames=readdirSync('imgs/tab-icons').filter(name=>name.endsWith('.png'));
for(const name of ['default',...iconNames.map(name=>name.slice(0,-4))]){
  const [,base64]=iconSnapshot.match(new RegExp(`\\b${name}:'data:image/x-icon;base64,([^']+)'`))||[];
  assert.ok(base64, 'missing embedded icon: '+name);
  const ico=Buffer.from(base64,'base64');
  if(name==='default'){assert.deepEqual(ico,readFileSync('favicon.ico'));continue;}
  assert.equal(ico.readUInt32LE(0),0x00010000);
  assert.equal(ico.readUInt16LE(4),1);
  assert.equal(ico.readUInt32LE(18),22);
  assert.deepEqual(ico.subarray(22),readFileSync(`imgs/tab-icons/${name}.png`));
}

const shellStart=entryCloak.indexOf('function shellHtml() {');
const shellEnd=entryCloak.indexOf('  function openCloaked(type) {',shellStart);
assert.ok(shellStart>=0&&shellEnd>shellStart,'the generated Entry shell builder remains extractable');
const buildShell=new Function('entryUrl','localStorage','window',entryCloak.slice(shellStart,shellEnd)+'; return shellHtml;')(
  new URL('https://cosmic.example/pages/lessons/lessons.html?cosmicCloakShell=1'),{getItem:()=> 'classroom'},{CosmicShellIcons:{classroom:'data:image/x-icon;base64,Y2xhc3M=',drive:'data:image/x-icon;base64,ZHJpdmU=',default:'data:image/x-icon;base64,ZGVmYXVsdA=='}}
);
const generatedShell=buildShell();
assert.match(generatedShell,/<head>.*rel="shortcut icon" type="image\/x-icon" href="data:image\/x-icon;base64,Y2xhc3M=".*<\/head>/s);
const scriptStart=generatedShell.indexOf('<script>');
const scriptEnd=generatedShell.indexOf('</script>',scriptStart);
assert.ok(scriptStart>=0&&scriptEnd>scriptStart,'the generated Entry shell contains an executable message listener');
const parentScript=generatedShell.slice(scriptStart+8,scriptEnd);
assert.ok(parentScript.includes('cosmic-tab-cloak')&&parentScript.includes('event.source!==frame.contentWindow')&&parentScript.includes('event.origin!==trustedOrigin'),
  'the Entry shell accepts cloak updates only from its own same-origin iframe');
assert.ok(parentScript.includes('cosmic-request-tab-cloak')&&parentScript.includes('frame.addEventListener("load"')&&parentScript.includes('frame.src=target'),
  'the Entry shell asks its loaded iframe to replay the saved title and favicon');

let messageHandler=null;
let frameLoadHandler=null;const postedCloakRequests=[];
const frame={contentWindow:{postMessage(message,targetOrigin){postedCloakRequests.push({message,targetOrigin});}},src:'',addEventListener(type,handler){if(type==='load')frameLoadHandler=handler;}};
const icons=new Map();
const parentDocument={
  title:'Cosmic',
  getElementById(id){return id==='cosmic-entry-frame'?frame:(icons.get(id)||null);},
  createElement(tag){return {tagName:String(tag).toUpperCase(),id:'',rel:'',href:'',dataset:{},onerror:null,removeAttribute(key){delete this[key];},remove(){icons.delete(this.id);}};},
  head:{appendChild(icon){icons.set(icon.id,icon);}}
};
const parentWindow={addEventListener(type,handler){if(type==='message')messageHandler=handler;}};
vm.runInNewContext(parentScript,{window:parentWindow,document:parentDocument});
assert.equal(typeof messageHandler,'function','the generated Entry shell installs its message listener');
assert.equal(typeof frameLoadHandler,'function','the Entry shell listens for the inner document load before requesting cloak state');
frameLoadHandler();
assert.equal(postedCloakRequests[0]?.message?.type,'cosmic-request-tab-cloak','a reopened Entry shell requests the saved title and icon');
assert.equal(postedCloakRequests[0]?.targetOrigin,'https://cosmic.example','the replay request only targets the trusted Cosmic origin');
messageHandler({source:{},origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Rejected'}});
assert.equal(parentDocument.title,'Cosmic','messages from another frame are ignored');
messageHandler({source:frame.contentWindow,origin:'https://untrusted.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Rejected'}});
assert.equal(parentDocument.title,'Cosmic','messages from another origin are ignored');
const iconUrl='https://cosmic.example/imgs/tab-icons/classroom.png';
const fallbackIcon='data:image/svg+xml;charset=UTF-8,PHN2Zy8+';
messageHandler({source:frame.contentWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Home',icon:iconUrl,fallbackIcon}});
assert.equal(parentDocument.title,'Home','the Entry shell applies the selected outer-tab title');
const shellIcon=parentDocument.getElementById('cosmic-entry-shell-cloak-icon');
assert.ok(shellIcon,'the Entry shell creates an outer-tab favicon link');
assert.equal(shellIcon.rel,'shortcut icon');
assert.equal(shellIcon.href,'data:image/x-icon;base64,Y2xhc3M=');
const staleError=shellIcon.onerror;
messageHandler({source:frame.contentWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Drive',icon:iconUrl.replace('classroom','drive'),fallbackIcon}});
staleError();
assert.equal(parentDocument.getElementById('cosmic-entry-shell-cloak-icon').href,'data:image/x-icon;base64,ZHJpdmU=');
messageHandler({source:frame.contentWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:false}});
assert.equal(parentDocument.title,'Cosmic','selecting None restores the outer Cosmic title');
assert.equal(parentDocument.getElementById('cosmic-entry-shell-cloak-icon').href,'data:image/x-icon;base64,ZGVmYXVsdA==');
messageHandler({source:frame.contentWindow,origin:'https://cosmic.example',data:{type:'cosmic-dashboard'}});
assert.equal(frame.src,'https://cosmic.example/pages/lessons/lessons.html?cosmicCloakShell=1','the existing Dashboard handoff still works');

// Verify Auto Cloak still launches on any Cosmic page even if a stale cosmicCloakSessionV1
// or cosmicAutoCloakSkipSessionV1 survived a panic-key navigation in the same tab.
for (const startUrl of ['https://cosmic.example/', 'https://cosmic.example/cosmic-studio.html', 'https://cosmic.example/pages/lessons/lessons.html']) {
  const opened = [];
  const mounted = [];
  const popupDoc = {
    head: { replaceChildren(...nodes) { mounted.push(['head', ...nodes]); } },
    body: { replaceChildren(...nodes) { mounted.push(['body', ...nodes]); }, appendChild(node) { mounted.push(['script', node.textContent]); } },
    importNode(node) { return node; },
    createElement() { return {}; },
    getElementById() { return {}; }
  };
  class ShellParser {
    parseFromString(html) {
      assert.match(html, /id="cosmic-entry-frame"/);
      return {
        head: {childNodes: ['icon']}, body: {childNodes: ['frame']},
        querySelectorAll: () => [{textContent: 'bridge', remove() {}}, {textContent: 'loader', remove() {}}]
      };
    }
  }
  let replacedWith = '';
  const sessMap = new Map([['cosmicCloakSessionV1', '1'], ['cosmicAutoCloakSkipSessionV1', '1']]);
  const loc = {
    href: startUrl,
    pathname: new URL(startUrl).pathname,
    search: '',
    replace(u) { replacedWith = u; }
  };
  const win = {
    location: loc,
    document: null,
    open(url) {
      opened.push(url);
      return { document: popupDoc };
    },
    addEventListener() {}
  };
  win.self = win;
  win.top = win;
  win.window = win;
  const doc = {
    getElementById: () => null,
    addEventListener() {},
    createElement: () => ({ style: {}, setAttribute() {}, querySelectorAll: () => [], querySelector: () => null })
  };
  win.document = doc;
  const ls = new Map([
    ['cosmicAutoCloakV3', JSON.stringify({ enabled: true, type: 'blank' })],
    ['cosmicAutoCloakPromptV3', 'true']
  ]);
  vm.runInNewContext(entryCloak, {
    window: win,
    document: doc,
    location: loc,
    URL,
    URLSearchParams,
    Blob,
    DOMParser: ShellParser,
    localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)) },
    sessionStorage: { getItem: k => sessMap.get(k) ?? null, setItem: (k, v) => sessMap.set(k, String(v)), removeItem: k => sessMap.delete(k) }
  });
  assert.deepEqual(mounted, [['head','icon'],['body','frame'],['script','bridge'],['script','loader']], 'mount shell in the live document before executing its scripts');
  assert.equal(opened[0], 'about:blank', `Auto Cloak must launch about:blank on ${startUrl} even after stale panic session keys`);
  assert.equal(replacedWith, 'https://www.google.com', `Original tab must redirect after cloaking ${startUrl}`);
  assert.equal(sessMap.has('cosmicCloakSessionV1'), false, `Outer uncloaked tab must not retain cosmicCloakSessionV1 for ${startUrl}`);
}

// Verify Auto Cloak waits for the popup shell's ready handshake before navigating
// the opener away (preventing premature blob: URL revocation and about:blank races),
// while index.html and cosmic-required-account.js yield when Auto Cloak launched.
for (const [mode,closePermitted,ready] of [
  ['blank',true,true], ['blank',false,true], ['blank',true,false],
  ['blob',true,true], ['blob',false,true], ['blob',true,false]
]) {
  let closeAttempts=0;
  const timers = new Map();
  let nextTimerId = 1;
  const messageListeners = [];
  let replacedWith = '';
  let popupWindow = null;
  const loc = {
    href: 'https://cosmic.example/',
    origin: 'https://cosmic.example',
    pathname: '/',
    search: '',
    replace(u) { replacedWith = u; }
  };
  const win = {
    location: loc,
    document: null,
    open(url) {
      popupWindow = {
        closed: false,
        url,
        document: {
          head: {replaceChildren() {}},
          body: {replaceChildren() {}, appendChild() {}},
          getElementById: id => (id === 'cosmic-entry-frame' ? {} : null)
        }
      };
      return popupWindow;
    },
    addEventListener(type, fn) {
      if (type === 'message') messageListeners.push(fn);
    },
    removeEventListener(type, fn) {
      if (type !== 'message') return;
      const idx = messageListeners.indexOf(fn);
      if (idx >= 0) messageListeners.splice(idx, 1);
    }
  };
  win.close = () => { closeAttempts++; if(closePermitted)win.closed=true; };
  win.self = win;
  win.top = win;
  win.window = win;
  const doc = {
    getElementById: () => null,
    addEventListener() {},
    createElement: () => ({ style: {}, setAttribute() {}, querySelectorAll: () => [], querySelector: () => null })
  };
  win.document = doc;
  const ls = new Map([
    ['cosmicAutoCloakV3', JSON.stringify({ enabled: true, type: mode })],
    ['cosmicAutoCloakPromptV3', 'true']
  ]);
  const sess = new Map();
  vm.runInNewContext(entryCloak, {
    window: win,
    document: doc,
    location: loc,
    URL,
    URLSearchParams,
    Blob,
    DOMParser: class {
      parseFromString() {
        return {head:{childNodes:[]},body:{childNodes:[]},querySelectorAll:()=>[]};
      }
    },
    setTimeout(fn, ms) {
      const id = nextTimerId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    setInterval() { return 999; },
    clearInterval() {},
    localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)) },
    sessionStorage: { getItem: k => sess.get(k) ?? null, setItem: (k, v) => sess.set(k, String(v)), removeItem: k => sess.delete(k) }
  });
  assert.equal(win.__COSMIC_ENTRY_CLOAK_LAUNCHED__, true, 'Auto Cloak must mark __COSMIC_ENTRY_CLOAK_LAUNCHED__ on launch');
  assert.equal(closeAttempts,0,'Do not close the tab before the ready handshake');
  assert.equal(replacedWith, '', 'Opener must NOT unload immediately at 0ms before the blob popup signals shell readiness');
  assert.ok(messageListeners.length > 0, 'Opener must listen for cosmic-cloak-shell-ready from the popup');
  const deadline=[...timers.values()].find(timer=>timer.ms===(mode==='blob'?600:350));
  assert.ok(deadline,'Give the cold launch time to finish while keeping a bounded fallback');
  if (!ready) {
    deadline.fn();
    assert.equal(closeAttempts,0,'Timeout alone must not close the original tab');
    assert.equal(replacedWith,'https://www.google.com');
    continue;
  }
  for (const listener of [...messageListeners]) {
    const data={type:'cosmic-cloak-shell-ready'};
    listener({source:{},origin:'https://cosmic.example',data});
    listener({source:popupWindow,origin:'https://wrong.example',data});
    assert.equal(closeAttempts,0,'Untrusted messages must not close the opener');
    assert.equal(replacedWith,'','Untrusted messages must not redirect the opener');
    listener({source:popupWindow,origin:'https://cosmic.example',data});
  }
  assert.equal(closeAttempts,1,'Try to close only the original script-closable tab');
  assert.equal(replacedWith,closePermitted?'':'https://www.google.com','Redirect immediately if the browser kept the original tab open');
  assert.ok(![...timers.values()].includes(deadline),'Ready must cancel the fallback timer');
}

assert.ok(indexHtml.includes('if (window.__COSMIC_ENTRY_CLOAK_LAUNCHED__) return;'),
  'index.html must not redirect the opener away while Auto Cloak is completing its popup handshake');
assert.ok(indexHtml.includes('background:#050b11'),
  'index.html must paint a dark Cosmic background immediately instead of flashing a white screen');
const requiredAccount = await read('./cosmic-required-account.js');
assert.ok(requiredAccount.includes('if (window.__COSMIC_ENTRY_CLOAK_LAUNCHED__) return;'),
  'cosmic-required-account.js must not hijack the opener tab with sendToEntry while Auto Cloak is launching');
assert.ok(generatedShell.includes('cosmic-cloak-shell-ready'),
  'Entry cloak shell HTML must send cosmic-cloak-shell-ready to its opener');
assert.ok(generatedShell.includes('setTimeout(notifyOpenerReady,0)') && generatedShell.includes('bootShellScripts();'),
  'Entry cloak shell HTML must boot scripts immediately and schedule fast next-tick opener redirect');
assert.ok(!generatedShell.includes('setTimeout(bootShellScripts,25)') && !generatedShell.includes('setTimeout(notifyOpenerReady,1600)'),
  'Entry cloak shell HTML must not reintroduce 25ms/1600ms redirect stalls');
const ccJs = await read('./cosmic-command-center.js');
assert.ok(ccJs.includes('setTimeout(notifyOpenerReady,0)') && !ccJs.includes('setTimeout(notifyOpenerReady,1400)'),
  'Command Center cloak shell must use fast next-tick opener redirect');

console.log('Cosmic pre-Entry Auto Cloak order, real shell tab-bridge behavior, popup fallback, shell session, and game access regression tests passed.');
