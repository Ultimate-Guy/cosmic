import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const shell = fs.readFileSync('scripts/cosmic-command-center.js', 'utf8');
const engine = fs.readFileSync('settings/settings-engine.js', 'utf8');
const settingsUi = fs.readFileSync('settings/settings.js', 'utf8');
const settingsPage = fs.readFileSync('settings/settings.html', 'utf8');

const shellStart = shell.indexOf('function cloakShellHtml(');
const shellEnd = shell.indexOf('function redirectAfterShellReady(', shellStart);
assert.ok(shellStart >= 0 && shellEnd > shellStart, 'Auto Cloak shell builder remains extractable');
const shellBridge = shell.slice(shellStart, shellEnd);
assert.ok(shellBridge.includes('cosmic-tab-cloak'), 'the outer Auto Cloak tab accepts Tab Cloak updates');
assert.ok(shellBridge.includes('e.source!==frame.contentWindow') && shellBridge.includes('e.origin!==trustedOrigin'),
  'the shell accepts tab updates only from its own Cosmic iframe');
assert.ok(shellBridge.includes('document.title=enabled&&typeof data.title==="string"?data.title.slice(0,120):"Cosmic"'),
  'the outer browser tab receives the selected title and restores Cosmic on None');
assert.ok(shellBridge.includes('cosmic-shell-cloak-icon') && shellBridge.includes('icon.href=candidate'),
  'the outer browser tab receives the selected favicon');
assert.ok(shellBridge.includes('data.fallbackIcon'), 'the outer favicon has a fallback when an external icon cannot load');
assert.ok(shellBridge.includes('cosmic-request-tab-cloak')&&shellBridge.includes('frame.addEventListener("load"')&&shellBridge.includes('frame.src='),
  'a newly opened Command Center shell requests the saved cloak after its iframe has loaded');
const shellBuilder = new Function('URL','localStorage','window', shell.slice(shellStart, shellEnd) + '; return cloakShellHtml;')(URL,{getItem:()=> 'classroom'},{CosmicShellIcons:{classroom:'data:image/x-icon;base64,Y2xhc3M=',drive:'data:image/x-icon;base64,ZHJpdmU=',default:'data:image/x-icon;base64,ZGVmYXVsdA=='}});
const generatedShell = shellBuilder(
  'https://cosmic.example/index.html?cosmicCloakShell=1',
  'https://cosmic.example/pages/lessons/lessons.html'
);
assert.match(generatedShell,/<head>.*rel="shortcut icon" type="image\/x-icon" href="data:image\/x-icon;base64,Y2xhc3M=".*<\/head>/s,'saved icon is parsed in the top-level head before frame navigation');
const listenerStart = generatedShell.indexOf('<script>(function(){');
assert.ok(listenerStart >= 0 && generatedShell.indexOf('</script>', listenerStart) > listenerStart,
  'the generated About:Blank document closes and executes its parent tab message-listener script');
assert.ok(!generatedShell.includes('<\\\\/script>'),
  'the generated About:Blank document does not contain a literal escaped script terminator');

assert.ok(engine.includes("type:'cosmic-tab-cloak'") && engine.includes('window.top.postMessage'),
  'the Settings engine sends selected tab changes to the top-level cloak shell');
assert.ok(engine.includes('syncTopLevelTab(false,originalTitle') &&
  engine.includes('syncTopLevelTab(true,preset.title,iconUrl,fallbackIcon)'),
  'both selecting a preset and selecting None update the outer tab');
assert.ok(engine.includes("event.data?.type!=='cosmic-request-tab-cloak'")&&engine.includes('event.source!==window.top')&&engine.includes('applyCloak();'),
  'the Settings engine reapplies the saved title/favicon to a reopened cloak shell');
assert.ok(engine.includes('setDocumentFavicon') && engine.includes('restoreDocumentFavicons'),
  'all favicon link variants are updated and the original page favicon is restored');
assert.ok(engine.includes('originalFaviconLinks=new Map('), 'the original tab icons are retained for the None option');
assert.ok(settingsUi.includes('settings.applyCloak()') && settingsUi.includes('savedCloak'),
  'selecting a Settings card saves and applies the preset');
assert.ok(settingsPage.includes('id="cloakGrid"') && settingsPage.includes('id="cloakStatus"'),
  'the Settings page exposes the Tab Cloak cards and application feedback');


