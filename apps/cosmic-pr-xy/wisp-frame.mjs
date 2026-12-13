// No member credential is sent to the rewriter origin. It receives only a
// session-bound request port; the Cosmic worker owns the Wisp connection.
export function startWispFrame(frame, {url, route, protocol, engine, signal}, onNavigate) {
  return new Promise((resolve, reject) => {
    const tag = crypto.randomUUID();
    const transport = new Worker(new URL('./wisp-transport-worker.mjs', import.meta.url), {type:'module'});
    const pipe = new MessageChannel();
    const status = new MessageChannel();
    const stop = () => {
      window.removeEventListener('message', ready);
      transport.terminate();
      status.port1.postMessage('close');
      status.port1.close();
      frame.remove();
      reject(new Error('Navigation stopped'));
    };
    function ready(event) {
      if (event.origin !== route.runtime || event.source !== frame.contentWindow || event.data?.type !== 'cosmic-runtime-ready' || event.data?.tag !== tag) return;
      window.removeEventListener('message', ready);
      event.source.postMessage({type:'cosmic-runtime-open', tag, url, engine}, route.runtime, [pipe.port2, status.port2]);
    }
    signal.addEventListener('abort', stop, {once:true});
    status.port1.onmessage = event => {
      if (event.data === 'rendered') resolve();
      if (event.data === 'failed') reject(new Error('Runtime failed'));
      if (!signal.aborted && event.data?.type === 'navigate') onNavigate?.(event.data.url);
    };
    transport.addEventListener('error', event => { event.preventDefault(); reject(new Error('Transport unavailable')); }, {once:true});
    window.addEventListener('message', ready);
    transport.postMessage({relay:route.relay, protocol}, [pipe.port1]);
    frame.sandbox = 'allow-scripts allow-same-origin allow-forms';
    frame.referrerPolicy = 'no-referrer';
    frame.src = `${route.runtime}/session/${tag}/shell.html`;
  });
}
