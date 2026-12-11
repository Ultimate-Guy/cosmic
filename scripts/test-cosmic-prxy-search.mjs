import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeToken,verifyProxyOption,verifyProxyOptions} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs';

const worker=readFileSync('worker.js','utf8');
const start=worker.indexOf('async function cosmicPrxySearchRead(');
const end=worker.indexOf('\nexport default {',start);
assert.ok(start>=0&&end>start,'Pr-xy search handlers are present');
const handler=new Function('hasValidEntrySession','fetch',worker.slice(start,end)+';return handleCosmicPrxySearch;');
const searchRequest=(q,options={})=>new Request('https://cosmic.example/api/prxy/search?q='+encodeURIComponent(q),options);
let calls=[];
let web='good',reference='good',research='good';
const fetch=async(url,options)=>{
  calls.push(String(url));
  assert.equal(options.redirect,'error');
  assert.ok(options.signal instanceof AbortSignal);
  assert.ok(!Object.keys(options.headers).some(key=>/cookie|auth/i.test(key)));
  if(url.hostname==='www.bing.com'){
    assert.equal(url.pathname,'/search');
    assert.equal(url.searchParams.get('format'),'rss');
    if(web==='down')return new Response('down',{status:503});
    if(web==='oversized')return new Response('x'.repeat(262145));
    return new Response('<rss><channel><item><title>Paper &amp; Ink</title><link>https://example.com/?q=one&amp;t=two</link></item><item><title>X</title><link>javascript:alert(1)</link></item><item><title>D</title><link>https://user@example.com/</link></item></channel></rss>');
  }
  if(url.origin==='https://en.wikipedia.org'){
    assert.equal(url.pathname,'/w/api.php');
    assert.equal(url.searchParams.get('action'),'opensearch');
    assert.match(options.headers['Api-User-Agent'],/https:\/\//);
    return reference==='good'?Response.json(['paper',['Paper and ink'],[],['https://en.wikipedia.org/wiki/Paper_and_ink']]):new Response('down',{status:503});
  }
  assert.equal(url.origin,'https://api.crossref.org');
  assert.equal(url.pathname,'/works');
  assert.equal(url.searchParams.get('query'),'paper');
  return research==='good'?Response.json({message:{items:[{title:['Research result'],URL:'https://doi.org/10.0/sample'}]}}):new Response('down',{status:503});
};
const app=handler(async()=>true,fetch);
const denied=handler(async()=>false,fetch);
assert.equal((await denied(searchRequest('anything'),{})).status,404);
assert.equal((await app(searchRequest('a'.repeat(181)),{})).status,400);
assert.equal((await app(searchRequest('anything',{method:'POST'}),{})).status,405);
assert.equal(calls.length,0);
const response=await app(searchRequest('paper & ink'),{});
assert.equal(response.headers.get('Cache-Control'),'no-store');
assert.deepEqual(await response.json(),{ok:true,scope:'web',results:[{title:'Paper & Ink',url:'https://example.com/?q=one&t=two'}]});
assert.equal(new URL(calls[0]).searchParams.get('q'),'paper & ink');
assert.equal(calls.length,1,'reference fallback only receives the query when needed');
web='oversized';
assert.deepEqual(await (await app(searchRequest('paper'),{})).json(),{ok:true,scope:'reference',results:[{title:'Paper and ink',url:'https://en.wikipedia.org/wiki/Paper_and_ink'}]});
web=reference='down';
assert.deepEqual(await (await app(searchRequest('paper'),{})).json(),{ok:true,scope:'reference',results:[{title:'Research result',url:'https://doi.org/10.0/sample'}]});
research='down';
const offline=await app(searchRequest('paper'),{});
assert.equal(offline.status,200);
assert.deepEqual(await offline.json(),{ok:true,scope:'external',results:[],search_url:'https://duckduckgo.com/?q=paper'});

const probeHtml=url=>{
  const target=new URL(decodeToken(new URL(url).pathname.split('/').filter(Boolean).at(-1)));
  const id=target.searchParams.get('id');
  assert.equal(target.pathname,'/api/document-check');
  assert.match(id,/^[a-f0-9]{32}$/);
  return `<title>Document check</title><p>document-check:${id}</p>`;
};
const placeholder='<p>This domain is for use in documentation examples without needing permission.</p>';
const asHtml=body=>new Response(body,{headers:{'Content-Type':'text/html'}});
await assert.rejects(verifyProxyOption('futurniture',async()=>asHtml(placeholder)),/different page/);
await assert.rejects(verifyProxyOption('futurniture',async()=>asHtml('<p>document-check:'+'a'.repeat(32)+'</p>')),/different page/);
await assert.rejects(verifyProxyOption('futurniture',async()=>({type:'opaque'})),/could not be verified/);
await assert.rejects(verifyProxyOption('futurniture',async()=>asHtml(placeholder),'https://www.wikipedia.org/'),/documentation placeholder/);
assert.equal((await verifyProxyOption('futurniture',async()=>asHtml(placeholder),'https://example.com/')).optionId,'futurniture');

let cancelled=false;
const checked=await Promise.race([verifyProxyOption('futurniture',async url=>{
  const streaming=new ReadableStream({start(controller){controller.enqueue(new TextEncoder().encode(probeHtml(url)+' '.repeat(32768)));},cancel(){cancelled=true;return new Promise(()=>{});}});
  return new Response(streaming,{headers:{'Content-Type':'text/html'}});
}),new Promise((_,reject)=>setTimeout(()=>reject(new Error('Probe stalled on a streamed response')),400))]);
assert.equal(checked.optionId,'futurniture');
assert.equal(cancelled,true,'a bounded provider probe must not await cancellation of a streaming body');
const checks=[];
const fallback=await verifyProxyOptions('futurniture',async(url)=>{
  checks.push(new URL(url).hostname);
  return checks.length===1?asHtml(placeholder):asHtml(probeHtml(url));
});
assert.equal(fallback.optionId,'query','a placeholder is not proof of a working automatic route');
assert.deepEqual(checks,['futurniture.site','proxy.ikunbeautiful.workers.dev']);
console.log('Cosmic Pr-xy search access, safe results, upstream fallback, and document probe checks passed.');
