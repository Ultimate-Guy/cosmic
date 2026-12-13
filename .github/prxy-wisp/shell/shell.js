const scope = location.pathname.replace(/shell\.html$/, '');
const tag = scope.split('/')[2];
const parentOrigin = new URL(document.referrer || location.href).origin;
// The deployment's frame-ancestors policy admits only the trusted Cosmic origin.
// No credential ever crosses this window boundary.
let accepted = false;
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
    const controller = await navigator.serviceWorker.ready;
    if (controller.scope !== location.origin + scope || !controller.active) throw new Error('Wrong worker scope');
    const ctl = controller.active;
    let scramjetConfig, route, sj;
    // Capture the controller's upstream default config without calling init(),
    // which would put the per-session scope in persistent storage.
    if (data.engine === 'scramjet') {
      const {ScramjetController} = $scramjetLoadController();
      sj = new ScramjetController({prefix:`${scope}site/`, files:{wasm:`${scope}wasm.js`,all:'/vendor/scramjet.all.js',sync:'/vendor/scramjet.sync.js'}, flags:{sourcemaps:false,serviceworkers:false}});
      scramjetConfig = sj.cosmicConfig();
      const hash = url.hash;
      url.hash = '';
      route = `${scope}site/${encodeURIComponent(url.href)}${hash ? '#' + encodeURIComponent(hash.slice(1)) : ''}`;
    } else route = `${scope}site/${encodeURIComponent(url.href)}`;
    const progress = new MessageChannel();
    let fetched = false, loaded = false;
    const iframe = document.createElement('iframe');
    sj?.createFrame(iframe);
    iframe.referrerPolicy = 'no-referrer';
    iframe.sandbox = 'allow-scripts allow-same-origin allow-forms';
    function reportRendered() {
      try {
        if (fetched && loaded && iframe.contentDocument?.body && iframe.contentWindow.location.href.startsWith(location.origin + scope + 'site/')) status.postMessage('rendered');
      } catch { status.postMessage('failed'); }
    }
    iframe.addEventListener('load', () => {
      loaded = true;
      reportRendered();
      // User-followed document links start a fresh Cosmic navigation. Inline
      // scripts, subresources, redirects, and form submissions are not replayed.
      try {
        iframe.contentDocument?.addEventListener('click', event => {
          if (!event.isTrusted || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
          const anchor = event.target?.closest?.('a[href]');
          if (!anchor || anchor.hasAttribute('download')) return;
          const prefix = `${scope}site/`;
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
        iframe.src = route;
        document.body.append(iframe);
      } else if (result === 'document') { fetched = true; reportRendered(); }
      else if (result === 'failed') status.postMessage('failed');
      // The cross-window port is kept until the attempt is superseded.
    };
    ctl.postMessage({type:'configure', engine:data.engine, scramjetConfig},[transport,progress.port2]);
  } catch { status.postMessage('failed'); }
});
parent.postMessage({type:'cosmic-runtime-ready',tag}, parentOrigin === location.origin ? '*' : parentOrigin);
