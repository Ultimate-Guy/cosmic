'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { sampleBrowserGames } = require('./cosmic-iframe-validation-utils.cjs');

const worker = fs.readFileSync('worker.js', 'utf8');
const wrangler = fs.readFileSync('wrangler.jsonc', 'utf8');
const validator = fs.readFileSync('scripts/validate-game-iframes.mjs', 'utf8');
const start = worker.indexOf('function looksLikeHtmlDocument(content) {');
assert.ok(start >= 0, 'Worker must define the HTML document sniffer');
const end = worker.indexOf('\n}', start);
assert.ok(end > start, 'HTML document sniffer must have a closing brace');

const context = {module:{exports:{}}};
vm.runInNewContext(worker.slice(start, end + 2) + '\nmodule.exports = looksLikeHtmlDocument;', context);
const looksLikeHtmlDocument = context.module.exports;

for (const html of [
  '<!doctype html><html><head><title>Game</title></head><body><canvas></canvas></body></html>',
  '\uFEFF<!-- CDN wrapper comment --><html><body><canvas></canvas></body></html>',
  '<meta charset="utf-8"><title>Game</title><canvas></canvas>',
  '<title>Legacy game</title><script>startGame()</script>',
  '<canvas id="game"></canvas><script>run()</script>'
]) {
  assert.equal(looksLikeHtmlDocument(html), true, 'valid HTML entry content should be accepted');
}
for (const body of [
  '',
  'Not found',
  'Error: file not found',
  'Rate limit exceeded',
  '{"error":"not-found"}'
]) {
  assert.equal(looksLikeHtmlDocument(body), false, 'plain-text/API/CDN error bodies must not be mislabeled as playable HTML');
}

assert.ok(worker.includes("if (url.pathname.startsWith('/ugs-cdn/'))"), 'the Worker must route pinned CDN entries through the proxy');
assert.ok(worker.includes('function isExcludedUgsCatalogSource(parts)'), 'the restricted legacy source must be explicitly excluded');
assert.ok(worker.includes('function ugsProxySourceOrder(htmlPath, cdnUrl, rawUrl)'), 'HTML and non-HTML requests must use an explicit, deterministic origin order');
assert.ok(worker.includes('async function fetchUgsCandidate(url, options, maxAttempts = 2)'), 'upstream fetches must use bounded retry handling');
assert.ok(worker.includes('const transient = [408, 425, 429, 500, 502, 503, 504]'), 'transient HTTP failures must be retried');
assert.ok(worker.includes("return ugsError('Pinned game entry did not return a valid HTML document from either source.', 502)"), 'invalid entry content must fail clearly rather than return a broken HTML page');
assert.ok(worker.includes('if (candidate.error) lastError = candidate.error'), 'network exceptions must be captured while trying alternate origins');
assert.ok(worker.includes("if(isExcludedUgsCatalogSource(parts))return ugsError('This catalog entry is unavailable.',404)"), 'the excluded legacy source must be blocked by the Worker');
assert.ok(worker.includes("headers.set('Content-Type', 'text/html; charset=UTF-8')"), 'valid HTML entries must receive a browser-usable MIME type');
assert.ok(worker.includes("const cssAsset = /\\.css$/i.test(url.pathname);"),
  'successful pinned CSS assets must be detected by their URL extension');
assert.ok(worker.includes("headers.set('Content-Type', 'text/css; charset=UTF-8')"),
  'successful pinned CSS assets must receive the browser stylesheet MIME type');
assert.ok(worker.includes("const jsAsset = /\\.(?:m?js)$/i.test(url.pathname)")&&worker.includes("headers.set('Content-Type', 'text/javascript; charset=UTF-8')"),
  'raw-GitHub JavaScript must be relabeled so the browser executes the Unity loader');
assert.ok(worker.includes("headers.set('Content-Type', 'application/wasm')"),
  'raw-GitHub WebAssembly must be relabeled for streaming compilation');
