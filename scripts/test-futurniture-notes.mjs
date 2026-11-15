import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  DEFAULT_NOTES_PROXY_OPTION,
  NOTES_PROXY_OPTIONS,
  NOTES_PROXY_TEST_URL,
  toProxyOptionUrl,
  verifyProxyOption
} from "../apps/futurniture/notes-proxy-contract.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [bundle, api, html, catalogText, browserCss] = await Promise.all([
  readFile(path.join(root, "apps/futurniture/assets/index-C36eLboE.js"), "utf8"),
  readFile(path.join(root, "apps/futurniture/static-api.js"), "utf8"),
  readFile(path.join(root, "apps/futurniture/index.html"), "utf8"),
  readFile(path.join(root, "apps/futurniture/tools.json"), "utf8"),
  readFile(path.join(root, "apps/futurniture/browser.css"), "utf8")
]);
const catalog = JSON.parse(catalogText);
assert.equal(catalog.length, 4, "Four local Futurniture tools must be available");
assert.equal(DEFAULT_NOTES_PROXY_OPTION, "ikun", "Option 1 should be the default proxy");
assert.equal(
  toProxyOptionUrl("ikun", NOTES_PROXY_TEST_URL),
  "https://proxy.ikunbeautiful.workers.dev/?url=https%3A%2F%2Fexample.com",
  "Option 1 should use its HTTPS query URL contract"
);
assert.equal(
  toProxyOptionUrl("cosmic", NOTES_PROXY_TEST_URL),
  `${NOTES_PROXY_OPTIONS.cosmic.baseUrl}/p/aHR0cHM6Ly9leGFtcGxlLmNvbQ/`,
  "Option 2 should use the Cosmic /p/ URL contract"
);
assert.ok(html.includes('src="./notes-proxy-runtime.mjs"'), "Proxy option runtime must load in Futurniture");
const optionOneCheck = await verifyProxyOption("ikun", async () =>
  new Response("<!doctype html><title>Example Domain</title>", {
    status: 200, headers: { "Content-Type": "text/html" }
  })
);
assert.equal(optionOneCheck.optionId, "ikun", "Option 1 health check should accept a proxied document");
const cosmicRequests = [];
const optionTwoCheck = await verifyProxyOption("cosmic", async url => {
  cosmicRequests.push(url);
  return String(url).endsWith("/ok")
    ? new Response(null, { status: 204 })
    : new Response("<!doctype html><title>Example Domain</title>", {
      status: 200, headers: { "Content-Type": "text/html" }
    });
});
assert.equal(optionTwoCheck.baseUrl, NOTES_PROXY_OPTIONS.cosmic.baseUrl, "Option 2 health check should verify the Cosmic Worker");
assert.deepEqual(cosmicRequests, [
  `${NOTES_PROXY_OPTIONS.cosmic.baseUrl}/ok`,
  `${NOTES_PROXY_OPTIONS.cosmic.baseUrl}/p/aHR0cHM6Ly9leGFtcGxlLmNvbQ/`
]);
assert.ok(html.includes('href="./browser.css?v=cosmic-browser-layout-v2"'), "Cosmic Browser polish stylesheet must be loaded");
assert.ok(browserCss.includes(".cn-address-wrap:focus-within") && browserCss.includes("@media (max-width: 700px)"), "Browser controls must have focus and mobile styling");

assert.ok(browserCss.includes("Cosmic Browser layout refresh"), "The refreshed app/browser layout must be present");
for (const marker of [
  "#app > .flex.m-3",
  "flex: 1 1 0% !important",
  "#page .cn-root",
  ".cn-toolbar",
  ".cn-view",
  "@media (max-width: 580px)",
  "@media (max-height: 520px)"
]) {
  assert.ok(browserCss.includes(marker), "Responsive browser layout missing " + marker);
}

assert.ok(bundle.includes("Cosmic Browser") && bundle.includes("some sites require a new tab"), "Notes should be clearly branded as Cosmic Browser with an honest embed fallback note");
assert.ok(bundle.includes('class="cn-browser"'), "Notes must render the direct browser UI");
assert.ok(bundle.includes('const frames=new Map(),BOOKMARK_KEY="cosmicFuturnitureBookmarksV1";'), "Notes browser must instantiate its iframe registry (not use the Map constructor directly)");
assert.ok(bundle.includes("tab.historyIndex") && bundle.includes("function back()") && bundle.includes("function forward()"), "Browser navigation must track URL history per tab");
assert.ok(bundle.includes('id="cn-open-outside"') && bundle.includes("function openOutside()"), "Pages that block embedding must have a direct open-in-browser fallback");
assert.ok(bundle.includes('window.open(tab.url,"_blank")') && bundle.includes("opened.opener=null"), "The open-in-browser fallback must detect popup blocking without a noopener null-return false positive");
for (const marker of ['id="cn-tabs"','id="cn-address"','id="cn-back"','id="cn-forward"','id="cn-reload"','id="cn-home"','id="cn-bookmark"','id="cn-open-outside"','id="cn-fullscreen"','id="cn-bookmarks"']) {
  assert.ok(bundle.includes(marker), "Notes browser missing " + marker);
}
assert.ok(bundle.includes('function jsdProxyBase(){return JSD_ORIGIN}'), "GN-Math must use jsDelivr directly");
assert.ok(bundle.includes('embedUrl:`./tools/${t.id}/index.html`'), "Tool pages should point to local app files");
assert.ok(html.indexOf('src="../../scripts/cosmic-cloud-profile.js"') < html.indexOf('src="./static-api.js"'), "Cosmic Cloud client must load before the adapter");
assert.ok(bundle.includes("cloud.reserve(r,e,"), "Signup should enter the Cosmic owner-approval queue");
assert.ok(!bundle.includes("getRegistrations()") && !bundle.includes("unregister()"), "Futurniture must not unregister Cosmic's service worker");
assert.ok(api.includes('status: 204'), "Notes availability must return HTTP 204");
assert.ok(api.includes('}, 410)'), "Legacy Notes proxy must remain disabled");
assert.ok(api.includes('new URL("/api/ai", location.origin)'), "Calculator must be routed to Cosmic AI");
assert.ok(api.includes("function savedataRoute") && api.includes("cloud.sync"), "Cloud saves should use Cosmic's profile sync");

