import http from 'node:http';
import fs from 'node:fs/promises';
import {join, resolve, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gzipSync} from 'node:zlib';
const folder=fileURLToPath(new URL('./dist/',import.meta.url));
const root=resolve(folder);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.xml':'application/xml; charset=utf-8','.txt':'text/plain; charset=utf-8'};
const security={'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Permissions-Policy':'camera=(), microphone=(), geolocation=()','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'"};
const port=Number(process.env.PORT||4173);
http.createServer(async (request,response)=>{
  if(!['GET','HEAD'].includes(request.method)){response.writeHead(405,{Allow:'GET, HEAD'}).end();return;}
  try {
    const url=new URL(request.url,'http://preview.invalid');
    const path=decodeURIComponent(url.pathname);
    if(path.includes('\\')||path.includes('\0')||path.split('/').some(x=>x.startsWith('.')||x.startsWith('_')))throw Error();
    const relative=path.split('/').filter(Boolean).join('/');
    const file=resolve(join(root,relative));
    if(file!==root&&!file.startsWith(root+sep))throw Error();
    const ext=relative.match(/\.[a-z]+$/)?.[0]||'.html';
    const type=types[ext];if(!type)throw Error();
    const data=await fs.readFile(ext==='.html'&&!relative.endsWith('.html')?join(file,'index.html'):file);
    if(ext==='.html'&&!relative.endsWith('.html')&&!url.pathname.endsWith('/')){response.writeHead(308,{Location:`/${relative}/${url.search}`,...security}).end();return;}
    const zip=/\bgzip\b/.test(request.headers['accept-encoding']||'');
    const content=zip?gzipSync(data):data;
    response.writeHead(200,{...security,'Content-Type':type,'Content-Length':content.length,Vary:'Accept-Encoding',...(zip?{'Content-Encoding':'gzip'}:{})}).end(request.method==='HEAD'?undefined:content);
  } catch {response.writeHead(404,{...security,'Content-Type':types['.txt']}).end('Page not found.');}
}).listen(port,'0.0.0.0',()=>console.log(`Limit Lab preview listening on ${port}`));