assert.ok(worker.includes("headers.delete('X-Content-Type-Options')"),
  'the proxy must drop raw-GitHub nosniff after setting the real content type');

// Tiny Miners must not stall Construct startup on the external Poki SDK loader.
const pokiStart=worker.indexOf('function rewriteTinyMinersPokiSdk(html, pathname) {');
const pokiEnd=worker.indexOf('\n}',pokiStart);
assert.ok(pokiStart>=0&&pokiEnd>pokiStart,'Tiny Miners compatibility helper must exist');
const pokiRuntime={module:{exports:{}}};
vm.runInNewContext(worker.slice(pokiStart,pokiEnd+2)+'\nmodule.exports=rewriteTinyMinersPokiSdk;',pokiRuntime);
const rewriteTinyMiners=pokiRuntime.module.exports;
const tinyPath='/ugs-cdn/gh/Ultimate-Guy/Games-lib@'+'a'.repeat(40)+'/mine-line/index.html';
const tinyHtml='<html><body><script src="./poki-sdk.js"></script><script type="module" src="scripts/main.js"></script></body></html>';
const repairedTiny=rewriteTinyMiners(tinyHtml,tinyPath);
assert.ok(repairedTiny.includes('data-cosmic-poki-compat'),'Tiny Miners must receive the local Poki compatibility API');
assert.ok(!repairedTiny.includes('./poki-sdk.js'),'Tiny Miners must not request its failing external Poki loader');
assert.ok(repairedTiny.includes('commercialBreak:noBreak')&&repairedTiny.includes('rewardedBreak:noBreak'),'Poki ad callbacks must resolve without blocking Construct');
assert.equal(rewriteTinyMiners(tinyHtml,'/ugs-cdn/gh/Other-Repo/Games-lib@'+'a'.repeat(40)+'/mine-line/index.html'),tinyHtml,'the shim must be scoped to pinned Tiny Miners');
assert.ok(worker.includes('rewriteTinyMinersPokiSdk(body, url.pathname)'),'the CDN proxy must apply the shim to fetched game HTML');

assert.ok(worker.includes("parts[0].toLowerCase()==='cldeadplate.html'")&&worker.includes('data-cosmic-deadplate-process-shim')&&worker.includes('NODE_ENV:"production"'),
  'Deadplate receives its scoped browser process shim before its RPG Maker scripts run');
