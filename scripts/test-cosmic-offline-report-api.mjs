import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';

const source=await readFile('worker.js','utf8');
const {UsernameRegistry}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const db=new DatabaseSync(':memory:');
try{
  for(const table of ['community_reviews','community_report_receipts']){
    const schema=source.match(new RegExp('CREATE TABLE IF NOT EXISTS '+table+' \\([^"\\n]+'))?.[0];
    assert.ok(schema);db.exec(schema);
  }
  const storage={sql:{exec(query,...args){
    const statement=db.prepare(query);
    const rows=statement.columns().length?statement.all(...args):(statement.run(...args),[]);
    return {toArray:()=>rows};
  }},transactionSync(fn){
    db.exec('BEGIN');
    try{const result=fn();db.exec('COMMIT');return result;}catch(error){db.exec('ROLLBACK');throw error;}
  }};
  const worker=Object.create(UsernameRegistry.prototype);
  const notifications=[], awards=[];
  Object.assign(worker,{state:{storage},featureNotify:async(...args)=>notifications.push(args),featureCounter:async(...args)=>{awards.push(args);return [];},
    authenticatedAccount:async request=>request.headers.get('Authorization')==='Bearer fake'?{key:'alice'}:null});
  const report={game:'Pack Fixture',rating:1,result:'broken',text:'[Offline pack v7] Missing audio',offline_report_id:randomUUID()};
  const request=(payload,auth='Bearer fake')=>worker.communityReviews(new Request('https://example.test/api/community/reviews',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:auth},body:JSON.stringify(payload)
  }));
  assert.equal((await request(report,'Bearer other')).status,401);
  assert.equal((await request(report)).status,201);
  assert.equal(notifications.length,1);
  assert.deepEqual(notifications[0].slice(0,3),['thedevilangel','game_report','New game report: Pack Fixture']);
  assert.equal(db.prepare('SELECT status FROM community_reviews').get().status,'pending');
  db.exec("UPDATE community_reviews SET status='approved'");
  assert.equal((await (await request(report)).json()).duplicate,true);
  assert.equal(db.prepare('SELECT status FROM community_reviews').get().status,'approved');
  const online={...report,text:'Normal Studio report',offline_report_id:undefined};
  assert.equal((await request(online)).status,201);
  assert.equal((await (await request(report)).json()).duplicate,true,'a later online edit does not invalidate the original receipt');
  assert.equal(db.prepare('SELECT text FROM community_reviews').get().text,online.text);
  assert.equal(notifications.length,2);
  assert.deepEqual(awards,[['alice','report',1,false]],'only the original report counts toward achievements');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM community_report_receipts').get().n,1);
  console.log('Offline reports use the existing moderation inbox and are idempotent across retries and subsequent online edits.');
}finally{db.close();}
