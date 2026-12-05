#!/usr/bin/env node
// Test the restored Construct offline message adapter without a service worker.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync('pages/lessons/Bad Time Simulator/offlineClient.js', 'utf8');
const html = fs.readFileSync('pages/lessons/Bad Time Simulator/index.html', 'utf8');
assert.ok(html.includes('/ugs-cdn/gh/nbjrkzddz/5yrgdegfwfew4@d3772e576f5a2ad716d32ace9c7e5b94f59ded9e/bigfoot/g/gfiles/gfiles/html5/sans-fight/'), 'game assets use the pinned source via Cosmic');
assert.ok(html.includes('src="c2runtime.js"') && html.includes('src="jquery-3.4.1.min.js"') && html.includes('src="offlineClient.js"'), 'matching runtime and client must load from that source');
assert.ok(!html.includes('arc.io/widget') && !html.includes('bobydob/JSEngine'), 'unrelated widget and mismatched runtime are absent');
let channel;
class BroadcastChannel {
  constructor(name) { this.name = name; channel = this; }
}
const browser = {window: {}, BroadcastChannel};
vm.runInNewContext(source, browser);
assert.equal(channel.name, 'offline');
const seen = [];
const first = {data: 'before'};
const second = {data: 'after'};
channel.onmessage(first);
browser.window.OfflineClientInfo.SetMessageCallback(event => seen.push(event));
channel.onmessage(second);
assert.deepEqual(seen, [first, second]);
const noChannel = {window: {}};
vm.runInNewContext(source, noChannel);
assert.equal(typeof noChannel.window.OfflineClientInfo.SetMessageCallback, 'function');
console.log('Bad Time Simulator offline client tests passed');
