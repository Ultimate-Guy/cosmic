// Isolated, read-only Neon staging probe. Never attach this to cosmicv2.
import { checkConnection } from './neon-connection.mjs';
const encoder = new TextEncoder();
const noStore = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const notFound = () => new Response('Not found', {status:404,headers:noStore});
async function matchesToken(expected, supplied) {
  if (typeof expected !== 'string' || expected.length < 32 || expected.length > 256 ||
      typeof supplied !== 'string' || supplied.length > 256) return false;
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', encoder.encode(expected)), crypto.subtle.digest('SHA-256', encoder.encode(supplied))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < x.length; i++) difference |= x[i] ^ y[i];
  return difference === 0;
}
export function createProbeWorker(probe = checkConnection) {
  return {
    async fetch(request, env) {
      const url = new URL(request.url);
      if (request.method !== 'POST' || url.pathname !== '/probe') return notFound();
      const header = request.headers.get('Authorization') || '';
      const token = header.startsWith('Bearer ') ? header.slice(7) : '';
      if (!(await matchesToken(env.NEON_CHECK_TOKEN, token))) return notFound();
      try {
        await probe(env.NEON_DATABASE_URL);
        return Response.json({ok:true}, {headers:noStore});
      } catch {
        // Do not echo the provider error, connection string, hostname or token.
        return Response.json({ok:false}, {status:503,headers:noStore});
      }
    }
  };
}
export default createProbeWorker();
