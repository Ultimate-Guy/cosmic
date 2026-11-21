import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = file => readFile(path.join(root, file), "utf8");
const [dev, globalState, toasts, worker, workflow, index] = await Promise.all([
  read("scripts/cosmic-dev-tools.js"),
  read("scripts/cosmic-global-state.js"),
  read("scripts/cosmic-notification-toasts.js"),
  read("worker.js"),
  read(".github/workflows/static.yml"),
  read("index.html")
]);

const groupsStart = dev.indexOf("const COMMAND_GROUPS = [");
const groupsEnd = dev.indexOf("const COMMAND_DESCRIPTIONS", groupsStart);
const dispatchStart = dev.indexOf("async function runCommand(command,args='')");
const dispatchEnd = dev.indexOf("\n  async function siteStateCommand", dispatchStart);
assert.ok(groupsStart >= 0 && groupsEnd > groupsStart && dispatchStart >= 0 && dispatchEnd > dispatchStart,
  "The Dev Commands menu and dispatcher must remain discoverable in the source");
const menuSource = dev.slice(groupsStart, groupsEnd);
const dispatchSource = dev.slice(dispatchStart, dispatchEnd);
const menuCommands = [...menuSource.matchAll(/\[['"]([^'"]+)['"]/g)]
  .map(match => match[1].trim().split(/\s+/)[0]);
const routedCommands = new Set([...dispatchSource.matchAll(/case ['"]([^'"]+)['"]:/g)]
  .map(match => match[1]));
const missingDispatch = [...new Set(menuCommands)].filter(command => !routedCommands.has(command));
assert.deepEqual(missingDispatch, [],
  "Every command listed in the Dev Commands menu must have a dispatcher case");

const calledHandlers = [...dispatchSource.matchAll(/return\s+([A-Za-z_$][\w$]*)\s*\(/g)]
  .map(match => match[1]);
const missingHandlers = [...new Set(calledHandlers)].filter(name =>
  !new RegExp("(?:function\\s+" + name + "\\s*\\(|(?:const|let|var)\\s+" + name + "\\s*=)").test(dev)
);
assert.deepEqual(missingHandlers, [],
  "Every direct function called by the Dev Commands dispatcher must have an implementation");

// Dev Tools must remain active while the account gate restores the user. The
// Cloud account record is a fallback when the legacy duplicate key is missing.
assert.ok(!dev.includes("if (!__cosmicDeveloperAuthorized) return;"),
  "Dev Tools must not permanently exit before account authentication finishes");
assert.ok(dev.includes("localStorage.getItem('cosmicCloudAccountV1')") &&
  dev.includes("account?.account_token || account?.accountToken") &&
  dev.includes("return currentUser().toLowerCase() === ADMIN_NAME.toLowerCase()"),
  "Developer identity must recover from the authenticated Cloud account when the legacy username key is absent");

// Dev Commands must expose and execute the Global Notice command.
assert.ok(dev.includes("['/globalnotice [text|clear]'"),
  "Dev Commands must list /globalnotice");
assert.ok(dev.includes("case '/globalnotice':"),
  "The command dispatcher must route /globalnotice");
assert.ok(dev.includes("const clearRequested=raw.toLowerCase()==='clear'")&&
  dev.includes("body=clearRequested?{action:'global_notice_clear'}:{action:'global_notice_set',text:raw}"),
  "The Global Notice command must publish text and explicitly clear it with the clear argument");
for(const [command,clearAction,setAction] of [
  ['/sitebanner','site_banner_clear','site_banner_set'],
  ['/globalmessage','global_message_clear','global_message_set'],
  ['/broadcast','broadcast_clear','broadcast_set'],
  ['/globalbadge','global_badge_clear','global_badge_set']
]){
  assert.ok(dev.includes("body=clearRequested?{action:'"+clearAction+"'}:{action:'"+setAction+"',text:raw}"),
    command+' must support explicit clear and set actions');
}
assert.ok(dev.includes('function promptCommandArgs(name,command)')&&
  dev.includes('return value===null?null:String(value).trim();'),
  'Dev Commands must treat cancelling an argument prompt as cancellation, not an empty command');
assert.ok(dev.includes("SITE_STATE_GLOBAL_MUTATIONS.has(command)") &&
  dev.includes("API+'/api/admin/site-state'"),
  "Global Notice must use the authenticated site-state mutation endpoint");
assert.equal(
  [...dev.matchAll(/function setGlobalToggleState\(command,args,on\)/g)].length,
  1,
  "Only one setGlobalToggleState implementation may exist; duplicate declarations silently override the correct version"
);

// A successful mutation must replace the five-minute stale cache with the
// server's newly returned snapshot and notify the live page immediately.
assert.ok(dev.includes("function publishSharedSiteStateSnapshot(data)"),
  "Dev Commands must publish the server-returned site-state snapshot");
assert.ok(dev.includes("window.__COSMIC_SITE_STATE_REQUEST_CACHE__={") &&
  dev.includes("updatedAt:Date.now()") &&
  dev.includes("window.dispatchEvent(new CustomEvent('cosmic-site-state-updated'"),
  "Fresh state must replace the shared cache and announce the update");
assert.ok(dev.includes("if(publishSharedSiteStateSnapshot(data)) renderGlobalState(data)") &&
  dev.includes("await syncGlobalState()"),
  "A successful global command must render the returned state before syncing other controls");

// The shared banner and notification toast runtime must both consume the
// same immediate event rather than waiting for the five-minute polling timer.
assert.ok(globalState.includes("window.addEventListener('cosmic-site-state-updated'") &&
  !globalState.includes("renderMessages(data)") &&
  globalState.includes("renderExtras(data)") &&
  !globalState.includes("cosmic-global-message-stack"),
  "Legacy global-state keeps badges/countdowns but does not duplicate the shared notification toast popups");
assert.ok(toasts.includes("function globals(site)") &&
  toasts.includes("['global_notice','Global Notice'") &&
  toasts.includes("['site_banner','Site Banner'"),
  "The shared toast runtime owns public Global Notice and Site Banner popups");
assert.ok(toasts.includes("window.addEventListener('cosmic-site-state-updated'") &&
  toasts.includes("lastPublicPoll=0") &&
  toasts.includes("pollPublic(snapshot).catch(()=>{})"),
  "Public-notice toasts must refresh immediately from the latest global state snapshot");

// Confirm the full server-side request path: signed developer session,
// admin route, Durable Object action, and persistent state write.
const adminSiteRoute = worker.slice(
  worker.indexOf("async function handleAdminSiteState(request, env)"),
  worker.indexOf("async function handleAdminAccounts(request, env)")
);
assert.ok(adminSiteRoute.includes("verifyAdminSession(request, env)") &&
  adminSiteRoute.includes("new URL('/admin-site-state', request.url)"),
  "The admin site-state route must verify a developer session before forwarding");
assert.ok(worker.includes("if (url.pathname === '/api/admin/site-state') return handleAdminSiteState(request, env)"),
  "The Worker router must expose /api/admin/site-state");
const noticeWrite = worker.slice(
  worker.indexOf("async adminSharedState(request)"),
  worker.indexOf("\n  async ", worker.indexOf("async adminSharedState(request)") + 10)
);
assert.ok(noticeWrite.includes("action==='global_notice_set'") &&
  noticeWrite.includes("global[key]={text,created_at:now}") &&
  noticeWrite.includes("await this.sharedStateWrite(state)"),
  "The Durable Object must persist Global Notice text to shared global state");
assert.ok(worker.includes("username !== COSMIC_DEVELOPER_USERNAME") &&
  worker.includes("payload.username !== COSMIC_DEVELOPER_USERNAME"),
  "Developer login and mutation authorization must remain owner-account restricted");

// Every deployment must version root-relative and nested Dev Tools script URLs.
// The root index currently uses scripts/...; game pages use ../../scripts/....
const deployRewriteLine = workflow.split("\n").find(line => line.includes("script_pat=re.compile"));
assert.ok(deployRewriteLine && deployRewriteLine.includes("(?:\\.\\./)*scripts/"),
  "The deploy-time script rewrite must match zero or more ../ segments, including root scripts");
assert.ok(workflow.includes("'cosmic-dev-tools.js':build_tag"),
  "cosmic-dev-tools.js must be in the deployment cache-busting asset map");
const rootScriptReference = '<script src="scripts/cosmic-dev-tools.js?build=dev-global"></script>';
const nestedScriptReference = '<script src="../../scripts/cosmic-dev-tools.js?build=dev-commands-v5"></script>';
const simulateDeployVersion = (html, buildTag) => html.replace(
  /((?:\.\.\/)*scripts\/([^"' ]+?\.js))(?:\?[^"']*)?(?=["'])/g,
  (match, prefix, file) => /(^|\/)scripts\//.test(prefix)
    ? prefix + "?build=" + buildTag
    : match
);
assert.ok(simulateDeployVersion(rootScriptReference, "testbuild").includes("scripts/cosmic-dev-tools.js?build=testbuild"),
  "A root-relative Dev Tools script reference must receive the current build tag");
assert.ok(simulateDeployVersion(nestedScriptReference, "testbuild").includes("../../scripts/cosmic-dev-tools.js?build=testbuild"),
  "A nested game Dev Tools script reference must receive the current build tag");
assert.ok(dev.includes("window.top.postMessage({type:'cosmic-site-state-updated',detail:data},location.origin)"),
  "Dev Commands in a same-origin iframe must relay updated site state to the top-level notification host");
assert.ok(dev.includes("top:14px")&&dev.includes("bottom:auto")&&dev.includes("z-index:2147483647"),
  "Dev Command feedback must render at the top of the page above other overlays");
assert.ok(dev.includes("showToast(successText)")&&dev.includes("Global Notice published.")&&dev.includes("Global Notice cleared."),
  "successful Global Notice commands must show an immediate top-of-page confirmation");
assert.ok(index.includes("scripts/cosmic-dev-tools.js?build=dev-global"),
  "The root Command Center must keep its Dev Tools script reference for deploy rewriting");

const toastStart=dev.indexOf("function showToast(message)");
const toastEnd=dev.indexOf("\n  async function adminToken",toastStart);
assert.ok(toastStart>=0&&toastEnd>toastStart,"Dev Commands must have a shared toast implementation");
const toastSource=dev.slice(toastStart,toastEnd);
assert.ok(toastSource.includes("top:14px")&&toastSource.includes("bottom:auto")&&toastSource.includes("z-index:2147483647"),
  "Dev Command popups must be pinned visibly to the top of the page above other overlays");
assert.ok(toastSource.includes("aria-live','polite'")&&toastSource.includes("role','status'"),
  "Dev Command popups must be announced accessibly");
const globalCommandStart=dev.indexOf("async function globalCommand(command,args='')");
const globalCommandEnd=dev.indexOf("\n  async function runCommand",globalCommandStart);
const globalCommandSource=dev.slice(globalCommandStart,globalCommandEnd);
assert.ok(globalCommandSource.includes("showToast(successText)")&&globalCommandSource.includes("Global Notice published.")&&
  globalCommandSource.includes("Global Notice cleared."),
  "Successful Global Notice set and clear commands must show a top-of-page confirmation");
assert.ok(dev.includes("window.top.postMessage({type:'cosmic-dev-toast',message:t.textContent},location.origin)"),
  "Dev Command feedback from a same-origin frame must be relayed to the visible top-level page");
assert.ok(toasts.includes("function showRelayedDevToast(message)") &&
  toasts.includes("message?.type==='cosmic-dev-toast'"),
  "the top-level notification runtime must render relayed Dev Command feedback");
assert.ok(globalCommandSource.includes("if(!['/globalnotice','/clearnotice','/sitebanner','/globalmessage','/broadcast'].includes(command))"),
  "notice mutations must not open a blocking JSON modal over their own popup");
console.log("Cosmic Dev Commands, Global Notice persistence, immediate refresh, and root/nested cache-busting tests passed.");
