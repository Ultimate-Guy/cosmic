import {cp, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const [shellOut, trustedOut] = process.argv.slice(2).map(p => resolve(p));
if (!shellOut || !trustedOut || shellOut === trustedOut) throw new Error('Specify separate shell and trusted asset output directories');
const root = new URL('./node_modules/', import.meta.url);
await mkdir(shellOut, {recursive:true});
await mkdir(trustedOut, {recursive:true});
await cp(new URL('./shell/', import.meta.url), shellOut, {recursive:true});
const copy = async (dependency, file, dest = file) => cp(new URL(`${dependency}/${file}`, root), resolve(shellOut, 'vendor', dest));
await mkdir(resolve(shellOut,'vendor'), {recursive:true});
const disabledWebSocket = '({createWebSocket(){throw new DOMException("Destination WebSockets are not supported","NetworkError")}})';
const sj = '@mercuryworkshop/scramjet/dist', uv = '@titaniumnetwork-dev/ultraviolet/dist';
const patch = async (dependency, file, patches) => {
  let source = await readFile(new URL(`${dependency}/${file}`, root),'utf8');
  for (const [from, to] of patches) {
    if (source.split(from).length !== 2) throw new Error(`Unexpected vendored ${file} source: ${from}`);
    source = source.replace(from, () => to);
  }
  await writeFile(resolve(shellOut,'vendor',file),source);
};
const controller = '@mercuryworkshop/scramjet-controller/dist';
// 0.1.0 has no cookie persistence switch. Disable both persistence entry
// points in the integrity-pinned bundle; a new upstream build fails loudly.
await patch(controller, 'controller.api.js', [
  ['async loadSavedCookies(e=!1){if(e||this.cookieSyncDirty)return this.cookieSyncPromise||(this.cookieSyncPromise=(async()=>{let e=await I();e&&e.updatedAt>this.cookieUpdatedAt&&(this.cookieJar.load(e.cookies),this.cookieUpdatedAt=e.updatedAt),this.cookieSyncDirty=!1})().finally(()=>{this.cookieSyncPromise=null})),this.cookieSyncPromise}', 'async loadSavedCookies(){}'],
  ['async persistCookies(){let e=await y(this.cookieJar.dump(),this.cookieUpdatedAt);e<=this.cookieUpdatedAt||(this.cookieUpdatedAt=e,this.cookieSyncDirty=!1,this.cookieSyncChannel.postMessage({updatedAt:e}))}', 'async persistCookies(){}'],
  ['let e=await fetch(this.config.wasmPath);(0,i.ht)', 'let e=await fetch(this.config.wasmPath);if(!e.ok)throw Error("Scramjet WASM unavailable");(0,i.ht)'],
]);
for (const f of ['controller.sw.js','controller.inject.js']) await copy(controller,f);
for (const f of ['scramjet.js','scramjet.wasm']) await copy(sj,f);
await patch(uv, 'uv.sw.js', [
  ['this.bareClient=new h.BareClient','this.bareClient=self.cosmicProxyClient||new h.BareClient'],
  ['let w=await t.cookie.db();', ''],
  ['let f=await t.cookie.getCookies(w)||[],x=t.cookie.serialize(f,t.meta,!1);o.headers["user-agent"]=navigator.userAgent,x&&(o.headers.cookie=x);', 'let f=[];o.headers["user-agent"]=navigator.userAgent;'],
  ['r.headers["set-cookie"]&&(Promise.resolve(t.cookie.setCookies(r.headers["set-cookie"],w,t.meta)).then(()=>{self.clients.matchAll().then(function(i){i.forEach(function(n){n.postMessage({msg:"updateCookies",url:t.meta.url.href})})})}),delete r.headers["set-cookie"])', 'delete r.headers["set-cookie"]'],
]);
await patch(uv, 'uv.handler.js', [[':c=new m.BareClient;', `:c=${disabledWebSocket};`]]);
for (const f of ['uv.bundle.js','uv.client.js']) await copy(uv,f);
const epoxy = new URL('@mercuryworkshop/epoxy-tls/',root);
await cp(new URL('full/epoxy-bundled.js',epoxy),resolve(trustedOut,'epoxy.mjs'));
await cp(new URL('LICENSE',epoxy),resolve(trustedOut,'epoxy-LICENSE.txt'));
await copy('@titaniumnetwork-dev/ultraviolet','LICENSE','uv-LICENSE.txt');
