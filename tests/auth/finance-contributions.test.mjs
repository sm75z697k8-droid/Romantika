import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createRehearsalDatabase,snapshot,sealSnapshot,restoreSnapshot} from '../../tools/data-assurance/rehearsal.mjs';
import {createSetupStore,createSetupHandler,validateSetup} from '../../server/finance/setup.mjs';
import {createSummaryStore,summarize,summarizeContributions} from '../../server/finance/summary.mjs';
import {digest,COOKIE_NAME} from '../../server/auth/session.mjs';
import {parseAmount,formatSen,formatProgress,isSummary,isContributionSummary,initialPrivacy,canKeepSummary} from '../../src/features/finance/finance-state.mjs';
import {createManagementStore,createManagementHandler} from '../../server/finance/management.mjs';
import {createContributionStore,createContributionHandler,validateContribution} from '../../server/finance/contributions.mjs';
const now=2000000000,origin='https://example.test',key=n=>n.toString(16).padStart(64,'0');
const adapter=db=>({prepare(q){return {bind(...args){return {q,args,async first(){return db.prepare(q).get(...args)??null;},async all(){return {results:db.prepare(q).all(...args)};}};}};},async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const result=stmts.map(({q,args})=>{const s=db.prepare(q);return {results:s.all(...args)};});db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}});
async function fixture(connected=true){
 const db=createRehearsalDatabase({finance:true,contributions:true});
 db.exec("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1),('outsider',1); INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101),('outsider','Synthetic Outsider','en',1,100,101); INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103); INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL); ");
 if(connected)db.exec("UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner';");
 const ids={owner:key(100),partner:key(101),outsider:key(102)},hashes={};
 for(const [subject,id] of Object.entries(ids)){hashes[subject]=await digest(id);db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').run(hashes[subject],subject,'synthetic-only',now-1,now+100,now+100);}
 const store=createSetupStore(adapter(db)),summary=createSummaryStore(adapter(db));
 return {db,ids,hashes,store,summary};
}


test('self-attributed deposits, replays, audited reversals and encrypted restore preserve prior records',async()=>{
 const f=await fixture(),k=randomBytes(32);let restored;try{
  const {db,hashes}=f,store=createContributionStore(adapter(db));
  await f.store.create('owner',hashes.owner,{label:'Synthetic',openingSen:167000,targetSen:300000,expectedRevision:0},now);
  const a=db.prepare('SELECT id FROM finance_accounts').get().id;
  const opening=db.prepare('SELECT * FROM finance_events').get();
  const v={action:'record',accountId:a,requestKey:key(501),amountSen:83500};
  const own=await store.change('owner',hashes.owner,v,now);
  assert.equal(own.status,'created');assert.equal(own.receipt.amountSen,83500);
  assert.deepEqual((await store.change('owner',hashes.owner,v,now)).receipt,own.receipt);
  assert.equal((await store.change('owner',hashes.owner,{...v,amountSen:1},now)).status,'conflict');
  assert.equal((await store.change('owner',hashes.owner,{...v,contributorId:'partner'},now)).status,'invalid');
  const partner=await store.change('partner',hashes.partner,{...v,amountSen:40000},now);
  assert.equal(partner.status,'created');
  assert.equal((await f.summary.read('owner',hashes.owner,now)).balanceSen,290500);
  assert.deepEqual(db.prepare('SELECT contributor_id FROM finance_contribution_attributions ORDER BY contributor_id').all().map(x=>x.contributor_id),['owner','partner']);
  const undo={action:'reverse',eventId:own.receipt.eventId,requestKey:key(502)};
  assert.equal((await store.change('partner',hashes.partner,undo,now)).status,'conflict');
  assert.equal((await store.change('outsider',hashes.outsider,undo,now)).status,'denied');
  assert.equal((await store.change('owner',hashes.partner,undo,now)).status,'denied');
  const reversed=await store.change('owner',hashes.owner,undo,now);
  assert.equal(reversed.status,'created');assert.equal(reversed.receipt.amountSen,83500);assert.equal(reversed.receipt.relatedId,own.receipt.eventId);
  assert.deepEqual((await store.change('owner',hashes.owner,undo,now)).receipt,reversed.receipt);
  assert.equal((await store.change('owner',hashes.owner,{...undo,requestKey:key(503)},now)).status,'conflict');
  assert.equal((await store.change('owner',hashes.owner,{...undo,eventId:opening.id,requestKey:key(504)},now)).status,'conflict');
  assert.equal((await store.change('owner',hashes.owner,{...undo,eventId:reversed.receipt.eventId,requestKey:key(505)},now)).status,'conflict');
  assert.equal((await f.summary.read('partner',hashes.partner,now)).balanceSen,207000);
  assert.deepEqual(db.prepare('SELECT * FROM finance_events WHERE id=?').get(opening.id),opening);
  assert.equal(db.prepare('SELECT count(*) n FROM finance_events').get().n,4);
  assert.throws(()=>db.exec("DELETE FROM finance_contribution_attributions"),/immutable/);
  const before=snapshot(db);assert.equal(before.format,'romantika-durable-v4');const envelope=sealSnapshot(before,k);
  restored=restoreSnapshot(envelope,k);assert.deepEqual(snapshot(restored),before);
  assert.equal(restored.prepare('SELECT count(*) n FROM auth_sessions').get().n,0);
  assert.equal(restored.prepare('SELECT count(*) n FROM auth_allowed_users WHERE enabled<>0').get().n,0);
  assert.throws(()=>restoreSnapshot({...envelope,tag:Buffer.alloc(16).toString('base64')},k));
 }finally{restored?.close();f.db.close();k.fill(0);}
});
test('contribution restrictions: archived, private, life, invalid amounts, legacy and spent balance',async()=>{
 const f=await fixture();try{
 const {db,hashes}=f,store=createContributionStore(adapter(db)),h=hashes.owner;
 await f.store.create('owner',h,{label:'Synthetic',openingSen:0,targetSen:null,expectedRevision:0},now);
 const a=db.prepare('SELECT id FROM finance_accounts').get().id;
 for(const [id,purpose,visibility] of [[key(610),'wedding','private'],[key(611),'life','shared']]){
  db.prepare('INSERT INTO finance_accounts VALUES(?,?,?,?,?,?,?)').run(id,'space','owner','Other',purpose,visibility,now);
  assert.equal((await store.change('owner',h,{action:'record',accountId:id,amountSen:100,requestKey:key(612)},now)).status,'conflict');
 }
 const v={action:'record',accountId:a,amountSen:100,requestKey:key(613)};
 for(const amountSen of [0,-1,1.5,1e12+1,'100',null])assert.equal((await store.change('owner',h,{...v,amountSen},now)).status,'invalid');
 const mg=createManagementStore(adapter(db));assert.equal((await mg.change('owner',h,{accountId:a,requestKey:key(614),action:'archive',revision:0,beforeSen:0,afterSen:0,label:'Synthetic',keepTarget:true,goalRevision:0},now)).status,'saved');
 assert.equal((await store.change('owner',h,v,now)).status,'conflict');
 assert.equal((await mg.change('owner',h,{accountId:a,requestKey:key(615),action:'restore',revision:1,beforeSen:0,afterSen:0,label:'Synthetic',keepTarget:true,goalRevision:0},now)).status,'saved');
 const legacy=key(616);db.prepare("INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,destination_id,created_at) VALUES(?,'space','owner',?,'contribution',100,?,?)").run(legacy,v.requestKey,a,now);
 assert.equal((await store.change('owner',h,v,now)).status,'conflict');assert.equal(db.prepare('SELECT count(*) n FROM finance_contribution_attributions').get().n,0);
 assert.equal((await store.change('owner',h,{action:'reverse',eventId:legacy,requestKey:key(617)},now)).status,'conflict');
 const own=await store.change('owner',h,{...v,requestKey:key(618)},now);assert.equal(own.status,'created');
 assert.throws(()=>db.prepare("INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,source_id,related_id,created_at) VALUES(?,'space','partner',?,'reversal',100,?,?,?)").run(key(619),key(620),a,own.receipt.eventId,now),/attribution owner/);
 db.prepare("INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,source_id,created_at) VALUES(?,'space','owner',?,'expense',150,?,?)").run(key(621),key(622),a,now);
 assert.equal((await store.change('owner',h,{action:'reverse',eventId:own.receipt.eventId,requestKey:key(623)},now)).status,'conflict');
 assert.equal((await store.change('owner',h,{...v,requestKey:key(624)},now+100)).status,'denied');
 }finally{f.db.close();}
});
test('atomic attribution failure rolls back the ledger write',async()=>{
 const f=await fixture();try{
 await f.store.create('owner',f.hashes.owner,{label:'Synthetic',openingSen:0,targetSen:null,expectedRevision:0},now);
 const id=f.db.prepare('SELECT id FROM finance_accounts').get().id;
 f.db.exec("CREATE TRIGGER synthetic_attribution_failure BEFORE INSERT ON finance_contribution_attributions BEGIN SELECT RAISE(ABORT,'synthetic marker failure'); END;");
 await assert.rejects(createContributionStore(adapter(f.db)).change('owner',f.hashes.owner,{action:'record',accountId:id,requestKey:key(625),amountSen:100},now),/synthetic marker failure/);
 assert.equal(f.db.prepare('SELECT count(*) n FROM finance_events').get().n,0);
 assert.equal(f.db.prepare('SELECT count(*) n FROM finance_contribution_attributions').get().n,0);
 }finally{f.db.close();}
});
test('HTTP contribution endpoint gates disabled, origin, identity, body and receipts',async()=>{
 const f=await fixture();try{
 await f.store.create('owner',f.hashes.owner,{label:'Synthetic',openingSen:0,targetSen:null,expectedRevision:0},now);
 const v={action:'record',accountId:f.db.prepare('SELECT id FROM finance_accounts').get().id,requestKey:key(626),amountSen:100};
 const opts={origin,sessions:{authenticate:async id=>id===f.ids.owner?{subject:'owner'}:null},store:createContributionStore(adapter(f.db)),now:()=>now};
 const request=(body=v,headers={},method='POST')=>new Request(origin+'/api/finance/contributions',{method,headers:{origin,'content-type':'application/json',cookie:COOKIE_NAME+'='+f.ids.owner,...headers},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 const disabled=createContributionHandler(opts),handler=createContributionHandler({...opts,enabled:true});
 assert.equal((await disabled(request())).status,503);
 assert.equal((await handler(request(v,{origin:'https://other.test'}))).status,403);
 assert.equal((await handler(request(v,{'sec-fetch-site':'cross-site'}))).status,403);
 assert.equal((await handler(request(v,{cookie:''}))).status,401);
 assert.equal((await handler(request({...v,contributorId:'partner'}))).status,400);
 const empty=await handler(request(v,{},'GET'));assert.equal(empty.status,200);assert.equal((await empty.json()).activity.length,0);
 assert.equal((await handler(request(v,{},'DELETE'))).status,405);
 const r=await handler(request());assert.equal(r.status,201);assert.match(r.headers.get('cache-control'),/no-store/);
 const result=await r.json();const replay=await handler(request());assert.equal(replay.status,200);assert.deepEqual((await replay.json()).receipt,result.receipt);
 assert.equal((await handler(request({...v,amountSen:200}))).status,409);
 }finally{f.db.close();}
});

test('one snapshot: shared balance, original attribution, legacy exclusions, archived credit and viewer-relative totals',async()=>{
 const f=await fixture();try{
 const {db,hashes}=f,h=hashes.owner,store=createContributionStore(adapter(db)),summary=createSummaryStore(adapter(db),{contributions:true});
 await f.store.create('owner',h,{label:'Synthetic',openingSen:167000,targetSen:300000,expectedRevision:0},now);
 const a=db.prepare('SELECT id FROM finance_accounts').get().id;
 const record=(subject,amountSen,n)=>store.change(subject,hashes[subject],{action:'record',accountId:a,amountSen,requestKey:key(n)},now);
 const old=(await record('owner',83500,1001)).receipt;
 await record('owner',10000,1002);await record('partner',40000,1003);
 await store.change('owner',h,{action:'reverse',eventId:old.eventId,requestKey:key(1004)},now);
 const insert=(n,actor,kind,amount,source,dest,related=null)=>db.prepare('INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,source_id,destination_id,related_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run(key(n),'space',actor,key(n+10000),kind,amount,source,dest,related,now);
 insert(1010,'owner','contribution',2000,null,a); // legacy unmarked
 insert(1011,'partner','contribution',3000,null,a);
 insert(1012,'owner','reversal',3000,a,null,key(1011)); // legacy reversal recorded by different actor
 insert(1013,'owner','dividend',400,null,a);
 insert(1014,'owner','expense',1000,a,null);
 insert(1015,'partner','refund',500,null,a,key(1014));
 insert(1016,'owner','withdrawal',200,a,null);
 for(const [n,purpose,visibility] of [[1020,'wedding','private'],[1021,'life','shared'],[1022,'wedding','shared']]){
  db.prepare('INSERT INTO finance_accounts VALUES(?,?,?,?,?,?,?)').run(key(n),'space','owner','Other',purpose,visibility,now);
  if(n!==1022)insert(n+100,'owner','contribution',50000,null,key(n));
 }
 insert(1017,'owner','transfer',10000,a,key(1022));
 // Archive another shared account after its credited savings have been spent.
 const hist=await store.change('partner',hashes.partner,{action:'record',accountId:key(1022),amountSen:5000,requestKey:key(1023)},now);
 assert.equal(hist.status,'created');
 insert(1018,'owner','expense',15000,key(1022),null);
 const mg=createManagementStore(adapter(db));
 assert.equal((await mg.change('owner',h,{accountId:key(1022),requestKey:key(1024),action:'archive',revision:0,beforeSen:0,afterSen:0,label:'Other',keepTarget:true,goalRevision:1},now)).status,'saved');
 // Second active shared account must not multiply contribution sums.
 db.prepare('INSERT INTO finance_accounts VALUES(?,?,?,?,?,?,?)').run(key(1025),'space','owner','Second','wedding','shared',now);
 insert(1026,'owner','opening',1000,null,key(1025));
 const owner=await summary.read('owner',h,now),partner=await summary.read('partner',hashes.partner,now);
 assert.equal(owner.balanceSen,209700);
 assert.equal(owner.targetSen,300000);
 assert.deepEqual(owner.contributions,{youSen:10000,partnerSen:45000,combinedSen:55000,unallocatedSen:2000,partnerState:'connected'});
 assert.deepEqual(partner.contributions,{youSen:45000,partnerSen:10000,combinedSen:55000,unallocatedSen:2000,partnerState:'connected'});
 assert.deepEqual({...owner,contributions:undefined},{...partner,contributions:undefined});
 assert.ok(isSummary(owner));assert.ok(isSummary(partner));
 assert.equal(await summary.read('outsider',hashes.outsider,now),null);
 assert.equal(await summary.read('partner',h,now),null);
 assert.equal(await summary.read('owner',h,now+100),null);
 assert.ok(!Object.hasOwn(await f.summary.read('owner',h,now),'contributions'));
 assert.ok(!JSON.stringify(owner).includes('owner'));assert.ok(!JSON.stringify(owner).includes('partner-hash'));
 }finally{f.db.close();}
});
test('disconnected partner is null, connected zero is real, opening balance does not count',async()=>{
 const f=await fixture(false);try{
 const summary=createSummaryStore(adapter(f.db),{contributions:true}),h=f.hashes.owner;
 const before=await summary.read('owner',h,now);
 assert.equal(before.balanceSen,null);assert.deepEqual(before.contributions,{youSen:0,partnerSen:null,combinedSen:0,unallocatedSen:0,partnerState:'not_connected'});
 await f.store.create('owner',h,{label:'Synthetic',openingSen:167000,targetSen:null,expectedRevision:0},now);
 const a=f.db.prepare('SELECT id FROM finance_accounts').get().id;
 assert.equal((await createContributionStore(adapter(f.db)).change('owner',h,{action:'record',accountId:a,amountSen:83500,requestKey:key(1100)},now)).status,'created');
 const after=await summary.read('owner',h,now);
 assert.equal(after.balanceSen,250500);assert.equal(after.contributions.youSen,83500);assert.equal(after.contributions.partnerSen,null);
 assert.equal(await summary.read('partner',f.hashes.partner,now),null);
 f.db.exec("UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner'");
 assert.deepEqual((await summary.read('owner',h,now)).contributions,{youSen:83500,partnerSen:0,combinedSen:83500,unallocatedSen:0,partnerState:'connected'});
 assert.deepEqual((await summary.read('partner',f.hashes.partner,now)).contributions,{youSen:0,partnerSen:83500,combinedSen:83500,unallocatedSen:0,partnerState:'connected'});
 }finally{f.db.close();}
});
test('summary validation rejects overflow, inconsistent snapshots and malformed partner states',()=>{
 const row={partnerConnected:1,youSen:100,partnerSen:200,unallocatedSen:50};
 const valid=summarizeContributions([row,row]);assert.ok(isContributionSummary(valid));
 for(const bad of [{...row,youSen:-1},{...row,partnerSen:null},{...row,partnerConnected:0},{...row,youSen:Number.MAX_SAFE_INTEGER},{...row,unallocatedSen:Number.MAX_SAFE_INTEGER},{...row,partnerSen:0.5}])assert.throws(()=>summarizeContributions([bad]));
 assert.throws(()=>summarizeContributions([row,{...row,youSen:101}]));
 for(const bad of [{...valid,combinedSen:301},{...valid,partnerSen:null},{...valid,partnerState:'not_connected'},{...valid,unallocatedSen:-1},{...valid,youSen:Number.MAX_SAFE_INTEGER}])assert.equal(isContributionSummary(bad),false);
});

test('authorized contribution history includes original and reversal, scoped eligibility and legacy attribution',async()=>{
 const f=await fixture();try{
 const {db,hashes}=f,store=createContributionStore(adapter(db)),h=hashes.owner;
 await f.store.create('owner',h,{label:'Synthetic',openingSen:1000,targetSen:null,expectedRevision:0},now);
 const a=db.prepare('SELECT id FROM finance_accounts').get().id;
 const own=await store.change('owner',h,{action:'record',accountId:a,amountSen:83500,requestKey:key(1400)},now);
 const other=await store.change('partner',hashes.partner,{action:'record',accountId:a,amountSen:40000,requestKey:key(1401)},now);
 let history=await store.read('owner',h,now);
 assert.equal(history.accounts[0].balanceSen,124500);
 assert.equal(history.activity.find(x=>x.eventId===own.receipt.eventId).canReverse,1);
 assert.equal(history.activity.find(x=>x.eventId===other.receipt.eventId).canReverse,0);
 const partner=await store.read('partner',hashes.partner,now);
 assert.equal(partner.activity.find(x=>x.eventId===other.receipt.eventId).actor,'you');
 assert.equal(partner.activity.find(x=>x.eventId===other.receipt.eventId).canReverse,1);
 assert.equal(await store.read('outsider',hashes.outsider,now),null);
 assert.equal(await store.read('partner',h,now),null);
 assert.equal(await store.read('owner',h,now+100),null);
 const reversed=await store.change('owner',h,{action:'reverse',eventId:own.receipt.eventId,requestKey:key(1402)},now);
 db.prepare("INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,destination_id,created_at) VALUES(?,'space','owner',?,'contribution',200,?,?)").run(key(1403),key(1404),a,now);
 history=await store.read('owner',h,now);
 assert.equal(history.accounts[0].balanceSen,41200);
 assert.deepEqual(history.activity.map(x=>[x.kind,x.amountSen,x.actor,x.reversed,x.canReverse]),[['contribution',200,'unallocated',0,0],['reversal',83500,'you',1,0],['contribution',40000,'partner',0,0],['contribution',83500,'you',1,0]]);
 assert.equal(history.activity[1].originalId,own.receipt.eventId);assert.equal(history.activity[1].eventId,reversed.receipt.eventId);
 const mg=await createManagementStore(adapter(db),{contributions:true}).read('owner',h,now);
 assert.deepEqual(mg.contributions,history.activity);
 assert.ok(!Object.hasOwn(await createManagementStore(adapter(db)).read('owner',h,now),'contributions'));
 assert.ok(!JSON.stringify(history).includes('owner-hash'));assert.ok(!JSON.stringify(history).includes(key(1400)));
 }finally{f.db.close();}
});
