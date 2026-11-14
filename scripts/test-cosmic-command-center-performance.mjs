import assert from 'node:assert/strict';
import fs from 'node:fs';

const commandCenter=fs.readFileSync('scripts/cosmic-command-center.js','utf8');
assert.ok(commandCenter.includes('function updateFeaturedCard()'),
  'Command Center has a targeted featured-card update function');
assert.ok(commandCenter.includes("document.getElementById('cc-next').onclick=()=>{featured++;updateFeaturedCard()}"),
  'manual Next updates the featured card without rendering the entire page');
assert.ok(commandCenter.includes("setInterval(()=>{if(document.visibilityState==='visible'&&items.length>1){featured++;updateFeaturedCard()}},45000)"),
  'automatic featured rotation is visibility-aware and updates only the featured card');
assert.ok(!commandCenter.includes("setInterval(()=>{if(items.length>1){featured=(featured+1)%items.length;render()}},7000)"),
  'the seven-second full-page DOM rebuild loop is removed');

console.log('Cosmic Command Center interaction/performance regression tests passed.');
