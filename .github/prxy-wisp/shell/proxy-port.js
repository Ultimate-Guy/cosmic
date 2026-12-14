// Shared by the modern Controller (in the shell) and UV (in its worker).
// This port can request HTTP(S) over Wisp but never carries a member credential.
function cosmicPortTransport(port) {
  return {
    ready: true,
    async init() {},
    connect() { throw new DOMException('Destination WebSockets are not supported','NetworkError'); },
    async request(input, method, body, headers) {
      const url = new URL(input);
      const payload = body == null ? null : await new Response(body).arrayBuffer();
      const remote = await new Promise((resolve, reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => { channel.port1.close(); reject(new Error('Transport timeout')); }, 9000);
        channel.port1.onmessage = ({data}) => { clearTimeout(timer); channel.port1.close(); data ? resolve(data) : reject(new Error('Transport failed')); };
        port.postMessage({url:url.href, method:method || 'GET', headers, body:payload},[channel.port2,...(payload ? [payload] : [])]);
      });
      const rawHeaders = Object.entries(remote.rawHeaders).flatMap(([key, values]) => [].concat(values).map(value => [key,value]));
      return {...remote, headers:rawHeaders, body:[204,205,304].includes(remote.status) ? null : remote.body};
    },
    async fetch(input, {method,body,headers} = {}) {
      const result = await this.request(input,method,body,Object.entries(headers ?? {}));
      return Object.assign(new Response(result.body,result), {rawHeaders:result.rawHeaders,finalURL:new URL(input).href});
    },
  };
}
