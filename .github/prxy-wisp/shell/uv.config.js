self.__uv$config = {
  prefix: `${location.pathname.split('/').slice(0,3).join('/')}/site/`,
  encodeUrl: encodeURIComponent,
  decodeUrl: decodeURIComponent,
  handler: '/vendor/uv.handler.js',
  client: '/vendor/uv.client.js',
  bundle: '/vendor/uv.bundle.js',
  config: '/uv.config.js',
  sw: '/vendor/uv.sw.js',
};
