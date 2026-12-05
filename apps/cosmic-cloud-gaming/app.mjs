import { GAMES, ROUTES, CLOUD_ROUTE_STORAGE_KEY, chooseRoute, gameTarget } from './catalog.mjs';
import { NOTES_PROXY_OPTION_STORAGE_KEY, toProxyOptionUrl } from '../cosmic-pr-xy/notes-proxy-contract.mjs';
const $ = id => document.getElementById(id);
const grid = $('games-grid'), search = $('search'), frame = $('game-frame'), player = $('player'), route = $('route');
try {
  route.value = chooseRoute(localStorage.getItem(CLOUD_ROUTE_STORAGE_KEY) || localStorage.getItem(NOTES_PROXY_OPTION_STORAGE_KEY));
} catch (_) { route.value = chooseRoute(''); }
route.addEventListener('change', () => { try { localStorage.setItem(CLOUD_ROUTE_STORAGE_KEY, chooseRoute(route.value)); } catch (_) {} });
function launch(id) {
  const target = gameTarget(id), game = GAMES.find(item => item.id === id);
  if (!target || !game || !ROUTES.includes(route.value)) return;
  $('player-notice').textContent = 'Click inside the game to use your keyboard or controller. Controls, connectivity and session duration are determined by the streaming service.';
  $('player-name').textContent = game.name;
  frame.title = game.name + ' cloud session';
  // Direct must be explicitly selected; a failed proxy never falls back to it.
  // Both the provider and any selected proxy execute outside the Cosmic origin.
  frame.src = route.value === 'direct' ? target : toProxyOptionUrl(route.value, target);
  player.hidden = false;
  document.body.classList.add('playing');
  $('close').focus();
}
function render() {
  const q=search.value.trim().toLocaleLowerCase();
  const list=GAMES.filter(game => (game.name+' '+game.label).toLocaleLowerCase().includes(q));
  grid.replaceChildren();
  for (const game of list) {
    const button=document.createElement('button'); button.type='button'; button.className='game-card '+game.accent;
    const art=document.createElement('span'); art.className='game-art';
    const glow=document.createElement('span'); glow.className='game-glyph'; glow.textContent=game.glyph;
    const number=document.createElement('span'); number.className='game-number'; number.textContent=String(GAMES.indexOf(game)+1).padStart(2,'0');
    art.append(glow,number);
    const details=document.createElement('span'); details.className='game-details';
    const name=document.createElement('strong'); name.textContent=game.name;
    const label=document.createElement('small'); label.textContent=game.label;
    const arrow=document.createElement('span'); arrow.className='card-arrow'; arrow.textContent='↗';
    details.append(name,label,arrow); button.append(art,details); button.addEventListener('click',()=>launch(game.id)); grid.append(button);
  }
  $('empty').hidden=list.length>0;
}
search.addEventListener('input',render);
$('featured-play').addEventListener('click',()=>launch('roblox'));
$('close').addEventListener('click',()=>{ frame.src='about:blank'; player.hidden=true; document.body.classList.remove('playing'); $('featured-play').focus(); });
$('focus').addEventListener('click',()=>frame.focus());
$('fullscreen').addEventListener('click',async()=>{ try { if(document.fullscreenElement) await document.exitFullscreen(); else await $('player').requestFullscreen(); } catch (_) {} });
render();
