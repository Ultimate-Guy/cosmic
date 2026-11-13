import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [bundle, api] = await Promise.all([
  readFile(path.join(root, "apps/futurniture/assets/index-C36eLboE.js"), "utf8"),
  readFile(path.join(root, "apps/futurniture/static-api.js"), "utf8")
]);

assert.ok(bundle.includes('STORAGE_KEY="futurnitureLocalNotesV1"'), "Notes must use its local storage namespace");
assert.ok(bundle.includes('id="fn-new"'), "Notes must provide a new-note action");
assert.ok(bundle.includes('id="fn-search"'), "Notes must provide search");
assert.ok(bundle.includes('id="fn-export-all"'), "Notes must provide backup export");
assert.ok(bundle.includes('function jsdProxyBase(){return JSD_ORIGIN}'), "GN-Math should use jsDelivr directly");
assert.ok(!bundle.includes('async function n(){if("serviceWorker"in navigator)try{const a=await navigator.serviceWorker.getRegistrations()'), "Futurniture must not unregister Cosmic's service worker");

let networkCalls = 0;
const window = { fetch: async () => { networkCalls += 1; return new Response("native"); } };
const document = { baseURI: "https://cosmic.example/apps/futurniture/" };
const sandbox = { window, document, location: { href: "https://cosmic.example/apps/futurniture/", origin: "https://cosmic.example" }, URL, Request, Response, Promise, JSON, String };
vm.runInNewContext(api, sandbox);
const available = await window.fetch("https://cosmic.example/api/notes/ok", { cache: "no-store" });
assert.equal(available.status, 204, "Notes must be enabled in the static app");
const legacyProxy = await window.fetch("https://cosmic.example/api/notes/p/dGVzdA/");
assert.equal(legacyProxy.status, 410, "The unrestricted legacy proxy must remain disabled");
assert.equal(networkCalls, 0, "The Notes API shim should resolve these local routes without external fetches");
console.log("Futurniture local Notes and GN-Math compatibility tests passed.");
