import init, {EpoxyClient, EpoxyClientOptions} from './wisp-vendor/epoxy.mjs';
import {validMemberProtocol} from './wisp-navigation.mjs';

self.addEventListener('message', async event => {
  const {relay, protocol} = event.data;
  const [port] = event.ports;
  const endpoint = new URL(relay);
  if (!port || !validMemberProtocol(protocol) || endpoint.protocol !== 'wss:' || endpoint.pathname !== '/wisp/' ||
      endpoint.username || endpoint.password || endpoint.search || endpoint.hash) return;
  try {
    await init();
    const options = new EpoxyClientOptions();
    options.wisp_v2 = false;
    options.websocket_protocols = ['wisp', protocol];
    options.redirect_limit = 0;
    const client = new EpoxyClient(endpoint.href, options);
    let inFlight = 0;
    port.onmessage = async ({data, ports}) => {
      const reply = ports[0];
      if (!reply) return;
      if (inFlight >= 16) { reply.postMessage(null); reply.close(); return; }
      inFlight++;
      try {
        const url = new URL(data.url);
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password ||
            (url.port && !['80', '443'].includes(url.port)) || url.hostname === endpoint.hostname || (data.body?.byteLength ?? 0) > 16 * 1024 * 1024) throw new Error();
        const headers = Object.create(null);
        for (const [key, value] of new Headers(data.headers)) {
          if (!['sec-websocket-protocol', 'proxy-authorization', 'connection', 'upgrade', 'host'].includes(key)) headers[key] = value;
        }
        const res = await client.fetch(url.href, {method:data.method, headers, body:data.body, redirect:'manual'});
        // Bound the buffered IPC response; oversized bodies fail closed.
        const chunks = [];
        let size = 0;
        if (res.body) {
          const reader = res.body.getReader();
          for (;;) {
            const {value, done} = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 32 * 1024 * 1024) { await reader.cancel(); throw new Error(); }
            chunks.push(value);
          }
        }
        const bytes = new Uint8Array(size);
        let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk,offset); offset += chunk.byteLength; }
        const body = bytes.buffer;
        reply.postMessage({status:res.status, statusText:res.statusText, rawHeaders:res.rawHeaders ?? Object.fromEntries(res.headers), body}, [body]);
      } catch {
        // Dependency errors are not exposed: they can include handshake details.
        reply.postMessage(null);
      } finally { inFlight--; reply.close(); }
    };
  } catch { port.close(); }
}, {once:true});
