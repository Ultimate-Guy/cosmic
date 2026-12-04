import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { webcrypto } from 'node:crypto';

const workerSource = fs.readFileSync('worker.js', 'utf8');
const chat = fs.readFileSync('scripts/cosmic-chat.js', 'utf8');
const start = chat.indexOf('  function startVoicePolling(){');
const end = chat.indexOf('\n  function toggleVoiceMute()', start);
assert.ok(start >= 0 && end > start);
let callback, polls = 0, now = 100000;
const state = { voice: { callId: 'call', pc: {connectionState: 'connecting'} } };
const document = { visibilityState: 'visible' };
const install = new Function('state', 'document', 'clearInterval', 'setInterval', 'pollVoiceCall', 'Date', chat.slice(start, end) + '\nreturn startVoicePolling;');
const startVoicePolling = install(state, document, () => {}, (fn, interval) => { callback = fn; assert.equal(interval, 1200); return 1; }, () => { polls++; }, {now: () => now});
startVoicePolling();
assert.equal(polls, 1, 'initial signaling poll is immediate');
callback();
assert.equal(polls, 2, 'connection setup stays responsive');
state.voice.pc.connectionState = 'connected';
now += 1200; callback();
assert.equal(polls, 2, 'connected call does not poll every 1.2 seconds');
now += 15000; callback();
assert.equal(polls, 3, 'connected call still checks for hangup and signals');
document.visibilityState = 'hidden'; now += 15000; callback();
assert.equal(polls, 3, 'hidden tab does not poll');
document.visibilityState = 'visible'; state.voice.pc.connectionState = 'disconnected'; callback();
assert.equal(polls, 4, 'connection recovery restores fast signaling');
assert.ok(chat.includes("if(document.visibilityState==='visible'&&!state.voice.callId)loadVoiceCalls().catch(()=>{});},20000)"), 'idle call checks are slower and do not duplicate active call polling');
assert.ok(workerSource.includes('if(now-(Number(session.last_seen_at)||0)>=300000)'), 'session activity writes are throttled without caching authentication');

// A valid Entry cookie must never make an invalid/unverifiable account token
// look authenticated or make an empty profile appear to be a real snapshot.
const code = 'test-entry-code', owner = 'test-owner-password';
const encoded = Buffer.from(JSON.stringify({v:2,exp:Date.now()+60000})).toString('base64url');
const key = await webcrypto.subtle.importKey('raw', new TextEncoder().encode('cosmic-entry-session-v2:'+owner), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
const signature = Buffer.from(await webcrypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded))).toString('base64url');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cosmic-quota-test-'));
try {
  const file = path.join(dir, 'worker.mjs');
  fs.writeFileSync(file, workerSource);
  const worker = (await import(pathToFileURL(file).href)).default;
  const env = {ENTRY_ACCESS_CODE:code, COSMIC_ADMIN_PASSWORD:owner, USERNAME_REGISTRY:{idFromName:()=>1,get:()=>({fetch:async()=>{throw new Error('quota');}})}};
  for (const cookie of ['', `study_session=${encoded}.${signature}`]) {
    const response = await worker.fetch(new Request('https://cosmic.test/api/cosmic-profile?username=example&account_token=invalid', {headers:cookie?{Cookie:cookie}:{}}), env);
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {ok:false,error:'cosmic-cloud-unavailable'});
  }
} finally { fs.rmSync(dir, {recursive:true,force:true}); }
console.log('Cosmic quota guard tests passed: voice polling and honest profile outage responses.');
