import { CLOUD_GAMES, CLOUD_ROUTE_STORAGE_KEY, chooseRoute } from './catalog.mjs?v=2';
import { NOTES_PROXY_OPTION_STORAGE_KEY, toProxyOptionUrl } from '../cosmic-pr-xy/notes-proxy-contract.mjs?v=cosmic-prxy-v23';

const allowed = await window.CosmicOwnerApps?.getCloudGaming();
if (allowed) {
  document.title = 'Cosmic Cloud Gaming';
  document.getElementById('player').hidden = false;
  const revoke = () => {
    document.title = 'Cosmic App';
    document.getElementById('player').hidden = true;
    document.getElementById('game-frame').removeAttribute('src');
  };
  window.addEventListener('cosmic-account-logged-out', revoke);
  window.addEventListener('cosmic-account-changed', revoke);
  window.addEventListener('storage', event => { if (event.key === 'cosmicCloudAccountV1') revoke(); });
const $ = id => document.getElementById(id);
if (window.parent !== window) document.body.classList.add('embedded');
const frame = $('game-frame');
const route = $('route');
const status = $('status');
let activeRoute = '';
let currentGame = null;

try {
  route.value = chooseRoute(localStorage.getItem(CLOUD_ROUTE_STORAGE_KEY) || localStorage.getItem(NOTES_PROXY_OPTION_STORAGE_KEY));
} catch (_) {
  route.value = chooseRoute('');
}

function showLibrary() {
  $('cover').hidden = false;
  $('library').hidden = false;
  $('connecting').hidden = true;
  $('resume').hidden = !currentGame;
  status.textContent = currentGame ? 'Choose a game or return to your current session.' : 'Choose a game to start a session.';
}
function showGame() {
  if (!currentGame) return;
  $('cover').hidden = true;
  frame.focus();
}
function launch(game) {
  // This is a fixed allowlist, not an arbitrary URL or direct-provider route.
  if (!CLOUD_GAMES.includes(game)) return;
  activeRoute = chooseRoute(route.value);
  currentGame = game;
  $('cover').hidden = false;
  $('library').hidden = true;
  $('connecting').hidden = false;
  $('cover-title').textContent = 'Connecting to ' + game.name;
  frame.src = toProxyOptionUrl(activeRoute, game.url);
  status.textContent = `Opening via ${route.selectedOptions[0].textContent}. The provider controls the game session.`;
}
route.addEventListener('change', () => {
  try { localStorage.setItem(CLOUD_ROUTE_STORAGE_KEY, chooseRoute(route.value)); } catch (_) {}
  status.textContent = route.value === activeRoute
    ? `Using ${route.selectedOptions[0].textContent}.`
    : 'Connection selected. Choose a game or restart to use it.';
});
$('home').addEventListener('click', showLibrary);
$('roblox').addEventListener('click', () => launch(CLOUD_GAMES.find(game=>game.id==='roblox')));
document.querySelectorAll('[data-cloud-game]').forEach(button => {
  button.addEventListener('click', () => launch(CLOUD_GAMES.find(game => game.id === button.dataset.cloudGame)));
});
$('restart').addEventListener('click', () => {
  if (currentGame && confirm('Restart this page? Your current cloud session may end.')) launch(currentGame);
});
$('show-game').addEventListener('click', showGame);
$('resume').addEventListener('click', showGame);
$('focus').addEventListener('click', showGame);
$('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('player').requestFullscreen();
  } catch (_) {
    status.textContent = 'Fullscreen is not available in this browser.';
  }
});
showLibrary();

}
