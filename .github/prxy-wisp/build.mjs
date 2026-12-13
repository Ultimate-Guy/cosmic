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
await patch(sj, 'scramjet.all.js', [
  ['d.iswindow?this.bare=new p.Ay:', `d.iswindow?this.bare=${disabledWebSocket}:`],
  ['this.client=new a.Ay', 'this.client=self.cosmicProxyClient||new a.Ay'],
  ['let e=await (0,l.P2)("$scramjet",1);this.config=await e.get("config","config")', 'this.config=self.cosmicScramjetConfig'],
  ['encodeUrl(e){if("string"', 'cosmicConfig(){return n.$W}encodeUrl(e){if("string"'],
  ['(async()=>{let e=await (0,l.P2)("$scramjet",1),t=await e.get("cookies","cookies");t&&this.cookieStore.load(t)})(),', ''],
  ['let t=await (0,l.P2)("$scramjet",1);await t.put("cookies",JSON.parse(this.cookieStore.dump()),"cookies")', ''],
  // Replace the URL-keyed tracking DB calls with per-worker memory.
  ['let r=await a();await r.put("redirectTrackers",t,e)', 'self.cosmicRedirects?.set(e,t)'],
  ['let t=await a();return await t.get("redirectTrackers",e)||null', 'return self.cosmicRedirects?.get(e)||null'],
  ['let t=await a();await t.delete("redirectTrackers",e)', 'self.cosmicRedirects?.delete(e)'],
  ['let n=await a();await n.put("referrerPolicies",{policy:t,referrer:r},e)', 'self.cosmicReferrers?.set(e,{policy:t,referrer:r})'],
  ['let t=await a();return await t.get("referrerPolicies",e)||null', 'return self.cosmicReferrers?.get(e)||null'],
]);
await patch(uv, 'uv.sw.js', [
  ['this.bareClient=new h.BareClient','this.bareClient=self.cosmicProxyClient||new h.BareClient'],
  ['let w=await t.cookie.db();', ''],
  ['let f=await t.cookie.getCookies(w)||[],x=t.cookie.serialize(f,t.meta,!1);o.headers["user-agent"]=navigator.userAgent,x&&(o.headers.cookie=x);', 'let f=[];o.headers["user-agent"]=navigator.userAgent;'],
  ['r.headers["set-cookie"]&&(Promise.resolve(t.cookie.setCookies(r.headers["set-cookie"],w,t.meta)).then(()=>{self.clients.matchAll().then(function(i){i.forEach(function(n){n.postMessage({msg:"updateCookies",url:t.meta.url.href})})})}),delete r.headers["set-cookie"])', 'delete r.headers["set-cookie"]'],
]);
await patch(uv, 'uv.handler.js', [[':c=new m.BareClient;', `:c=${disabledWebSocket};`]]);
for (const f of ['scramjet.sync.js','scramjet.wasm.wasm']) await copy(sj,f);
for (const f of ['uv.bundle.js','uv.client.js']) await copy(uv,f);
const epoxy = new URL('@mercuryworkshop/epoxy-tls/',root);
await cp(new URL('full/epoxy-bundled.js',epoxy),resolve(trustedOut,'epoxy.mjs'));
await cp(new URL('LICENSE',epoxy),resolve(trustedOut,'epoxy-LICENSE.txt'));
await copy('@titaniumnetwork-dev/ultraviolet','LICENSE','uv-LICENSE.txt');