const listenerScriptStart=generatedShell.indexOf('<script>(function(){');
const listenerScriptEnd=generatedShell.indexOf('</script>',listenerScriptStart);
assert.ok(listenerScriptStart>=0&&listenerScriptEnd>listenerScriptStart,'the generated Command Center shell includes an executable iframe bridge');
let shellMessageHandler=null,frameLoadHandler=null,cloakRequest=null;
const innerWindow={postMessage(message,targetOrigin){cloakRequest={message,targetOrigin};}};
const frame={contentWindow:innerWindow,src:'',addEventListener(type,handler){if(type==='load')frameLoadHandler=handler;}};
const shellIcons=new Map();
const shellDocument={
  title:'Cosmic',
  getElementById(id){return id==='cosmic-frame'?frame:(shellIcons.get(id)||null);},
  createElement(tag){return {tagName:String(tag).toUpperCase(),id:'',rel:'',href:'',dataset:{},onerror:null,removeAttribute(key){delete this[key];},remove(){shellIcons.delete(this.id);}};},
  head:{appendChild(icon){shellIcons.set(icon.id,icon);}}
};
const shellWindow={addEventListener(type,handler){if(type==='message')shellMessageHandler=handler;}};
const initial=shellDocument.createElement('link');
Object.assign(initial,{id:'cosmic-shell-cloak-icon',rel:'shortcut icon',type:'image/x-icon',href:'data:image/x-icon;base64,Y2xhc3M='});
shellDocument.head.appendChild(initial);
vm.runInNewContext(generatedShell.slice(listenerScriptStart+8,listenerScriptEnd),{window:shellWindow,document:shellDocument});
assert.equal(typeof shellMessageHandler,'function','the Command Center shell installs its tab-cloak message handler');
assert.equal(typeof frameLoadHandler,'function','the Command Center shell waits for iframe load before requesting saved cloak state');
assert.equal(frame.src,'https://cosmic.example/index.html?cosmicCloakShell=1','the Command Center shell loads the intended inner page');
frameLoadHandler();
assert.equal(cloakRequest?.message?.type,'cosmic-request-tab-cloak','a reopened Command Center shell requests the saved cloak');
assert.equal(cloakRequest?.targetOrigin,'https://cosmic.example','the replay request only targets the trusted Cosmic origin');
const selectedIcon='https://cosmic.example/imgs/tab-icons/classroom.png';
const selectedFallback='data:image/svg+xml;charset=UTF-8,PHN2Zy8+';
shellMessageHandler({source:{},origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Rejected'}});
assert.equal(shellDocument.title,'Cosmic','the Command Center shell ignores messages from an unrelated frame');
shellMessageHandler({source:innerWindow,origin:'https://untrusted.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Rejected'}});
assert.equal(shellDocument.title,'Cosmic','the Command Center shell ignores messages from an untrusted origin');
shellMessageHandler({source:innerWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Home',icon:selectedIcon,fallbackIcon:selectedFallback}});
assert.equal(shellDocument.title,'Home','the reopened shell reapplies the selected saved cloak title');
const outerIcon=shellDocument.getElementById('cosmic-shell-cloak-icon');
assert.notEqual(outerIcon,initial,'the first authenticated frame reply refreshes even the matching startup icon');
assert.equal(outerIcon.href,'data:image/x-icon;base64,Y2xhc3M=');
outerIcon.onerror();
assert.equal(outerIcon.href,selectedFallback,'an ICO error selects the fallback');
shellMessageHandler({source:innerWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Home',icon:selectedIcon,fallbackIcon:selectedFallback}});
assert.equal(outerIcon.href,selectedFallback,'replaying the same choice keeps the fallback');
shellMessageHandler({source:innerWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:true,title:'Drive',icon:selectedIcon.replace('classroom','drive'),fallbackIcon:selectedFallback}});
assert.equal(shellDocument.getElementById('cosmic-shell-cloak-icon').href,'data:image/x-icon;base64,ZHJpdmU=');
shellMessageHandler({source:innerWindow,origin:'https://cosmic.example',data:{type:'cosmic-tab-cloak',enabled:false}});
assert.equal(shellDocument.title,'Cosmic','the reopened shell restores the original title when cloak is disabled');
assert.equal(shellDocument.getElementById('cosmic-shell-cloak-icon').href,'data:image/x-icon;base64,ZGVmYXVsdA==','None explicitly restores the default favicon');

const offlineShell=shellBuilder('https://cosmic.example/?cosmicCloakShell=1','https://cosmic.example/',true);
const offlineScriptStart=offlineShell.indexOf('<script>(function(){');
const offlineScriptEnd=offlineShell.indexOf('</script>',offlineScriptStart);
const readyMessages=[];
shellWindow.opener={closed:false,postMessage(message,targetOrigin){readyMessages.push([message.type,targetOrigin]);}};
const queued=[];
vm.runInNewContext(offlineShell.slice(offlineScriptStart+8,offlineScriptEnd),{
  window:shellWindow,document:shellDocument,setTimeout(callback){queued.push(callback);}
});
assert.equal(queued.length,0,'the offline cloak does not signal readiness on initial shell creation');
frameLoadHandler();
assert.equal(readyMessages.length,0,'an unconfirmed iframe load does not tell the opener to leave');
frame.contentDocument={documentElement:{dataset:{cosmicCachedOffline:'1'}}};
frameLoadHandler();
frameLoadHandler();
assert.deepEqual(readyMessages,[['cosmic-cloak-shell-ready','https://cosmic.example']],
  'loading the cached Cosmic iframe signals readiness to its opener exactly once');

const responderStart=shell.indexOf('function resolveCommandCenterCloak(id){');
const responderEnd=shell.indexOf("\nwindow.addEventListener('message',replyToCloakShellRequest);",responderStart);
assert.ok(responderStart>=0&&responderEnd>responderStart,'the Command Center has a fallback responder when the Settings engine is not loaded');
let savedReply=null;
const shellParent={postMessage(message,targetOrigin){savedReply={message,targetOrigin};}};
const responderWindow={top:shellParent};
const location={origin:'https://cosmic.example'};
const storage={getItem(key){return key==='savedCloak'?'classroom':null;}};
const responder=new Function('window','location','localStorage','BASE',shell.slice(responderStart,responderEnd)+';return replyToCloakShellRequest;')(responderWindow,location,storage,'/');
responder({source:shellParent,origin:location.origin,data:{type:'cosmic-request-tab-cloak'}});
assert.equal(savedReply?.message?.type,'cosmic-tab-cloak','the fallback responder sends a normal Tab Cloak update');
assert.equal(savedReply?.message?.enabled,true,'the fallback responder restores an enabled saved preset');
assert.equal(savedReply?.message?.title,'Home','the fallback responder restores the saved preset title');
assert.equal(savedReply?.message?.icon,selectedIcon,'the fallback responder returns the matching saved preset favicon');
assert.ok(savedReply?.message?.fallbackIcon?.startsWith('data:image/png;base64,'),'the fallback responder supplies a preset-specific local PNG favicon');

for(const [presetId,expectedTitle] of [['canvas','Canvas LMS'],['khan','Dashboard | Khan Academy'],['clever','Clever | Portal']]){
  savedReply=null;
  const multiResponder=new Function('window','location','localStorage','BASE',shell.slice(responderStart,responderEnd)+';return replyToCloakShellRequest;')(
    responderWindow,location,{getItem(k){return k==='savedCloak'?presetId:null;}},'/'
  );
  multiResponder({source:shellParent,origin:location.origin,data:{type:'cosmic-request-tab-cloak'}});
  assert.equal(savedReply?.message?.enabled,true,'the fallback responder supports '+presetId);
  assert.equal(savedReply?.message?.title,expectedTitle,'the fallback responder returns the expected title for '+presetId);
  assert.ok(savedReply?.message?.fallbackIcon?.startsWith('data:image/'),'the fallback responder provides a bundled fallback icon for '+presetId);
}

console.log('Cosmic iframe-aware Tab Cloak tests passed.');

// Invalid saved values must cancel pending image probes, just like None.
const directStart=shell.indexOf('function applyCommandCenterCloak(){');
const directEnd=shell.indexOf('\napplyCommandCenterCloak();',directStart);
assert.ok(directStart>=0 && directEnd>directStart);
const pendingImages=[];
let directSelected='classroom', directIcon=null;
const directDoc={title:'Cosmic',head:{appendChild(el){directIcon=el;}},
  getElementById(){return directIcon;},
  createElement(){return {href:'',removeAttribute(){},remove(){directIcon=null;}};}};
const directWindow={};directWindow.top=directWindow;
class PendingImage { constructor(){pendingImages.push(this);} set src(value){this._src=value;} }
const applyDirect=new Function('window','document','location','localStorage','Image','replyToCloakShellRequest',
  'const BASE="/";let directCloakId=null,directCloakGeneration=0;'+shell.slice(responderStart,shell.indexOf('function replyToCloakShellRequest',responderStart))+shell.slice(directStart,directEnd)+';return applyCommandCenterCloak;')(
    directWindow,directDoc,location,{getItem(){return directSelected;}},PendingImage,()=>{});
applyDirect();
const staleIcon=directIcon;
assert.equal(pendingImages.length,1);
directSelected='invalid-preset';
applyDirect();
assert.equal(directIcon,null);
pendingImages[0].onload();
assert.ok(staleIcon.href.startsWith('data:image/'),'an old image probe cannot update the discarded icon after an invalid preset');
directSelected='classroom';applyDirect();
assert.ok(directIcon,'the same valid preset can be selected again');
