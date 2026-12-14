const scope = location.pathname.replace(/shell\.html$/, '');
const tag = scope.split('/')[2];
const parentOrigin = new URL(document.referrer || location.href).origin;
// The deployment's frame-ancestors policy admits only the trusted Cosmic origin.
// No credential ever crosses this window boundary.
let accepted = false;
// Delete visits' old controller cookie state on this dedicated origin. The
// pinned bundle never opens or writes this database again.
for (const name of ['__scramjet_controller', '$scramjet']) {
  try { indexedDB.deleteDatabase(name); } catch { /* storage may be disabled */ }
}

async function controlledWorker(registration) {
  const ready = await navigator.serviceWorker.ready;
  if (ready.scope !== registration.scope || ready.scope !== location.origin + scope) throw new Error('Wrong worker scope');
  const expected = new URL(`${scope}sw.js`, location.origin).href;
  const current = () => navigator.serviceWorker.controller?.scriptURL === expected && navigator.serviceWorker.controller;
  return current() || new Promise(resolve => {
    function claimed() {
      if (!current()) return;
      navigator.serviceWorker.removeEventListener('controllerchange', claimed);
      resolve(current());
    }
    navigator.serviceWorker.addEventListener('controllerchange', claimed);
    claimed();
  });
}
window.addEventListener('message', async event => {
  const {data, ports} = event;
  if (accepted || event.source !== parent || data?.type !== 'cosmic-runtime-open' || data.tag !== tag || ports.length !== 2) return;
  let url;
  try { url = new URL(data.url); } catch { return; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || !['scramjet','ultraviolet'].includes(data.engine)) return;
  accepted = true;
  const [transport, status] = ports;
  let reg;
  const cleanup = () => { void reg?.unregister(); };
  window.addEventListener('pagehide', cleanup, {once:true});
  status.onmessage = ({data}) => { if (data === 'close') cleanup(); };
  try {
    reg = await navigator.serviceWorker.register(`${scope}sw.js`,{scope});
    const ctl = await controlledWorker(reg);
    const progress = new MessageChannel();
    let fetched = false, loadedURL = null;
    let frame, prefix = `${scope}site/`;
    const iframe = document.createElement('iframe');
    iframe.referrerPolicy = 'no-referrer';
    iframe.sandbox = 'allow-scripts allow-same-origin allow-forms';
    if (data.engine === 'scramjet') {
      const controller = new $scramjetController.Controller({
        serviceworker:ctl, transport:cosmicPortTransport(transport),
        config:{prefix, wasmPath:'/vendor/scramjet.wasm', scramjetPath:'/vendor/scramjet.js', injectPath:'/vendor/controller.inject.js'},
        scramjetConfig:{flags:{rewriterLogs:false,debugSourceURL:false,sourcemaps:false}},
      });
      await controller.wait();
      frame = controller.createFrame(iframe);
      prefix = frame.prefix;
      if (!prefix.startsWith(`${scope}site/`) || !prefix.endsWith('/')) throw new Error('Wrong frame scope');
    }
    function reportRendered() {
      try {
        if (fetched && loadedURL?.startsWith(location.origin + prefix) && iframe.contentDocument?.body && iframe.contentWindow.location.href === loadedURL) status.postMessage('rendered');
      } catch { status.postMessage('failed'); }
    }
    iframe.addEventListener('load', () => {
      try { loadedURL = iframe.contentWindow.location.href; } catch { status.postMessage('failed'); return; }
      reportRendered();
      // User-followed document links start a fresh Cosmic navigation. Inline
      // scripts, subresources, redirects, and form submissions are not replayed.
      try {
        iframe.contentDocument?.addEventListener('click', event => {
          if (!event.isTrusted || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
          const anchor = event.target?.closest?.('a[href]');
          if (!anchor || anchor.hasAttribute('download')) return;
          const current = decodeURIComponent(iframe.contentWindow.location.pathname.slice(prefix.length));
          let destination = new URL(anchor.href, current);
          if (destination.origin === location.origin && destination.pathname.startsWith(prefix)) {
            destination = new URL(decodeURIComponent(destination.pathname.slice(prefix.length)) + destination.hash);
          }
          if (!['http:', 'https:'].includes(destination.protocol) || destination.username || destination.password) return;
          event.preventDefault();
          status.postMessage({type:'navigate',url:destination.href});
        }, true);
      } catch { /* non-document frame */ }
    });
    progress.port1.onmessage = ({data: result}) => {
      if (result === 'ready') {
        if (frame) frame.go(url.href);
        else iframe.src = prefix + encodeURIComponent(url.href);
        document.body.append(iframe);
      } else if (result === 'document') { fetched = true; reportRendered(); }
      else if (result === 'failed') status.postMessage('failed');
      // The cross-window port is kept until the attempt is superseded.
    };
    ctl.postMessage({type:'configure', engine:data.engine, prefix}, frame ? [progress.port2] : [transport,progress.port2]);
  } catch { status.postMessage('failed'); }
});
parent.postMessage({type:'cosmic-runtime-ready',tag}, parentOrigin === location.origin ? '*' : parentOrigin);
