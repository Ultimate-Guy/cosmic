#!/usr/bin/env node
// Test the restored Construct offline message adapter without a service worker.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const source = fs.readFileSync('pages/lessons/Bad Time Simulator/offlineClient.js', 'utf8');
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