// Blumgi keeps its stable document URL while loading a pinned Construct build.
const blumgiStart=worker.indexOf('function isBlumgiRocketSdkPlaceholder(pathname) {');
const blumgiEnd=worker.indexOf('\nasync function proxyUgsAsset(',blumgiStart);
assert.ok(blumgiStart>=0 && blumgiEnd>blumgiStart);
const blumgiContext={module:{exports:{}}};
vm.runInNewContext(worker.slice(blumgiStart,blumgiEnd)+'\nmodule.exports={isBlumgiRocketSdkPlaceholder,repairBlumgiRocketRuntime};',blumgiContext);
const {isBlumgiRocketSdkPlaceholder,repairBlumgiRocketRuntime}=blumgiContext.module.exports;
const blumgiBase='/ugs-cdn/gh/mcmattyobriore/BlumgiRocket@1d12cd9f28958a47f09e8e0d281b71ca55859c73/';
assert.ok(isBlumgiRocketSdkPlaceholder(blumgiBase+'null.html'));
assert.ok(!isBlumgiRocketSdkPlaceholder('/ugs-cdn/gh/other/repo@'+'a'.repeat(40)+'/null.html'));
const blumgiRuntime='before scriptFolder:"scripts/",workerDependencyScripts:[] after';
assert.ok(repairBlumgiRocketRuntime(blumgiRuntime,blumgiBase+'scripts/main.js').includes('baseUrl:document.baseURI,scriptFolder:"scripts/"'));
assert.equal(repairBlumgiRocketRuntime(blumgiRuntime,'/other/scripts/main.js'),blumgiRuntime);
assert.throws(()=>repairBlumgiRocketRuntime('changed runtime',blumgiBase+'scripts/main.js'));
assert.ok(worker.includes("body.trim() !== '{}'"), 'SDK placeholder must contain the expected JSON, not a hidden upstream error');
const blumgiHtml=fs.readFileSync('pages/lessons/Blumgi Rocket/index.html','utf8');
assert.ok(blumgiHtml.includes('href="'+blumgiBase+'"') && blumgiHtml.includes('src="scripts/main.js"'), 'Blumgi entry keeps its local path and points to the pinned build');
assert.ok(worker.includes('async function serveDeadplateAsset(request)'), 'Deadplate assets must use the dedicated Worker proxy');
assert.ok(worker.includes('https://raw.githubusercontent.com/bubblfan/web-port/a8bea5fd11f88e5a9192857f434e299c40efe7e6/dead-plate/'), 'Deadplate assets must use the reviewed immutable upstream revision');
assert.ok(worker.includes("url.origin+'/assets/deadplate/pixi.js'"), 'Deadplate must load the cleaned Pixi bundle');
const pixi=fs.readFileSync('assets/deadplate/pixi.js','utf8');
assert.equal(require('node:crypto').createHash('sha256').update(pixi).digest('hex'), 'eceb94bfd6b0f02b032b68261e61271d043e9f4748d996358a8b9cd24e68f3eb', 'cleaned Deadplate Pixi bundle must remain unchanged');
assert.ok(!pixi.includes('_0x4ae416') && pixi.includes("var VERSION = exports.VERSION = '4.5.4'"), 'the unrelated injected redirect is absent and Pixi remains intact');
const rubyShim=worker.match(/const disableRuby='([^']+)';/);
assert.ok(rubyShim && worker.includes('data-cosmic-deadplate-ruby-filter'), 'Deadplate disables its incompatible RGSS3 Ruby plugin before the game starts');
const pluginContext={window:{$plugins:[{name:'volume setting'},{name:'other'},null]},console:{warn(){}}};
vm.runInNewContext(rubyShim[1].replace(/^<script[^>]*>|<\/script>$/g,''),pluginContext);
assert.deepEqual(Array.from(pluginContext.window.$plugins,p=>p?.name||null),['other',null], 'only the incompatible Ruby plugin is excluded');
assert.ok(worker.includes("url.origin+'/deadplate-assets/'"), 'Deadplate HTML must rewrite its oversized jsDelivr base to the Worker route');
assert.ok(worker.includes("url.pathname.startsWith(prefix)") && worker.includes('decodeSafeUgsPath(url.pathname.slice(prefix.length))'), 'Deadplate proxy must validate and constrain asset paths');
assert.ok(wrangler.includes('"/*"'), 'Workers Assets must route every request through the Worker so the Entry session gate cannot be bypassed');

// Rivals is imported from a pinned repository. A private repository is served
// through an authenticated raw-GitHub subrequest, and only its game tree
// (Rivals/, with site/ kept as the legacy alias) is reachable through the proxy.
assert.ok(worker.includes("const rivalsRevision = /^rivals@([a-f0-9]{40})$/i.exec"), 'the Worker must recognize the pinned Rivals source');
assert.ok(worker.includes('env?.RIVALS_READ_TOKEN'), 'the Worker must support an optional private Rivals read token');
assert.ok(worker.includes("'https://raw.githubusercontent.com/Ultimate-Guy/rivals/'"), 'private Rivals assets must come from the pinned raw GitHub source');
assert.ok(worker.includes("if (!/^(?:site|Rivals)\\//i.test(effectiveParts.slice(3).join('/')))"), 'the Rivals proxy must expose only the game document tree');
assert.ok(worker.includes("const antimatterRevision = /^antimatterdimensions@([a-f0-9]{40})$/i.exec"), 'the Worker must recognize the pinned AntimatterDimensions source');
assert.ok(worker.includes("'https://raw.githubusercontent.com/Ultimate-Guy/AntimatterDimensions/'"), 'AntimatterDimensions assets must come from the pinned raw GitHub source');
assert.ok(worker.includes('streamNonHtmlText: true'), 'AntimatterDimensions must stream large non-HTML bundles directly');

