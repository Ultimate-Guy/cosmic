import {NOTES_PROXY_OPTIONS,toProxyOptionUrl,isFuturnitureAppShell} from '../apps/cosmic-pr-xy/notes-proxy-contract.mjs?v=cosmic-prxy-v23';

// Fixed-destination routes cannot open an arbitrary Poki game. Keep their
// numbering in PR-XY but do not silently launch their unrelated destinations.
export function proxyCandidates(){
  // Prioritize the route that previously reached actual gameplay. The global
  // browser selection may be stale, blocked or intended for a different site;
  // do not let it silently control the game launcher.
  const priority=['xylora3','xylora','xylora2','xylora4','xylora6','xylora7','futurniture','cosmic','query','doge'];
  return priority.filter(id=>NOTES_PROXY_OPTIONS[id] && NOTES_PROXY_OPTIONS[id].contract!=='baked-route');
}
export function isKnownBlockPage(text){
  return /linewize|qoria|family zone/i.test(text) && /block(?:ed|ing)?|denied|not permitted|restricted/i.test(text);
}
async function prefix(response){
  if(!response.body?.getReader)return (await response.text()).slice(0,32768);
  const reader=response.body.getReader();let size=0,chunks=[];
  try{while(size<32768){const {done,value}=await reader.read();if(done)break;const chunk=value.subarray(0,32768-size);chunks.push(chunk);size+=chunk.length;}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
  const all=new Uint8Array(size);let pos=0;for(const chunk of chunks){all.set(chunk,pos);pos+=chunk.length;}return new TextDecoder().decode(all);
}
export async function probeProxy(id,target,fetchImpl=fetch,timeoutMs=6000){
  const option=NOTES_PROXY_OPTIONS[id];
  if(!option||option.contract==='baked-route')return {state:'failed',reason:'unsupported-route'};
  const url=['xylora-browser','doge-service-worker'].includes(option.contract)?option.baseUrl:toProxyOptionUrl(id,target);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),timeoutMs);
  try{
    let response;
    try{response=await fetchImpl(url,{mode:'cors',cache:'no-store',credentials:'omit',signal:controller.signal});}
    catch(e){if(e?.name==='AbortError')throw e;response=await fetchImpl(url,{mode:'no-cors',cache:'no-store',credentials:'omit',signal:controller.signal});}
    // Opaque replies can be block pages or errors; never call them healthy.
    if(response.type==='opaque')return {state:'unknown'};
    if(!response.ok)return {state:'failed',reason:'http-'+response.status};
    const type=response.headers.get('content-type')||'';
    const text=await prefix(response);
    if(isKnownBlockPage(text))return {state:'failed',reason:'filtered'};
    if(/AccessDenied|NoSuchKey|Access Denied|Key not found/i.test(text)||isFuturnitureAppShell(type,text))return {state:'failed',reason:'proxy-error'};
    return {state:'unknown'}; // A reachable page is not a playable game.
  }catch(e){return {state:'failed',reason:e?.name==='AbortError'?'timeout':'network-error'};}
  finally{clearTimeout(timer);}
}
