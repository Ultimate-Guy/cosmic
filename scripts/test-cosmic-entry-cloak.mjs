import assert from 'node:assert/strict';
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

assert.ok(lessons.includes('scripts/cosmic-entry-cloak.js?v=cosmic-entry-cloak-v4'),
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


const shellStart=entryCloak.indexOf('function shellHtml() {');
const shellEnd=entryCloak.indexOf('  function openCloaked(type) {',shellStart);
assert.ok(shellStart>=0&&shellEnd>shellStart,'the generated Entry shell builder remains extractable');
const buildShell=new Function('entryUrl',entryCloak.slice(shellStart,shellEnd)+'; return shellHtml;')(
  new URL('https://cosmic.example/pages/lessons/lessons.html?cosmicCloakShell=1')
);
const generatedShell=buildShell();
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
  createElement(tag){return {tagName:String(tag).toUpperCase(),id:'',rel:'',href:'',onerror:null,remove(){icons.delete(this.id);}};},
  head:{appendChild(icon){icons.set(icon.id,icon);}}
};
const parentWindow={addEventListener(type,handler){if(type==='message')messageHandler=handler;}};
let entryImageAtProbeStart='';
let entryImageOutcome='load';
class FakeImage{set src(value){this._src=value;entryImageAtProbeStart=parentDocument.getElementById('cosmic-entry-shell-cloak-icon')?.href||'';if(entryImageOutcome==='load')this.onload?.();else this.onerror?.();}}
vm.runInNewContext(parentScript,{window:parentWindow,document:parentDocument,Image:FakeImage});
assert.equal(typeof messageHandler,'function','the generated Entry shell installs its message listener');
assert.equal(typeof frameLoadHandler,'function','the Entry shell listens for the inner document load before requesting cloak state');
frameLoadHandler();
assert.equal(postedCloakRequests[0]?.message?.type,'cosmic-request-tab-cloak','a reopened Entry shell requests the saved title and icon');
assert.equal(postedCloakRequests[0]?.targetOrigin,'https://cosmic.example','the replay request only targets the trusted Cosmic origin');
messageHandler({source:{},origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Rejected'}});
assert.equal(parentDocument.title,'Cosmic','messages from another frame are ignored');
messageHandler({source:frame.contentWindow,origin:'https://untrusted.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Rejected'}});
assert.equal(parentDocument.title,'Cosmic','messages from another origin are ignored');
const iconUrl='https://ssl.gstatic.com/classroom/ic_product_classroom_32.png';
const fallbackIcon='data:image/svg+xml;charset=UTF-8,PHN2Zy8+';
messageHandler({source:frame.contentWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Home',icon:iconUrl,fallbackIcon}});
assert.equal(parentDocument.title,'Home','the Entry shell applies the selected outer-tab title');
const shellIcon=parentDocument.getElementById('cosmic-entry-shell-cloak-icon');
assert.ok(shellIcon,'the Entry shell creates an outer-tab favicon link');
assert.equal(entryImageAtProbeStart,fallbackIcon,'the Entry shell displays the local fallback before the remote image finishes loading');
assert.ok(shellIcon.href.startsWith(iconUrl+'?')&&shellIcon.href.includes('_cosmic_favicon='),
  'the Entry shell upgrades to the official icon after successful preload');
shellIcon.onerror();
assert.equal(shellIcon.href,fallbackIcon,'the Entry shell restores its local fallback if the browser rejects the remote icon');
entryImageOutcome='error';
messageHandler({source:frame.contentWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Home',icon:iconUrl,fallbackIcon}});
assert.equal(parentDocument.getElementById('cosmic-entry-shell-cloak-icon').href,fallbackIcon,
  'a failed remote preload keeps the local PNG favicon visible');
messageHandler({source:frame.contentWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:false}});
assert.equal(parentDocument.title,'Cosmic','selecting None restores the outer Cosmic title');
assert.equal(parentDocument.getElementById('cosmic-entry-shell-cloak-icon'),null,'selecting None removes the outer favicon override');
messageHandler({source:frame.contentWindow,origin:'https://cosmic.example',data:{type:'cosmic-dashboard'}});
assert.equal(frame.src,'https://cosmic.example/pages/lessons/lessons.html?cosmicCloakShell=1','the existing Dashboard handoff still works');

// Verify Auto Cloak still launches on any Cosmic page even if a stale cosmicCloakSessionV1
// or cosmicAutoCloakSkipSessionV1 survived a panic-key navigation in the same tab.
for (const startUrl of ['https://cosmic.example/', 'https://cosmic.example/cosmic-studio.html', 'https://cosmic.example/pages/lessons/lessons.html']) {
  const opened = [];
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
      const popupDoc = { open() {}, write() {}, close() {} };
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
    localStorage: { getItem: k => ls.get(k) ?? null, setItem: (k, v) => ls.set(k, String(v)) },
    sessionStorage: { getItem: k => sessMap.get(k) ?? null, setItem: (k, v) => sessMap.set(k, String(v)), removeItem: k => sessMap.delete(k) }
  });
  assert.equal(opened[0], 'about:blank', `Auto Cloak must launch about:blank on ${startUrl} even after stale panic session keys`);
  assert.equal(replacedWith, 'https://www.google.com', `Original tab must redirect after cloaking ${startUrl}`);
  assert.equal(sessMap.has('cosmicCloakSessionV1'), false, `Outer uncloaked tab must not retain cosmicCloakSessionV1 for ${startUrl}`);
}

console.log('Cosmic pre-Entry Auto Cloak order, real shell tab-bridge behavior, popup fallback, shell session, and game access regression tests passed.');