// The live validator must label the restricted catalog source as skipped.
const validatorStart=validator.indexOf('function isExcludedCatalogEntry(game) {');
const validatorEnd=validator.indexOf('\n}',validatorStart);
assert.ok(validatorStart>=0&&validatorEnd>validatorStart,'validator exclusion helper must be extractable');
const validatorRuntime={module:{exports:{}}};
vm.runInNewContext(validator.slice(validatorStart,validatorEnd+2)+'\nmodule.exports=isExcludedCatalogEntry;',validatorRuntime);
assert.equal(validatorRuntime.module.exports({source:'UGS2',source_path:'cosmicgames2/866.html'}),true,'restricted catalog entry must be excluded from live validation');
assert.equal(validatorRuntime.module.exports({source:'UGS2',source_path:'cosmicgames2/ordinary.html'}),false,'unrelated UGS2 entries remain covered by live validation');

// Exercise the origin ordering and retry behavior without making network calls.
const orderStart=worker.indexOf('function ugsProxySourceOrder(');
const orderEnd=worker.indexOf('\n}',orderStart);
assert.ok(orderStart>=0&&orderEnd>orderStart,'source order helper must be extractable');
const excludedStart=worker.indexOf('function isExcludedUgsCatalogSource(parts) {');
const excludedEnd=worker.indexOf('\n}',excludedStart);
assert.ok(excludedStart>=0&&excludedEnd>excludedStart,'restricted-source guard must be extractable');
const excludedRuntime={module:{exports:{}}};
vm.runInNewContext(worker.slice(excludedStart,excludedEnd+2)+'\nmodule.exports=isExcludedUgsCatalogSource;',excludedRuntime);
assert.equal(excludedRuntime.module.exports(['gh','Ultimate-Guy','cosmicgames2@'+'a'.repeat(40),'866.html']),true,'restricted source path must be rejected');
assert.equal(excludedRuntime.module.exports(['gh','Ultimate-Guy','cosmicgames2@'+'a'.repeat(40),'ordinary.html']),false,'unrelated pinned sources remain available');


// Browser sample regression: every local Cosmic game is checked, including Bee Swarm.
const sampleStart=validator.indexOf('function sampleGames(games) {');
const sampleEnd=validator.indexOf('\n}',sampleStart);
assert.ok(sampleStart>=0&&sampleEnd>sampleStart,'browser sample selector must be extractable');
const sampleRuntime={
  module:{exports:{}},
  chooseBrowserGames:sampleBrowserGames,
  FULL_BROWSER_AUDIT:true,
  LOCAL_BROWSER_SAMPLE:2,
  BROWSER_SAMPLE:2,
  GAMES_LIB_SAMPLE:3,
  SAMPLE_ROTATION:0,
  REGISTRIES:['pages/lessons/games.json','pages/lessons/ugs-games.json'],
  isExcludedCatalogEntry:game=>String(game.source||'').toLowerCase()==='ugs2'&&String(game.source_path||'').toLowerCase()==='cosmicgames2/866.html'
};
vm.runInNewContext(validator.slice(sampleStart,sampleEnd+2)+'\nmodule.exports=sampleGames;',sampleRuntime);
const sample=sampleRuntime.module.exports([
  {name:'Bee Swarm Simulator',path:'pages/lessons/Bee%20Swarm%20Simulator/index.html',__registry:'pages/lessons/games.json'},
  {name:'Another Local Game',path:'pages/lessons/Another/index.html',__registry:'pages/lessons/games.json'},
  {name:'Imported One',source:'UGS2',path:'https://example.test/one.html',__registry:'pages/lessons/ugs-games.json'},
  {name:'Imported Two',source:'UGS2',path:'https://example.test/two.html',__registry:'pages/lessons/ugs-games.json'},
  {name:'Imported Three',source:'UGS2',path:'https://example.test/three.html',__registry:'pages/lessons/ugs-games.json'}
]);
assert.ok(sample.some(game=>game.name==='Bee Swarm Simulator'),'Bee Swarm Simulator must always receive a browser iframe check');
assert.ok(sample.some(game=>game.name==='Another Local Game'),'every first-party local game must be included in browser checks');
assert.equal(sample.filter(game=>game.__registry==='pages/lessons/games.json').length,2,'all local Cosmic games must be browser-tested');
assert.equal(sample.filter(game=>game.__registry==='pages/lessons/ugs-games.json').length,2,'imported browser coverage must respect the configured sample size');
assert.ok(validator.includes('requiredBssResources'),'Bee Swarm validation must verify its actual CDN startup dependencies');
assert.ok(validator.includes("assetUrl.includes('/basket-random/')"),
  'Basket Random asset failures must be filtered to the pinned game package');
