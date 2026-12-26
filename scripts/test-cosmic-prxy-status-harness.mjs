import assert from 'node:assert/strict';

const embedder='https://ultimate-guy.github.io';
const allowed=embedder+'/dogehub-staticv2/session-check-fixture.html';
const blocked='https://prxy-unlisted.example/';
const sender=blocked+'sender';
const requestType='cosmic-prxy-session-request';
const replyType='cosmic-prxy-session';

function verifyStatusMessages(messages,type,expected,{allowMissingCapability=false}={}) {
  assert.equal(messages.length,1);
  const {allowAutoCloak,...status}=messages[0];
  assert.deepEqual(status,{type,signedIn:expected.signedIn,entry:expected.entry});
  if (typeof expected.allowAutoCloak==='boolean') {
    if (!allowMissingCapability || allowAutoCloak!==undefined) assert.equal(allowAutoCloak,expected.allowAutoCloak);
  } else if (allowAutoCloak!==undefined) {
    // An older diagnostic can still validate the existing status contract.
    assert.equal(typeof allowAutoCloak,'boolean');
    if (!expected.signedIn || !expected.entry) assert.equal(allowAutoCloak,false);
  }
}

// Only the test parent and sibling are simulated. The target iframe is fetched
// from the real Worker, or from the Worker implementation in the offline suite.
export async function mountPrxyStatus(page, origin, {unlisted=false, pagesOrigin=embedder, sameOriginSibling=false}={}) {
  const target=origin+'/apps/cosmic-pr-xy/session-check.html';
  const siblingUrl=sameOriginSibling?pagesOrigin+'/dogehub-staticv2/status-sibling-fixture.html':sender;
  const parent=unlisted?blocked:allowed.replace(embedder,pagesOrigin);
  await page.route(parent, route=>route.fulfill({contentType:'text/html',body:`
    <!doctype html><script>
    window.statusReplies=[];
    addEventListener('message', event=>{
      if(event.source===document.getElementById('session').contentWindow && event.origin===${JSON.stringify(origin)}) statusReplies.push(event.data);
    });
    </script><iframe id="session" src="${target}"></iframe><iframe id="sender" src="${siblingUrl}"></iframe>`}));
  await page.route(siblingUrl, route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Unlisted sender</title>'}));
  const pending=page.waitForResponse(response=>response.url()===target);
  const rejection=unlisted?page.waitForEvent('console',{predicate:m=>m.type()==='error' && m.text().includes('frame-ancestors') && m.text().includes(origin)}):null;
  await page.goto(parent,{waitUntil:'load'});
  const response=await pending;
  assert.equal(response.status(),200);
  const ancestors=response.headers()['content-security-policy'].split('; frame-ancestors ')[1].split(' ');
  assert.ok(ancestors.includes(pagesOrigin) && ancestors.includes('https://cdn.jsdelivr.net') && !ancestors.includes(new URL(blocked).origin));
  assert.equal(response.headers()['access-control-allow-origin'],undefined);
  if (rejection) await rejection;
  return response;
}

export async function askPrxyStatus(page,origin,expected,extra={}) {
  const check=origin+'/apps/cosmic-pr-xy/session-check.html';
  const frame=page.frame({url:check});
  assert.ok(frame,'Cosmic status frame is loaded');
  await page.evaluate(({origin,requestType,extra})=>{
    window.statusReplies=[];
    document.getElementById('session').contentWindow.postMessage({...extra,type:requestType},origin);
  },{origin,requestType,extra});
  await page.waitForFunction(()=>window.statusReplies.length>0,null,{timeout:2400});
  verifyStatusMessages(await page.evaluate(()=>window.statusReplies),replyType,expected);
}

export async function verifyUnlistedPrxySender(page,origin,{sameOriginSibling=false,expected={signedIn:false,entry:false}}={}) {
  const sibling=page.frame({url:sameOriginSibling?embedder+'/dogehub-staticv2/status-sibling-fixture.html':sender});
  assert.ok(sibling);
  await page.evaluate(()=>{window.statusReplies=[];});
  await sibling.evaluate(({origin,requestType})=>{
    window.received=0;
    window.addEventListener('message',()=>{window.received++;});
    parent.frames[0].postMessage({type:requestType,username:'TheDevilAngel',signedIn:true,entry:true,allowAutoCloak:true},origin);
  },{origin,requestType});
  // Barrier ping on the same transport proves the frame is live; any reply to
  // the earlier request would already have been delivered to its recipient.
  await askPrxyStatus(page,origin,expected);
  assert.equal(await sibling.evaluate(()=>window.received),0);
}

export async function verifyBlockedPrxyCookies(page,origin,fetchWithoutCookies,{requireCapability=false}={}) {
  const denied={signedIn:false,entry:false,...(requireCapability?{allowAutoCloak:false}:{})};
  const target=origin+'/apps/cosmic-pr-xy/session-check.html';
  const cdp=await page.context().newCDPSession(page);
  try {
    await cdp.send('Network.enable');
    await cdp.send('Network.setCookieControls',{enableThirdPartyCookieRestriction:true,disableThirdPartyCookieMetadata:true,disableThirdPartyCookieHeuristics:true});
    const [response]=await Promise.all([
      page.waitForResponse(r=>r.url()===target),page.reload({waitUntil:'load'})
    ]);
    assert.equal(response.status(),200);
    const cookie=(await response.request().allHeaders()).cookie || '';
    if (!/(?:^|;\s*)(?:__Secure-cosmic_prxy_status|study_session)=/.test(cookie)) {
      await askPrxyStatus(page,origin,denied);
      return 'Chromium cookie blocking';
    }
  } finally { await cdp.detach(); }

  // Some Chromium builds do not enforce the experimental CDP setting. Make
  // the iframe request without cookies in that case, still using the actual
  // Worker response and browser handshake. Do not forward any other headers.
  let status;
  await page.route(target,async route=>{
    const response=await fetchWithoutCookies(target);
    status=response.status;
    const headers=Object.fromEntries(response.headers);
    delete headers['content-encoding'];
    delete headers['content-length'];
    assert.equal(headers['set-cookie'],undefined);
    return route.fulfill({status,headers,body:Buffer.from(await response.arrayBuffer())});
  },{times:1});
  await page.reload({waitUntil:'load'});
  assert.equal(status,200);
  await askPrxyStatus(page,origin,denied);
  return 'cookie blocking simulated by a request with no cookies';
}

export const dogehubCdnFixture='https://cdn.jsdelivr.net/gh/Ultimate-Guy/dogehub-staticv2@main/prxy-status-test.html';
export const dogehubPages='https://ultimate-guy.github.io/dogehub-staticv2/';
const dogehubRequest='dogehub-cosmic-check-request';
const dogehubReply='dogehub-cosmic-check';

export async function verifyCdnStatusChain(page,origin,expected,{relayFixture=false,unlisted=false,requireRelayCapability=relayFixture}={}) {
  const statusUrl=origin+'/apps/cosmic-pr-xy/session-check.html';
  const outer=unlisted?blocked+'relay-test':dogehubCdnFixture;
  const pagesOrigin=new URL(dogehubPages).origin;
  // The outer test document is intercepted at the CDN origin. In production
  // both the Pages relay and the Cosmic iframe are real network responses.
  await page.route(outer,route=>route.fulfill({contentType:'text/html',body:`<!doctype html><script>
    window.replies=[];
    addEventListener('message',e=>{if(e.origin===${JSON.stringify(pagesOrigin)} && e.source===relay.contentWindow) replies.push(e.data);});
    </script><iframe id="relay" src="${dogehubPages}"></iframe>`}));
  if (relayFixture) await page.route(dogehubPages,route=>route.fulfill({contentType:'text/html',body:`<!doctype html><script>
    addEventListener('message',e=>{
      if(e.origin==='https://cdn.jsdelivr.net' && e.source===parent && e.data?.type===${JSON.stringify(dogehubRequest)})
        cosmic.contentWindow.postMessage({type:${JSON.stringify(requestType)}},${JSON.stringify(origin)});
      if(e.origin===${JSON.stringify(origin)} && e.source===cosmic.contentWindow && e.data?.type===${JSON.stringify(replyType)})
        parent.postMessage({type:${JSON.stringify(dogehubReply)},signedIn:e.data.signedIn,entry:e.data.entry,allowAutoCloak:e.data.signedIn===true&&e.data.entry===true&&e.data.allowAutoCloak===true},'https://cdn.jsdelivr.net');
    });</script><iframe id="cosmic" src="${statusUrl}"></iframe>`}));
  await page.addInitScript(({origin,pagesOrigin,statusUrl,replyType})=>{
    if(location.origin!==pagesOrigin) return;
    window.cosmicReplies=[];
    addEventListener('message',e=>{
      const iframe=document.querySelector('iframe[src="'+statusUrl+'"]');
      if (e.origin===origin && e.source===iframe?.contentWindow && e.data?.type===replyType) cosmicReplies.push(e.data);
    });
  },{origin,pagesOrigin,statusUrl,replyType});
  const rejected=unlisted?page.waitForEvent('console',{predicate:m=>m.type()==='error' && m.text().includes('frame-ancestors') && m.text().includes(origin)}):null;
  const pagesResponse=page.waitForResponse(r=>r.url()===dogehubPages && r.request().isNavigationRequest());
  const statusResponse=page.waitForResponse(r=>r.url()===statusUrl);
  await page.goto(outer,{waitUntil:'load'});
  assert.equal((await pagesResponse).status(),200);
  assert.equal((await statusResponse).status(),200);
  await page.evaluate(({pagesOrigin,dogehubRequest})=>{
    document.getElementById('relay').contentWindow.postMessage({type:dogehubRequest},pagesOrigin);
  },{pagesOrigin,dogehubRequest});
  if (unlisted) {
    await rejected;
    assert.equal(page.frame({url:statusUrl}),null);
    // Allow the relay's documented 4 s fallback window; it must not even
    // send its fallback to an unlisted outer parent.
    await page.waitForTimeout(4300);
    assert.deepEqual(await page.evaluate(()=>window.replies),[]);
  } else {
    const statusFrame=page.frame({url:statusUrl});
    assert.ok(statusFrame,'Cosmic iframe loaded inside the relay');
    await page.waitForFunction(()=>window.replies.length===1,null,{timeout:4500});
    verifyStatusMessages(await page.evaluate(()=>window.replies),dogehubReply,expected,{allowMissingCapability:!requireRelayCapability});
    // Observe the Cosmic reply inside Pages so false/false cannot pass from
    // Pages' timeout fallback. Check the frame never renders text or overlays.
    verifyStatusMessages(await page.frame({url:dogehubPages}).evaluate(()=>window.cosmicReplies),replyType,expected);
    assert.deepEqual(await statusFrame.evaluate(()=>({text:document.body.innerText.trim(),nodes:document.body.children.length,
      external:document.querySelectorAll('script[src],link,iframe,meta[http-equiv]').length})),{text:'',nodes:0,external:0});
    assert.equal(statusFrame.url(),statusUrl);
  }
}

export async function verifyDirectCdnStatusIgnored(page,origin) {
  const statusUrl=origin+'/apps/cosmic-pr-xy/session-check.html';
  await page.route(dogehubCdnFixture,route=>route.fulfill({contentType:'text/html',body:`<!doctype html><script>
    window.replies=[];
    addEventListener('message',e=>{if(e.source===session.contentWindow && e.origin===${JSON.stringify(origin)}) replies.push(e.data);});
    </script><iframe id="session" src="${statusUrl}"></iframe>`}));
  await page.goto(dogehubCdnFixture,{waitUntil:'load'});
  assert.ok(page.frame({url:statusUrl}));
  await page.evaluate(({origin,requestType})=>document.getElementById('session').contentWindow.postMessage({type:requestType},origin),{origin,requestType});
  await page.waitForTimeout(500);
  assert.deepEqual(await page.evaluate(()=>window.replies),[]);
}
