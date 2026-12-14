// No member credential is sent to the rewriter origin. It receives only a
// session-bound request port; the Cosmic worker owns the Wisp connection.
export function startWispFrame(frame, {url, route, protocol, engine, signal}, onNavigate) {
  return new Promise((resolve, reject) => {
    const tag = crypto.randomUUID();
    const transport = new Worker(new URL('./wisp-transport-worker.mjs?v=43', import.meta.url), {type:'module'});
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

// A sandboxed wrapper allows only the destination origin (including during
// redirects). An iframe load event does not prove a cross-origin page rendered.
export function startDirectFrame(frame, target, signal) {
  const escape = value => value.replace(/[&"<>]/g, char => ({'&':'&amp;','"':'&quot;','<':'&lt;','>':'&gt;'}[char]));
  if (signal.aborted) throw new Error('Navigation stopped');
  signal.addEventListener('abort', () => frame.remove(), {once:true});
  frame.sandbox = '';
  frame.referrerPolicy = 'no-referrer';
  frame.credentialless = true;
  frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src ${escape(target.origin)}; style-src 'unsafe-inline'"><meta name="referrer" content="no-referrer"><body style="margin:0"><iframe title="Direct destination" sandbox credentialless referrerpolicy="no-referrer" src="${escape(target.href)}" style="border:0;width:100%;height:100vh"></iframe>`;
}