assert.ok(validator.includes("basketContentType !== 'text/html'"),
  'Basket Random must be served as a real HTML document before it can pass');

// Imported game source revisions are resolved behind the original stable URL.
const stableResolverStart=worker.indexOf('function resolveStableGameSource(parts, manifest) {');
const stableResolverEnd=worker.indexOf('\n}',stableResolverStart);
assert.ok(stableResolverStart>=0&&stableResolverEnd>stableResolverStart,'stable source resolver must be extractable');
const stableRuntime={module:{exports:{}}};
vm.runInNewContext(worker.slice(stableResolverStart,stableResolverEnd+2)+'\nmodule.exports=resolveStableGameSource;',stableRuntime);
const stableResolver=stableRuntime.module.exports;
const oldRevision='a'.repeat(40),newRevision='b'.repeat(40);
const stableManifest={
  repositories:{'ultimate-guy/cosmicgames2':{owner:'Ultimate-Guy',repository:'cosmicgames2',revision:newRevision}},
  fileAliases:[{repoKey:'ultimate-guy/cosmicgames2',fromEntry:'old-entry.html',toEntry:'new-entry.html',fromDirectory:'',toDirectory:''}]
};
const stableTarget=stableResolver(['gh','Ultimate-Guy','cosmicgames2@'+oldRevision,'355-fix.html'],stableManifest);
assert.equal(stableTarget.revision,newRevision,'stable URL must resolve to the latest pinned repo commit');
assert.equal(stableTarget.relativePath,'355-fix.html','stable URL must keep its original source path');
const renamedTarget=stableResolver(['gh','Ultimate-Guy','cosmicgames2@'+oldRevision,'old-entry.html'],stableManifest);
assert.equal(renamedTarget.relativePath,'new-entry.html','renamed upstream entry files must resolve through the alias');
assert.equal(stableResolver(['gh','Ultimate-Guy','cosmicgames2@'+oldRevision,'../private.html'],stableManifest),null,'stable source resolver must reject traversal paths');
assert.ok(worker.includes("headers.set('Cache-Control','no-store, no-cache, must-revalidate')"),'stable game URLs must not cache an old response behind an unchanged URL');

