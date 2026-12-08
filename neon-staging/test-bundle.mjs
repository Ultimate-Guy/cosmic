import assert from 'node:assert/strict';
import worker from './worker.bundle.js';
const token='synthetic-private-token-1234567890';
const credential='postgresql://tester:fake-secret@ep-fake-pooler.us-east-2.aws.neon.tech/db?sslmode=require';
const env={NEON_CHECK_TOKEN:token,NEON_DATABASE_URL:credential};
const originalFetch=globalThis.fetch;
let calls=0;
try {
  globalThis.fetch=async (url, options) => {
    calls++;
    assert.match(String(url),/^https:\/\//);
    const body=JSON.parse(options.body);
    assert.equal(body.query,'SELECT 1 AS ok');
    assert.deepEqual(body.params,[]);
    return Response.json({fields:[{name:'ok',dataTypeID:23}],rows:[['1']],rowCount:1,command:'SELECT'});
  };
  const denied=await worker.fetch(new Request('https://worker.example/probe',{method:'POST'}),env);
  assert.equal(denied.status,404);assert.equal(calls,0);
  const request=new Request('https://worker.example/probe',{method:'POST',headers:{Authorization:'Bearer '+token}});
  const response=await worker.fetch(request,env);
  assert.equal(response.status,200);assert.deepEqual(await response.json(),{ok:true});assert.equal(calls,1);
  console.log('Bundled staging Worker: protected request and simulated Neon HTTP response passed; no real provider contacted.');
} finally { globalThis.fetch=originalFetch; }
