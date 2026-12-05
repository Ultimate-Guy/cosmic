import { HOME_URL, ROBLOX_URL, CLOUD_ROUTE_STORAGE_KEY, chooseRoute } from './catalog.mjs';
import { NOTES_PROXY_OPTION_STORAGE_KEY, toProxyOptionUrl } from '../cosmic-pr-xy/notes-proxy-contract.mjs';

const $ = id => document.getElementById(id);
if (window.parent !== window) document.body.classList.add('embedded');
const frame = $('game-frame');
const route = $('route');
const status = $('status');
let activeRoute = '';
let currentTarget = HOME_URL;

try {
  route.value = chooseRoute(localStorage.getItem(CLOUD_ROUTE_STORAGE_KEY) || localStorage.getItem(NOTES_PROXY_OPTION_STORAGE_KEY));
} catch (_) {
  route.value = chooseRoute('');
}

function launch(target) {
  // Only the two fixed provider URLs above can be launched from this UI. The
  // selected proxy stays on its own origin; never fall back to direct access.
  if (target !== HOME_URL && target !== ROBLOX_URL) return;
  activeRoute = chooseRoute(route.value);
  currentTarget = target;
  frame.src = toProxyOptionUrl(activeRoute, target);
  status.textContent = `Opening via ${route.selectedOptions[0].textContent}. The provider controls the game session.`;
}

route.addEventListener('change', () => {
  try { localStorage.setItem(CLOUD_ROUTE_STORAGE_KEY, chooseRoute(route.value)); } catch (_) {}
  status.textContent = route.value === activeRoute
    ? `Using ${route.selectedOptions[0].textContent}.`
    : 'Connection selected. Choose Open site or Roblox to start a new session.';
});
$('home').addEventListener('click', () => launch(HOME_URL));
$('roblox').addEventListener('click', () => launch(ROBLOX_URL));
$('restart').addEventListener('click', () => {
  if (confirm('Restart this page? Your current cloud session may end.')) launch(currentTarget);
});
$('focus').addEventListener('click', () => frame.focus());
$('fullscreen').addEventListener('click', async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('player').requestFullscreen();
  } catch (_) {
    status.textContent = 'Fullscreen is not available in this browser.';
  }
});
launch(HOME_URL);