let account = { username: "tester", account_token: "cosmic-test-token" };
let syncCalls = 0;
let aiBody = null;
const storage = new Map();
const localStorage = {
  getItem: key => storage.has(key) ? storage.get(key) : null,
  setItem: (key,value) => storage.set(key,String(value)),
  removeItem: key => storage.delete(key)
};
const cloud = {
  local: () => account,
  reserve: async () => ({pending:true,request_id:"pending-1",request_token:"request-token"}),
  login: async () => account,
  sync: async () => { syncCalls++; return {direction:"upload"}; }
};
const cookieLines = [];
const document = {
  baseURI: "https://cosmic.example/apps/futurniture/",
  get cookie() { return cookieLines.join("; "); },
  set cookie(value) { cookieLines.push(String(value)); }
};
async function nativeFetch(input,init={}) {
  const url = new URL(input instanceof Request ? input.url : String(input), "https://cosmic.example");
  if (url.pathname === "/apps/futurniture/tools.json") {
    return new Response(catalogText,{status:200,headers:{"Content-Type":"application/json"}});
  }
  if (url.pathname === "/api/ai") {
    aiBody = JSON.parse(init.body);
    return new Response(JSON.stringify({choices:[{message:{role:"assistant",content:"Calculator response"}}]}),{status:200,headers:{"Content-Type":"application/json"}});
  }
  return new Response(JSON.stringify({ok:true}),{status:200,headers:{"Content-Type":"application/json"}});
}
const window = {fetch:nativeFetch,CosmicCloudProfile:cloud,addEventListener:()=>{}};
const sandbox = {
  window,document,localStorage,
  location:{href:"https://cosmic.example/apps/futurniture/",origin:"https://cosmic.example"},
  URL,Request,Response,Headers,Promise,JSON,String,TextEncoder,btoa,encodeURIComponent,Date,Math
};
vm.runInNewContext(api,sandbox);

const notesAvailable = await window.fetch("https://cosmic.example/api/notes/ok",{cache:"no-store"});
assert.equal(notesAvailable.status,204,"Notes tab must be enabled");
const legacyProxy = await window.fetch("https://cosmic.example/api/notes/p/dGVzdA/");
assert.equal(legacyProxy.status,410,"Unrestricted Notes proxy route must remain disabled");
const toolResponse = await window.fetch("https://cosmic.example/api/res/index.json");
assert.equal(toolResponse.status,200,"Local tool catalog must load");
assert.equal((await toolResponse.json()).length,4,"Four bundled tools must be returned");
const login = await window.fetch("https://cosmic.example/api/accs/v1/authModules/password/login",{
  method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({username:"tester",password:"pw"})
});
assert.equal(login.status,200,"Futurniture login adapter should reuse Cosmic Cloud");
assert.ok(document.cookie.includes("amethyst_access="),"Legacy access cookie should be bridged");
const refresh = await window.fetch("https://cosmic.example/api/accs/v1/refresh",{
  method:"GET",headers:{Authorization:"Bearer cosmic-test-token"}
});
assert.equal(refresh.status,200,"Futurniture access token should refresh from the Cosmic session");
const save = await window.fetch("https://cosmic.example/api/save/v1/12",{
  method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({data:{level:7}})
});
assert.equal(save.status,200,"Game save should sync through Cosmic Cloud");
assert.equal(JSON.parse(localStorage.getItem("savedata_cache"))["12"].level,7,"Local game save should be retained");
assert.ok(syncCalls>0,"Cosmic Cloud profile sync should be called");
const calculator = await window.fetch("https://cosmic.example/api/calculator",{
  method:"POST",headers:{"Content-Type":"application/json"},
  body:JSON.stringify({messages:[{role:"system",content:"captured third-party prompt"},{role:"user",content:"What is 2 + 2?"}]})
});
assert.equal(calculator.status,200,"Calculator should route to Cosmic AI");
assert.equal(aiBody.messages[0].role,"system");
assert.ok(aiBody.messages[0].content.includes("Cosmic Calculator"));
assert.ok(!aiBody.messages.some(m=>m.content==="captured third-party prompt"),"Captured system prompt must be discarded");
console.log("Futurniture Notes, Tools, Calculator, Cosmic Account, and Cloud Save integration tests passed.");
