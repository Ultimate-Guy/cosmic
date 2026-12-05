// Fixed destinations only. The embedded provider and proxy are third parties.
export const PROVIDER_ORIGIN = 'https://nowgg.fun';
export const HOME_URL = PROVIDER_ORIGIN + '/';
export const ROBLOX_URL = PROVIDER_ORIGIN + '/apps/a/19900/b.html';
export const ROUTES = Object.freeze(['futurniture', 'mnm', 'query', 'cosmic']);
export const CLOUD_ROUTE_STORAGE_KEY = 'cosmicCloudGamingRouteV1';
export function chooseRoute(value) {
  return ROUTES.includes(value) ? value : 'futurniture';
}
