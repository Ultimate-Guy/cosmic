import { GAMES, ROUTES, chooseRoute, gameTarget } from './catalog.mjs';
import { NOTES_PROXY_OPTION_STORAGE_KEY, toProxyOptionUrl } from '../cosmic-pr-xy/notes-proxy-contract.mjs';
import { SELF_HOSTED_STREAM_URL, selfHostedTarget } from './self-host.mjs';
const $ = id => document.getElementById(id);
const grid = $('games-grid'), search = $('search'), frame = $('game-frame'), player = $('player'), route = $('route');
try { route.value = chooseRoute(localStorage.getItem(NOTES_PROXY_OPTION_STORAGE_KEY)); } catch (_) { route.value = chooseRoute(''); }
route.addEventListener('change', () => { try { localStorage.setItem(NOTES_PROXY_OPTION_STORAGE_KEY, chooseRoute(route.value)); } catch (_) {} });
function launch(id) {
  const target = gameTarget(id), game = GAMES.find(item => item.id === id);
  if (!target || !game || !ROUTES.includes(route.value)) return;
  $('player-notice').textContent = 'Click inside the game to use your keyboard or controller. Controls, connectivity and session duration are determined by the streaming service.';
  $('player-name').textContent = game.name;
  frame.title = game.name + ' cloud session';
  // The proxy and game execute on their own origin, not the Cosmic origin.
  // Never silently fall back to a direct connection if the proxy fails.
  frame.src = toProxyOptionUrl(route.value, target);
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
const selfHost = selfHostedTarget(SELF_HOSTED_STREAM_URL);
if (selfHost) {
  $('self-host-play').disabled = false;
  $('self-host-status').textContent = 'Connects directly to your configured host, not through the selected proxy. Sign in only if you trust its operator.';
  $('self-host-play').addEventListener('click',()=>{
    $('player-name').textContent = 'Your streaming host';
    $('player-notice').textContent = 'Direct connection to your configured host. Availability, security and controls depend on your host and network.';
    frame.title = 'Your streaming host';
    frame.src = selfHost;
    player.hidden = false;
    document.body.classList.add('playing');
    $('close').focus();
  });
}
$('close').addEventListener('click',()=>{ frame.src='about:blank'; player.hidden=true; document.body.classList.remove('playing'); $('featured-play').focus(); });
$('focus').addEventListener('click',()=>frame.focus());
$('fullscreen').addEventListener('click',async()=>{ try { if(document.fullscreenElement) await document.exitFullscreen(); else await $('player').requestFullscreen(); } catch (_) {} });
render();
