// Curated, fixed launch paths; never send arbitrary user-supplied URLs to a proxy.
export const PROVIDER_ORIGIN = 'https://nowgg.fun';
export const GAMES = Object.freeze([
  {id:'roblox', name:'Roblox', label:'Explore together', accent:'coral', glyph:'◈', path:'/apps/a/19900/b.html'},
  {id:'stumble', name:'Stumble Guys', label:'Race & survive', accent:'violet', glyph:'✦', path:'/apps/a/10011/b.html'},
  {id:'fortnite', name:'Fortnite', label:'Battle & build', accent:'blue', glyph:'⌁', path:'/apps/aptoide/5874/aptoide.html?deep_link=aptoidesearch://com.epicgames.fortnite'},
  {id:'cod', name:'Call of Duty', label:'Action & adventure', accent:'green', glyph:'◎', path:'/apps/a/10008/b.html'},
  {id:'melon', name:'Melon Sandbox', label:'Create & explore', accent:'orange', glyph:'✳', path:'/apps/playducky/7199/melon-sandbox.html'},
  {id:'geometry', name:'Geometry Dash', label:'Rhythm & reflexes', accent:'pink', glyph:'▰', path:'/apps/robtop-games/1400/geometry-dash.html'},
  {id:'rocket', name:'Rocket League', label:'Cars & competition', accent:'blue', glyph:'◉', path:'/apps/psyonix-studios/4656/rocket-league.html'},
  {id:'minecraft', name:'Minecraft Trial', label:'Build & discover', accent:'green', glyph:'◆', path:'/apps/aptoide/5874/aptoide.html?deep_link=aptoidesearch://com.mojang.minecrafttrialpe'},
  {id:'cookie', name:'CookieRun', label:'Run & collect', accent:'orange', glyph:'✧', path:'/apps/a/10019/b.html'},
  {id:'android', name:'Android launcher', label:'Explore more apps', accent:'violet', glyph:'▦', path:'/apps/uncube/7074/now.html'}
]);
export const ROUTES = Object.freeze(['direct','futurniture','mnm','query','cosmic']);
export const CLOUD_ROUTE_STORAGE_KEY = 'cosmicCloudGamingRouteV1';
export function gameTarget(id) {
  const game = GAMES.find(item => item.id === id);
  return game ? new URL(game.path, PROVIDER_ORIGIN).href : null;
}
export function chooseRoute(value) {
  return ROUTES.includes(value) ? value : 'futurniture';
}