const fetchStart=worker.indexOf('async function fetchUgsCandidate(');
const fetchEnd=worker.indexOf('\n}',fetchStart);
assert.ok(fetchStart>=0&&fetchEnd>fetchStart,'retry helper must be extractable');
const runtime={module:{exports:{}},setTimeout,clearTimeout,Promise,URL,Response,Headers};
vm.runInNewContext(
  worker.slice(orderStart,orderEnd+2)+'\n'+
  worker.slice(fetchStart,fetchEnd+2)+'\n'+
  'module.exports={ugsProxySourceOrder,fetchUgsCandidate};',
  runtime
);
const helpers=runtime.module.exports;
assert.deepEqual(
  Array.from(helpers.ugsProxySourceOrder(true,'https://cdn.example/game.html','https://raw.example/game.html')),
  ['https://raw.example/game.html','https://cdn.example/game.html'],
  'HTML entry documents must prefer their immutable raw source'
);
assert.deepEqual(
  Array.from(helpers.ugsProxySourceOrder(false,'https://cdn.example/game.js','https://raw.example/game.js')),
  ['https://cdn.example/game.js','https://raw.example/game.js'],
  'non-HTML assets must keep the CDN fast path'
);
(async()=>{
  let calls=0;
  const retryRuntime={
    module:{exports:{}},setTimeout,clearTimeout,Promise,URL,Response,Headers,
    fetch:async()=>{
      calls++;
      return calls===1
        ? new Response('temporary upstream error',{status:502})
        : new Response('<!doctype html><html><body>game</body></html>',{status:200});
    }
  };
  vm.runInNewContext(
    worker.slice(fetchStart,fetchEnd+2)+'\nmodule.exports=fetchUgsCandidate;',
    retryRuntime
  );
  const result=await retryRuntime.module.exports('https://raw.example/game.html',{},2);
  assert.equal(calls,2,'a transient 502 must trigger another attempt');
  assert.equal(result.response.status,200,'a retry must return the successful response');
  assert.equal(result.error,null,'a successful retry must clear the previous error');

  let networkCalls=0;
  const networkRuntime={
    module:{exports:{}},setTimeout,clearTimeout,Promise,URL,Response,Headers,
    fetch:async()=>{networkCalls++;throw new TypeError('simulated upstream network failure');}
  };
  vm.runInNewContext(
    worker.slice(fetchStart,fetchEnd+2)+'\nmodule.exports=fetchUgsCandidate;',
    networkRuntime
  );
  const networkResult=await networkRuntime.module.exports('https://raw.example/game.html',{},2);
  assert.equal(networkCalls,2,'network exceptions must also be retried');
  assert.equal(networkResult.response,null,'failed network retries must not invent a response');
  assert.match(String(networkResult.error),/simulated upstream network failure/);
  // The /ugs entry route tries a matching CDN only for transient errors.
  const entryStart=worker.indexOf('async function fetchUgsEntry(');
  const entryEnd=worker.indexOf('\n}',entryStart);
  assert.ok(entryStart>=0 && entryEnd>entryStart);
  const sequence=[];
  let firstStatus=429, secondStatus=200, secondBody='<!doctype html><html><body>game</body></html>';
  const entryRuntime={module:{exports:{}},setTimeout,clearTimeout,Promise,Response,Headers,looksLikeHtmlDocument,
    fetch:async url=>{sequence.push(url);return new Response(sequence.length===1?'error':secondBody,{status:sequence.length===1?firstStatus:secondStatus});}};
  vm.runInNewContext(worker.slice(fetchStart,fetchEnd+2)+'\n'+worker.slice(entryStart,entryEnd+2)+'\nmodule.exports=fetchUgsEntry;',entryRuntime);
  const raw='https://raw.example/pinned/game.html',cdn='https://cdn.example/pinned/game.html';
  let entry=await entryRuntime.module.exports(raw,cdn,{});
  assert.equal(entry.response.status,200);
  assert.deepEqual(sequence,[raw,cdn],'429 should try the matching CDN once');
  sequence.length=0;firstStatus=404;
  entry=await entryRuntime.module.exports(raw,cdn,{});
  assert.equal(entry.response.status,404);
  assert.deepEqual(sequence,[raw],'404 must not be masked by a mirror');
  sequence.length=0;firstStatus=429;secondBody='Rate limit exceeded';
  entry=await entryRuntime.module.exports(raw,cdn,{});
  assert.equal(entry.response.status,429,'invalid mirror content must not masquerade as a game');
  assert.ok(worker.includes('await fetchUgsEntry(upstreamUrl.href, cdnUrl'), 'UGS entry route uses fallback');
  console.log('Cosmic pinned CDN proxy tests passed: source priority, bounded retries, network exception handling, restricted-source exclusion, HTML validation, and MIME normalization.');
})().catch(error=>{console.error(error);process.exitCode=1});

