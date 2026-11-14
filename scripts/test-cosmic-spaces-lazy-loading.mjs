import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const source=await readFile(new URL('./cosmic-spaces.js',import.meta.url),'utf8');

assert.ok(source.includes("function loadVisibleFrames(){"),
  'Spaces must have a single on-demand iframe activation path');
assert.ok(source.includes("if(!root||!root.classList.contains('show'))return;"),
  'hidden Spaces must never start saved external pages');
assert.ok(source.includes("frame.dataset.cosmicSrc=x.url;"),
  'restored windows must retain their intended URL without navigating immediately');
assert.ok(source.includes("frame.dataset.cosmicLoaded='1';\n  frame.src=url;"),
  'a frame must navigate only when the visible Spaces overlay is opened');
assert.ok(source.includes("root.appendChild(dock);\n loadVisibleFrames();"),
  'rendering loads frames only if the Spaces root is already visible');
assert.ok(source.includes("root.classList.add('show');loadVisibleFrames()"),
  'explicitly showing Spaces activates the deferred pages');
assert.ok(source.includes("if(applied)root.classList.add('show');\n render();"),
  'an explicitly pending workspace restore is visible before its windows are loaded');
assert.ok(!source.includes("w.querySelector('.cs-frame').src=x.url"),
  'render must not navigate every restored iframe unconditionally');

console.log('Cosmic Spaces lazy iframe restore checks passed.');
