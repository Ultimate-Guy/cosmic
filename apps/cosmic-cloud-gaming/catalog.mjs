// Fixed provider destinations only; every launch still uses the selected Pr-xy.
export const PROVIDER_ORIGIN = 'https://nowgg.fun';
export const ROBLOX_URL = PROVIDER_ORIGIN + '/apps/a/19900/b.html';
export const CLOUD_GAMES = Object.freeze([
  {id:'roblox', name:'Roblox', url:ROBLOX_URL},
  {id:'stumble', name:'Stumble Guys', url:PROVIDER_ORIGIN + '/apps/a/10011/b.html'},
  {id:'fortnite', name:'Fortnite', url:PROVIDER_ORIGIN + '/apps/aptoide/5874/aptoide.html?deep_link=aptoidesearch://com.epicgames.fortnite'},
  {id:'cod', name:'Call of Duty Mobile', url:PROVIDER_ORIGIN + '/apps/a/10008/b.html'},
  {id:'melon', name:'Melon Sandbox', url:PROVIDER_ORIGIN + '/apps/playducky/7199/melon-sandbox.html'},
  {id:'aptoide', name:'Aptoide', url:PROVIDER_ORIGIN + '/apps/aptoide/5874/aptoide.html'},
  {id:'android', name:'Android', url:PROVIDER_ORIGIN + '/apps/uncube/7074/now.html'},
  {id:'cookie', name:'Cookie Run', url:PROVIDER_ORIGIN + '/apps/a/10019/b.html'},
  {id:'geometry', name:'Geometry Dash', url:PROVIDER_ORIGIN + '/apps/robtop-games/1400/geometry-dash.html'},
  {id:'rocket', name:'Rocket League', url:PROVIDER_ORIGIN + '/apps/psyonix-studios/4656/rocket-league.html'},
  {id:'minecraft', name:'Minecraft Trial', url:PROVIDER_ORIGIN + '/apps/aptoide/5874/aptoide.html?deep_link=aptoidesearch://com.mojang.minecrafttrialpe'}
].map(Object.freeze));
export const ROUTES = Object.freeze(['futurniture', 'mnm', 'query', 'cosmic']);
export const CLOUD_ROUTE_STORAGE_KEY = 'cosmicCloudGamingRouteV1';
export function chooseRoute(value) {
  return ROUTES.includes(value) ? value : 'futurniture';
}
