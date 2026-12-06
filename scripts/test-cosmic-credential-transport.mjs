import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';

const directory=fs.mkdtempSync(path.join(os.tmpdir(),'cosmic-credential-transport-'));
try {
  const file=path.join(directory,'worker.mjs');
  fs.copyFileSync('worker.js',file);
  const {default:worker,UsernameRegistry}=await import(pathToFileURL(file).href);
  const registry=Object.create(UsernameRegistry.prototype);
  const authCalls=[];
  registry.accountForToken=async (username,token,request)=>{
    authCalls.push({username,token,device:request.headers.get('X-Cosmic-Device')});
    return username==='Alice'&&token==='secret-token'?{key:'alice'}:null;
  };
  registry.state={storage:{sql:{exec(query){return {toArray:()=>query.includes('FROM profiles')?[{value:JSON.stringify({favorites:['sample']})}]:[{preferred_name:'Nickname',dismissed_at:null,updated_at:12}]};}}}};
  const internal=[];
  const env={USERNAME_REGISTRY:{idFromName:()=>1,get:()=>({fetch:async request=>{
    const u=new URL(request.url);
    if(u.pathname==='/profile'||u.pathname==='/private-identity'){
      internal.push(request);
      return u.pathname==='/profile'?registry.cloudProfile(request):registry.privateIdentity(request);
    }
    return Response.json({ok:true,maintenance:false,banned:false});
  }})}};
  const base='https://cosmic.test';
  for(const endpoint of ['/api/cosmic-profile','/api/private-identity']) {
    const check=async (query,headers,expectedStatus,expectedToken)=>{
      const response=await worker.fetch(new Request(base+endpoint+'?username=Alice'+query,{headers}),env);
      assert.equal(response.status,expectedStatus,endpoint);
      const body=await response.json();
      if(expectedStatus===200) assert.equal(body.ok,true);
      const request=internal.at(-1);
      assert.equal(request.method,'GET','reads stay GET and cannot trigger profile writes');
      assert.equal(new URL(request.url).searchParams.has('account_token'),false,'Durable Object URLs must never contain the account credential');
      assert.equal(request.headers.get('Authorization'),'Bearer '+expectedToken);
      assert.equal(authCalls.at(-1).device,'device-test');
    };
    await check('',{Authorization:'Bearer secret-token','X-Cosmic-Device':'device-test'},200,'secret-token');
    await check('',{Authorization:'Bearer wrong-token','X-Cosmic-Device':'device-test'},401,'wrong-token');
    // Cached legacy clients remain compatible, but the internal URL is scrubbed.
    await check('&account_token=secret-token',{'X-Cosmic-Device':'device-test'},200,'secret-token');
    await check('&account_token=secret-token',{Authorization:'Bearer wrong-token','X-Cosmic-Device':'device-test'},401,'wrong-token');
  }
  const preflight=await worker.fetch(new Request(base+'/api/cosmic-profile',{method:'OPTIONS',headers:{Origin:'https://ultimate-guy.github.io','Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization,x-cosmic-device'}}),env);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'),/authorization/i);
  for(const filename of ['scripts/cosmic-cloud-profile.js','scripts/cosmic-required-account.js','scripts/cosmic-hub.js','scripts/cosmic-repair.js']){
    const source=fs.readFileSync(filename,'utf8');
    assert.ok(!source.includes('&account_token='),filename+' must not build credential-bearing query strings');
    assert.ok(source.includes("Authorization:'Bearer '"),filename+' must send credentials in an authorization header');
  }
  console.log('Credential transport tests passed: client headers, CORS, GET auth, rejected tokens, legacy compatibility and clean internal URLs.');
} finally {fs.rmSync(directory,{recursive:true,force:true});}
