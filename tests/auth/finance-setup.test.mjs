import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createRehearsalDatabase,snapshot,sealSnapshot,restoreSnapshot} from '../../tools/data-assurance/rehearsal.mjs';
import {createSetupStore,createSetupHandler,validateSetup} from '../../server/finance/setup.mjs';
import {createSummaryStore,summarize} from '../../server/finance/summary.mjs';
import {digest,COOKIE_NAME} from '../../server/auth/session.mjs';
import {parseAmount,formatSen,formatProgress,isSummary,initialPrivacy,canKeepSummary} from '../../src/features/finance/finance-state.mjs';
const now=2000000000,origin='https://example.test',key=n=>n.toString(16).padStart(64,'0');
const adapter=db=>({prepare(q){return {bind(...args){return {q,args,async first(){return db.prepare(q).get(...args)??null;},async all(){return {results:db.prepare(q).all(...args)};}};}};},async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const result=stmts.map(({q,args})=>{const s=db.prepare(q);return {results:s.all(...args)};});db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}});
async function fixture(){
 const db=createRehearsalDatabase({finance:true});
 db.exec("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1),('outsider',1); INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101),('outsider','Synthetic Outsider','en',1,100,101); INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103); INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL); UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner';");
 const ids={owner:key(100),partner:key(101),outsider:key(102)},hashes={};
 for(const [subject,id] of Object.entries(ids)){hashes[subject]=await digest(id);db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').run(hashes[subject],subject,'synthetic-only',now-1,now+100,now+100);}
 const store=createSetupStore(adapter(db)),summary=createSummaryStore(adapter(db));
 return {db,ids,hashes,store,summary};
}
test('first shared account and exact opening are atomic, duplicate or competing setup cannot double count',async()=>{
 const f=await fixture(),k=randomBytes(32);let restored;try{
  const input={label:'Synthetic ASB',openingSen:123456};
  const r=await Promise.all([f.store.create('owner',f.hashes.owner,input,now),f.store.create('partner',f.hashes.partner,input,now)]);
  assert.deepEqual(r.sort(),['conflict','created']);
  assert.equal(await f.store.create('owner',f.hashes.owner,input,now),'conflict');
  assert.equal(f.db.prepare('SELECT count(*) n FROM finance_accounts').get().n,1);
  assert.equal(f.db.prepare('SELECT count(*) n FROM finance_events').get().n,1);
  assert.equal((await f.summary.read('partner',f.hashes.partner,now)).balanceSen,123456);
  const before=snapshot(f.db);restored=restoreSnapshot(sealSnapshot(before,k),k);assert.deepEqual(snapshot(restored),before);
 }finally{restored?.close();f.db.close();k.fill(0);}
});
test('explicit zero creates a genuine zero; invalid, forged or expired setup is denied',async()=>{
 const f=await fixture();try{
  assert.equal(await f.store.create('outsider',f.hashes.outsider,{label:'A',openingSen:1},now),'denied');
  assert.equal(await f.store.create('owner',f.hashes.partner,{label:'A',openingSen:1},now),'denied');
  assert.equal(await f.store.create('owner',f.hashes.owner,{label:'A',openingSen:1},now+100),'denied');
  assert.equal(await f.store.create('owner',f.hashes.owner,{label:'A',openingSen:1.1},now),'invalid');
  assert.equal(await f.store.create('owner',f.hashes.owner,{label:'A',openingSen:0},now),'created');
  assert.equal((await f.summary.read('owner',f.hashes.owner,now)).balanceSen,0);
  assert.equal(f.db.prepare('SELECT count(*) n FROM finance_events').get().n,0);
 }finally{f.db.close();}
});
test('failed opening rolls back account creation',async()=>{
 const f=await fixture();try{
  f.db.exec("CREATE TRIGGER synthetic_failure BEFORE INSERT ON finance_events BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;");
  await assert.rejects(f.store.create('owner',f.hashes.owner,{label:'A',openingSen:100},now),/synthetic failure/);
  assert.equal(f.db.prepare('SELECT count(*) n FROM finance_accounts').get().n,0);
 }finally{f.db.close();}
});
test('setup route is disabled by default and validates origin, session, and exact payload',async()=>{
 const f=await fixture();try{
  const sessions={authenticate:async id=>id===f.ids.owner?{subject:'owner'}:null};
  const handler=enabled=>createSetupHandler({enabled,origin,sessions,store:f.store,now:()=>now});
  const req=(body,from=origin,id=f.ids.owner)=>new Request(origin+'/api/finance/setup',{method:'POST',headers:{origin:from,'content-type':'application/json',cookie:COOKIE_NAME+'='+id},body:JSON.stringify(body)});
  const input={label:'ASB',openingSen:100};
  assert.equal((await handler(false)(req(input))).status,503);
  assert.equal((await handler(true)(req(input,'https://evil.test'))).status,403);
  assert.equal((await handler(true)(req(input,origin,key(9)))).status,401);
  assert.equal((await handler(true)(req({...input,workspaceId:'forged'}))).status,400);
  assert.equal((await handler(true)(req(input))).status,201);
  assert.equal((await handler(true)(req(input))).status,409);
 }finally{f.db.close();}
});
test('client validates server states, exact MYR and percentage formatting, and fails closed on malformed data',()=>{
 for(const [v,n] of [['0',0],['0.01',1],['12.85',1285],['10000000000.00',1000000000000]])assert.equal(parseAmount(v),n);
 for(const v of ['','1.001','1e3','-1','1,000','10000000000.01'])assert.equal(parseAmount(v),null);
 assert.equal(formatSen(1285000),'12,850.00');assert.equal(formatSen(Number.MAX_SAFE_INTEGER),'90,071,992,547,409.91');
 assert.equal(formatProgress('1042'),'104.2%');
 for(const [b,t] of [[null,null],[null,30000],[0,30000],[100,null],[12850,30000],[31250,30000],[99999,100000]]){
  const s=summarize([{id:b===null?null:'a',balanceSen:b,targetSen:t,revision:1}],now);
  assert.equal(isSummary(s),true);assert.equal(isSummary({...s,currency:'USD'}),false);
  assert.equal(isSummary({...s,remainingSen:-1}),false);
 }
 assert.equal(validateSetup({label:'A',openingSen:0}).openingSen,0);
});
test('privacy defaults hidden and stale financial snapshots expire after two minutes',()=>{
 assert.equal(initialPrivacy({getItem:()=>null}),true);
 assert.equal(initialPrivacy({getItem:()=>{throw Error();}}),true);
 assert.equal(initialPrivacy({getItem:()=> 'false'}),false);
 assert.equal(canKeepSummary(1000,120999),true);
 assert.equal(canKeepSummary(1000,121000),false);
 assert.equal(canKeepSummary(1000,999),false);
});

test('guided creation atomically records goal and opening, preserving existing target when skipped',async()=>{
 const f=await fixture();try{
  assert.equal(await f.summary.setTarget('owner',f.hashes.owner,10000,0,now).then(x=>x.status),'saved');
  assert.equal(await f.store.create('partner',f.hashes.partner,{label:'A',openingSen:2000,targetSen:30000,expectedRevision:0},now),'conflict');
  assert.equal(f.db.prepare('SELECT count(*) n FROM finance_accounts').get().n,0);
  assert.equal(await f.store.create('partner',f.hashes.partner,{label:'A',openingSen:2000,targetSen:null,expectedRevision:1},now),'created');
  const s=await f.summary.read('owner',f.hashes.owner,now);assert.equal(s.targetSen,10000);assert.equal(s.balanceSen,2000);assert.equal(s.revision,1);
 }finally{f.db.close();}
 const g=await fixture();try{
  const v={label:'A',openingSen:5000,targetSen:30000,expectedRevision:0};
  assert.equal(await g.store.create('owner',g.hashes.owner,v,now),'created');
  assert.equal(await g.store.create('partner',g.hashes.partner,v,now),'conflict');
  const s=await g.summary.read('partner',g.hashes.partner,now);assert.equal(s.targetSen,30000);assert.equal(s.balanceSen,5000);assert.equal(s.revision,1);
 }finally{g.db.close();}
});
test('failure in final goal insert rolls back account and opening',async()=>{
 const f=await fixture();try{
  f.db.exec("CREATE TRIGGER synthetic_goal_failure BEFORE INSERT ON finance_goals BEGIN SELECT RAISE(ABORT,'goal failure'); END;");
  await assert.rejects(f.store.create('owner',f.hashes.owner,{label:'A',openingSen:100,targetSen:500,expectedRevision:0},now),/goal failure/);
  for(const table of ['finance_accounts','finance_events','finance_goals'])assert.equal(f.db.prepare('SELECT count(*) n FROM '+table).get().n,0);
 }finally{f.db.close();}
});
