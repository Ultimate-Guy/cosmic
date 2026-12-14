// Approved, pinned recordings only. Never fetch a client-supplied URL or relay provider credentials.
export default {async fetch(request,env) {
  const path=new URL(request.url).pathname;
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  if (!['GET','HEAD'].includes(request.method))return new Response(null,{status:405,headers});
  const asset=await env.ASSETS.fetch(new Request(new URL('/catalog.json',request.url)));
  if(!asset.ok)return new Response(null,{status:503,headers});
  const data=await asset.json();
  if(path==='/__cosmic_revision')return Response.json({source:'music',commit:env.SOURCE_COMMIT,release:env.SOURCE_RELEASE,revision:data.revision},{headers});
  if(path==='/library'&&request.method==='GET')return Response.json({ok:true,tracks:data.tracks.map(({path,sha,...record})=>({...record,version:sha,extension:path.split('.').at(-1)}))},{headers});
  const id=/^\/recording\/([a-z0-9][a-z0-9-]{0,63})\/([a-f0-9]{40})$/.exec(path);
  const track=id&&data.tracks.find(row=>row.id===id[1]&&row.sha===id[2]);
  if(!track||!/^[a-f0-9]{40}$/.test(env.SOURCE_COMMIT))return new Response(null,{status:404,headers});
  const source=await fetch(`https://raw.githubusercontent.com/Ultimate-Guy/music/${env.SOURCE_COMMIT}/${track.path}`,{method:request.method,redirect:'error',signal:AbortSignal.timeout(15000)}).catch(()=>null);
  if(!source?.ok||source.headers.has('Content-Encoding')||Number(source.headers.get('Content-Length'))!==track.bytes)return new Response(null,{status:502,headers});
  return new Response(source.body,{headers:{...headers,'Content-Type':track.mime,'Content-Length':String(track.bytes),'Content-Disposition':'attachment'}});
}};
