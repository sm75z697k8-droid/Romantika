import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createRehearsalDatabase,snapshot,sealSnapshot,restoreSnapshot} from '../../tools/data-assurance/rehearsal.mjs';
import {createLedgerStore} from '../../server/finance/ledger.mjs';
import {createSummaryStore,createSummaryHandler,summarize} from '../../server/finance/summary.mjs';
import {digest,COOKIE_NAME} from '../../server/auth/session.mjs';
const now=2000000000,origin='https://example.test',key=n=>n.toString(16).padStart(64,'0');
const adapter=db=>({prepare(q){return {bind(...args){return {async first(){return db.prepare(q).get(...args)??null;},async all(){return {results:db.prepare(q).all(...args)};}};}};}});
async function fixture(){
 const db=createRehearsalDatabase({finance:true});
 db.exec("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1),('outsider',1); INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101),('outsider','Synthetic Outsider','en',1,100,101); INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103); INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL); UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner';");
 const ids={owner:key(100),partner:key(101),outsider:key(102)},hashes={};
 for(const [subject,id] of Object.entries(ids)){hashes[subject]=await digest(id);db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').run(hashes[subject],subject,'synthetic-only',now-1,now+100,now+100);}
 const ledger=createLedgerStore(adapter(db)),summary=createSummaryStore(adapter(db));
 const account=(actor='owner',purpose='wedding',visibility='shared')=>ledger.createAccount(actor,hashes[actor],{label:'Private fixture '+visibility,purpose,visibility},now);
 const append=(actor,n,kind,amountSen,sourceId=null,destinationId=null,relatedId=null)=>ledger.append(actor,hashes[actor],{requestKey:key(n),kind,amountSen,sourceId,destinationId,relatedId},now);
 return {db,ids,hashes,ledger,summary,account,append};
}
test('summary distinguishes unset, target-only, verified zero, no-target, progress and surplus',async()=>{
 const f=await fixture();try{
  const read=()=>f.summary.read('owner',f.hashes.owner,now),target=(v,rev)=>f.summary.setTarget('owner',f.hashes.owner,v,rev,now);
  assert.equal((await read()).state,'unconfigured');assert.equal((await read()).balanceSen,null);
  assert.equal((await target(30000,0)).status,'saved');assert.equal((await read()).state,'target_only');
  const a=await f.account();assert.equal((await read()).state,'zero');
  await f.append('owner',1,'contribution',12850,null,a.id);let s=await read();assert.equal(s.progressTenths,'428');assert.equal(s.remainingSen,17150);assert.equal(s.verifiedAt,now);
  await f.append('owner',2,'contribution',18400,null,a.id);s=await read();assert.equal(s.state,'achieved');assert.equal(s.progressTenths,'1042');assert.equal(s.fillTenths,1000);assert.equal(s.surplusSen,1250);
  assert.equal((await target(null,1)).status,'saved');assert.equal((await read()).state,'no_target');assert.equal((await read()).balanceSen,31250);
 }finally{f.db.close();}
});
test('summary exact checked aggregation and invalid/overflow fail closed',()=>{
 const row=(id,balanceSen,targetSen=3)=>({id,balanceSen,targetSen,revision:1});
 assert.equal(summarize([row('a',1)],now).progressTenths,'333');
 assert.equal(summarize([row('a',99999,100000)],now).progressTenths,'999');
 assert.equal(summarize([row('a',1000000000000,1)],now).progressTenths,'1000000000000000');
 for(const rows of [[row('a',1.1)],[row('a',-1)],[row('a',1),row('a',1)],[row('a',1),row('b',1,4)],Array.from({length:9008},(_,i)=>row(String(i),1000000000000))])assert.throws(()=>summarize(rows,now));
});
test('goal revisions prevent concurrent overwrites; private and life balances excluded',async()=>{
 const f=await fixture();try{
  const p=await f.account('owner','wedding','private'),l=await f.account('partner','life'),s=await f.account();
  await f.append('owner',1,'opening',50000,null,p.id);await f.append('partner',2,'opening',40000,null,l.id);await f.append('owner',3,'opening',10000,null,s.id);
  const results=await Promise.all([f.summary.setTarget('owner',f.hashes.owner,20000,0,now),f.summary.setTarget('partner',f.hashes.partner,30000,0,now)]);
  assert.deepEqual(results.map(r=>r.status).sort(),['conflict','saved']);
  assert.deepEqual(await f.summary.read('owner',f.hashes.owner,now),await f.summary.read('partner',f.hashes.partner,now));
  assert.equal((await f.summary.read('owner',f.hashes.owner,now)).balanceSen,10000);
  assert.equal(await f.summary.read('outsider',f.hashes.outsider,now),null);
  assert.equal((await f.summary.setTarget('outsider',f.hashes.outsider,1,1,now)).status,'denied');
  f.db.exec("UPDATE auth_sessions SET revoked_at=1 WHERE subject='owner'");
  assert.equal(await f.summary.read('owner',f.hashes.owner,now),null);
 }finally{f.db.close();}
});
test('summary route disabled by default, no-store, cookie-derived identity, same-origin target writes',async()=>{
 const f=await fixture();try{
  const sessions={authenticate:async id=>Object.entries(f.ids).find(([,v])=>v===id)?{subject:Object.entries(f.ids).find(([,v])=>v===id)[0]}:null};
  const handler=enabled=>createSummaryHandler({enabled,origin,sessions,store:f.summary,now:()=>now});
  const req=(id,method='GET',body,from=origin,query='')=>new Request(origin+'/api/finance/summary'+query,{method,headers:{...(id?{cookie:COOKIE_NAME+'='+id}:{}),...(method==='PATCH'?{'content-type':'application/json',origin:from}:{})},...(body?{body:JSON.stringify(body)}:{})});
  assert.equal((await handler(false)(req(f.ids.owner))).status,503);
  assert.equal((await handler(true)(req(null))).status,401);
  assert.equal((await handler(true)(req(f.ids.outsider))).status,403);
  assert.equal((await handler(true)(req(f.ids.owner,'GET',null,origin,'?workspace=other'))).status,403);
  assert.equal((await handler(true)(req(f.ids.owner,'PATCH',{targetSen:100,expectedRevision:0},'https://evil.test'))).status,403);
  assert.equal((await handler(true)(req(f.ids.owner,'PATCH',{targetSen:100,expectedRevision:0,actorId:'partner'}))).status,400);
  const saved=await handler(true)(req(f.ids.owner,'PATCH',{targetSen:100,expectedRevision:0}));assert.equal(saved.status,200);
  assert.equal((await handler(true)(req(f.ids.partner,'PATCH',{targetSen:200,expectedRevision:0}))).status,409);
  const r=await handler(true)(req(f.ids.partner));assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal((await r.json()).summary.targetSen,100);
 }finally{f.db.close();}
});
test('encrypted finance backup restores ordered events, corrections, private accounts and target history but no access',async()=>{
 const f=await fixture(),k=randomBytes(32);let restored;try{
  const a=await f.account(),b=await f.account('partner'),p=await f.account('owner','wedding','private');
  await f.append('owner',1,'opening',10000,null,a.id);await f.append('owner',2,'transfer',4000,a.id,b.id);
  const e=(await f.append('partner',3,'expense',2000,b.id)).event;
  await f.append('partner',4,'refund',1000,null,b.id,e.id);
  await f.append('owner',5,'opening',4000,null,p.id);
  await f.summary.setTarget('owner',f.hashes.owner,30000,0,now);
  await f.summary.setTarget('partner',f.hashes.partner,35000,1,now);
  const before=snapshot(f.db),sealed=sealSnapshot(before,k);
  assert.equal(before.format,'romantika-durable-v3');assert.equal(JSON.stringify(sealed).includes('Private fixture'),false);
  restored=restoreSnapshot(sealed,k);assert.deepEqual(snapshot(restored),before);
  assert.equal(restored.prepare('SELECT count(*) n FROM auth_allowed_users WHERE enabled=1').get().n,0);
  assert.equal(restored.prepare('SELECT count(*) n FROM auth_sessions').get().n,0);
  assert.equal(await createSummaryStore(adapter(restored)).read('owner',f.hashes.owner,now),null);
  const corrupt=structuredClone(before);corrupt.data.finance_events[1].amount_sen=20000;
  assert.throws(()=>restoreSnapshot(sealSnapshot(corrupt,k),k),/validation failed/);
  const missing=structuredClone(before);delete missing.data.finance_goals;
  assert.throws(()=>restoreSnapshot(sealSnapshot(missing,k),k),/validation failed/);
 }finally{restored?.close();f.db.close();k.fill(0);}
});
