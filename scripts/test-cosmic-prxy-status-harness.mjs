import assert from 'node:assert/strict';

const embedder='https://ultimate-guy.github.io';
const allowed=embedder+'/dogehub-staticv2/session-check-fixture.html';
const blocked='https://prxy-unlisted.example/';
const sender=blocked+'sender';
const requestType='cosmic-prxy-session-request';
const replyType='cosmic-prxy-session';

// Only the test parent and sibling are simulated. The target iframe is fetched
// from the real Worker, or from the Worker implementation in the offline suite.
export async function mountPrxyStatus(page, origin, {unlisted=false}={}) {
  const target=origin+'/apps/cosmic-pr-xy/session-check.html';
  const parent=unlisted?blocked:allowed;
  await page.route(parent, route=>route.fulfill({contentType:'text/html',body:`
    <!doctype html><script>
    window.statusReplies=[];
    addEventListener('message', event=>{
      if(event.source===document.getElementById('session').contentWindow && event.origin===${JSON.stringify(origin)}) statusReplies.push(event.data);
    });
    </script><iframe id="session" src="${target}"></iframe><iframe id="sender" src="${sender}"></iframe>`}));
  await page.route(sender, route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Unlisted sender</title>'}));
  const pending=page.waitForResponse(response=>response.url()===target);
  const rejection=unlisted?page.waitForEvent('console',{predicate:m=>m.type()==='error' && m.text().includes('frame-ancestors') && m.text().includes(origin)}):null;
  await page.goto(parent,{waitUntil:'load'});
  const response=await pending;
  assert.equal(response.status(),200);
  assert.match(response.headers()['content-security-policy'],/; frame-ancestors https:\/\/ultimate-guy\.github\.io$/);
  assert.equal(response.headers()['access-control-allow-origin'],undefined);
  if (rejection) await rejection;
  return response;
}

export async function askPrxyStatus(page,origin,expected) {
  const check=origin+'/apps/cosmic-pr-xy/session-check.html';
  const frame=page.frame({url:check});
  assert.ok(frame,'Cosmic status frame is loaded');
  await page.evaluate(({origin,requestType})=>{
    window.statusReplies=[];
    document.getElementById('session').contentWindow.postMessage({type:requestType},origin);
  },{origin,requestType});
  await page.waitForFunction(()=>window.statusReplies.length>0,null,{timeout:2400});
  assert.deepEqual(await page.evaluate(()=>window.statusReplies),[{type:replyType,...expected}]);
}

export async function verifyUnlistedPrxySender(page,origin) {
  const sibling=page.frame({url:sender});
  assert.ok(sibling);
  await page.evaluate(()=>{window.statusReplies=[];});
  await sibling.evaluate(({origin,requestType})=>{
    window.received=0;
    window.addEventListener('message',()=>{window.received++;});
    parent.frames[0].postMessage({type:requestType},origin);
  },{origin,requestType});
  // Barrier ping on the same transport proves the frame is live; any reply to
  // the earlier request would already have been delivered to its recipient.
  await askPrxyStatus(page,origin,{signedIn:false,entry:false});
  assert.equal(await sibling.evaluate(()=>window.received),0);
}

export async function verifyBlockedPrxyCookies(page,origin,fetchWithoutCookies) {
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
      await askPrxyStatus(page,origin,{signedIn:false,entry:false});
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
  await askPrxyStatus(page,origin,{signedIn:false,entry:false});
  return 'cookie blocking simulated by a request with no cookies';
}
