import assert from 'node:assert/strict';
import fs from 'node:fs';

const studio = fs.readFileSync('cosmic-studio.html', 'utf8');
const appShell = fs.readFileSync('apps/app.html', 'utf8');
const gameShell = fs.readFileSync('pages/lessons/game-shell.html', 'utf8');
const gameGuard = fs.readFileSync('scripts/game-guard.js', 'utf8');
const wrapperControls = fs.readFileSync('scripts/cosmic-wrapper-controls.js', 'utf8');
const chat = fs.readFileSync('chat.html', 'utf8');
const featureClient = fs.readFileSync('scripts/cosmic-features.js', 'utf8');
const devCommands = fs.readFileSync('scripts/cosmic-dev-tools.js', 'utf8');
const header = studio.slice(studio.indexOf('<header>'), studio.indexOf('</header>') + '</header>'.length);

assert.ok(header.includes('id="studio-home-link"'), 'Studio header must provide a Home link');
assert.ok(header.includes('href="./pages/lessons/lessons.html"'), 'Studio Home must return to the Games library on both deployment targets');
assert.ok(header.includes('aria-label="Return to Cosmic Games"') && header.includes('>← Games</a>'), 'Studio Home must clearly identify the Games destination');
assert.ok(header.indexOf('id="studio-home-link"') < header.indexOf('id="refresh"'), 'Home link should be in the visible header toolbar before Refresh');
assert.ok(studio.includes('.home-link:focus-visible'), 'Home link must have a visible keyboard focus indicator');
assert.ok(studio.includes('.home-link:hover,.home-link:focus-visible'), 'Home link must retain the Studio toolbar styling');
assert.ok(appShell.includes("location.href='../pages/lessons/lessons.html'") && appShell.includes('aria-label="Return to Cosmic Games"'), 'standalone app Home must return to Games');
assert.ok(gameShell.includes('const home=defaultHome;') && gameShell.includes("marker+'lessons.html'"), 'in-game Home must always return to Games');
assert.ok(gameGuard.includes("return window.location.origin + prefix + marker + 'lessons.html';"), 'game guard Home must return to Games');
assert.ok(wrapperControls.includes("location.href = cosmicRoot() + 'pages/lessons/lessons.html';"), 'wrapper Home must return to Games');
assert.ok(chat.includes('href="pages/lessons/lessons.html"'), 'Chat Home must return to Games');
assert.ok(featureClient.includes("'pages/lessons/lessons.html';"), 'Feature Center Back/Home must return to Games');
assert.ok(devCommands.includes("case '/home': return location.href=location.origin+(location.hostname.endsWith('.github.io')?'/cosmic/pages/lessons/lessons.html':'/pages/lessons/lessons.html');"), 'developer /home command must return to Games');
console.log('All Cosmic Home destinations point to the Games library.');
