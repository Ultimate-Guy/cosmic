import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [bundle, api, html] = await Promise.all([
  readFile(path.join(root, "apps/futurniture/assets/index-C36eLboE.js"), "utf8"),
  readFile(path.join(root, "apps/futurniture/static-api.js"), "utf8"),
  readFile(path.join(root, "apps/futurniture/index.html"), "utf8")
]);

assert.ok(bundle.includes('class:"cn-browser"'), "Notes must render the direct browser UI");
for (const marker of [
  'id="cn-tabs"', 'id="cn-address"', 'id="cn-back"', 'id="cn-forward"',
  'id="cn-reload"', 'id="cn-home"', 'id="cn-bookmark"',
  'id="cn-open-outside"', 'id="cn-fullscreen"', 'id="cn-bookmarks"'
]) assert.ok(bundle.includes(marker), "Notes browser missing " + marker);
assert.ok(!bundle.includes('STORAGE_KEY="futurnitureLocalNotesV1"'), "Notes must not be a notebook");
assert.ok(bundle.includes('function jsdProxyBase(){return JSD_ORIGIN}'), "GN-Math must use jsDelivr directly");
assert.ok(!bundle.includes("getRegistrations()") && !bundle.includes("unregister()"), "Futurniture must not unregister Cosmic's service worker");
assert.ok(html.includes('src="./static-api.js"'), "Static API adapter must load before the Vue app");
assert.ok(api.includes('status: 204'), "Notes availability check must return HTTP 204");
assert.ok(api.includes('status: 410'), "Legacy Notes rewrite proxy must stay disabled");

let nativeCalls = 0;
const window = {
  fetch: async () => { nativeCalls++; return new Response("native"); }
};
const document = { baseURI: "https://cosmic.example/apps/futurniture/" };
const sandbox = {
  window, document,
  location: { href: "https://cosmic.example/apps/futurniture/", origin: "https://cosmic.example" },
  URL, Request, Response, Promise, JSON, String
};
vm.runInNewContext(api, sandbox);
const available = await window.fetch("https://cosmic.example/api/notes/ok", { cache: "no-store" });
assert.equal(available.status, 204, "Notes tab must be enabled");
const legacyProxy = await window.fetch("https://cosmic.example/api/notes/p/dGVzdA/");
assert.equal(legacyProxy.status, 410, "Unrestricted proxy route must remain disabled");
assert.equal(nativeCalls, 0, "Notes check and disabled proxy route should be handled locally");
console.log("Futurniture direct Notes browser and GN-Math compatibility tests passed.");
