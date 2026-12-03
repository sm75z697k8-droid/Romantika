import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRehearsalDatabase,snapshot} from '../../tools/data-assurance/rehearsal.mjs';
import {createLedgerStore,parseMYR,validateEvent} from '../../server/finance/ledger.mjs';
const now=2000000000;
const key=n=>n.toString(16).padStart(64,'0');
function fixture(){
 const db=createRehearsalDatabase();
 db.exec("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1),('outsider',1); INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101),('outsider','Synthetic Outsider','en',1,100,101); INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103); INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL); UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner';");
 for(const name of ['owner','partner','outsider'])db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').run(name+'-hash',name,'synthetic',now-1,now+100,now+100);
 const before=snapshot(db);
 db.exec(readFileSync(new URL('../../server/migrations/008_finance.sql',import.meta.url),'utf8'));db.exec(readFileSync(new URL('../../server/migrations/009_finance_management.sql',import.meta.url),'utf8'));
 const adapter={prepare(q){return {bind(...args){return {async first(){return db.prepare(q).get(...args)??null;},async all(){return {results:db.prepare(q).all(...args)};}};}};}};
 const ledger=createLedgerStore(adapter);
 const account=(actor='owner',purpose='wedding',visibility='shared')=>ledger.createAccount(actor,actor+'-hash',{label:'Synthetic',purpose,visibility},now);
 const append=(actor,input)=>ledger.append(actor,actor+'-hash',input,now);
 const balance=async actor=>(await ledger.sharedWeddingBalances(actor,actor+'-hash',now))?.reduce((sum,r)=>sum+r.balanceSen,0);
 return {db,ledger,before,account,append,balance};
}
const event=(n,kind,amountSen,sourceId=null,destinationId=null,relatedId=null)=>({requestKey:key(n),kind,amountSen,sourceId,destinationId,relatedId});
test('decimal MYR parsing is exact; rejects fractional sen and invalid inputs',()=>{
 for(const [v,n] of [['0',0],['0.01',1],['10.10',1010],['10000000000',1000000000000]])assert.equal(parseMYR(v),n);
 for(const v of ['1.001','-1','01','1e3','10000000000.01',1.1,'NaN','1,000'])assert.equal(parseMYR(v),null);
 assert.equal(validateEvent({...event(1,'contribution',1,null,key(2)),actorId:'partner'}),null);
 assert.equal(validateEvent(event(1,'transfer',0,key(2),key(3))),null);
});
test('staged schema leaves existing records unchanged and legacy backups refuse unknown schema',()=>{
 const f=fixture();try{
  for(const [t,rows] of Object.entries(f.before.data)){
   const cols=Object.keys(rows[0]??{});if(!cols.length)continue;
   const actual=f.db.prepare('SELECT '+cols.join(',')+' FROM '+t+' ORDER BY '+cols[0]).all().map(r=>({...r}));
   assert.deepEqual(actual,[...rows].sort((a,b)=>a[cols[0]]<b[cols[0]]?-1:a[cols[0]]>b[cols[0]]?1:0));
  }
  assert.throws(()=>snapshot(f.db),/validation failed/);
 }finally{f.db.close();}
});
test('shared wedding balance excludes private and life accounts, and transfers conserve money',async()=>{
 const f=fixture();try{
  assert.deepEqual(await f.ledger.sharedWeddingBalances('owner','owner-hash',now),[]);
  const a=await f.account(),b=await f.account('partner'),p=await f.account('owner','wedding','private'),l=await f.account('owner','life');
  await f.append('owner',event(1,'opening',100000,null,a.id));
  await f.append('partner',event(2,'contribution',50000,null,b.id));
  await f.append('owner',event(3,'dividend',1000,null,a.id));
  await f.append('owner',event(4,'transfer',20000,a.id,b.id));
  await f.append('owner',event(5,'opening',50000,null,p.id));
  await f.append('owner',event(6,'opening',70000,null,l.id));
  assert.equal(await f.balance('owner'),151000);assert.equal(await f.balance('partner'),151000);
  await f.append('owner',event(7,'transfer',10000,a.id,l.id));
  assert.equal(await f.balance('owner'),141000);
  await assert.rejects(f.append('owner',event(8,'transfer',1,p.id,a.id)),/visibility boundary/);
  await assert.rejects(f.append('partner',event(9,'withdrawal',1,p.id)),/finance source/);
 }finally{f.db.close();}
});
test('refunds, withdrawal, expense and reversals are exact, bounded and immutable',async()=>{
 const f=fixture();try{
  const a=await f.account();
  await f.append('owner',event(1,'opening',10000,null,a.id));
  const exp=(await f.append('owner',event(2,'expense',4000,a.id))).event;
  const refund=(await f.append('partner',event(3,'refund',1500,null,a.id,exp.id))).event;
  assert.equal(await f.balance('owner'),7500);
  await assert.rejects(f.append('partner',event(4,'refund',2501,null,a.id,exp.id)),/invalid refund/);
  await assert.rejects(f.append('owner',event(5,'reversal',4000,null,a.id,exp.id)),/invalid reversal/);
  await f.append('partner',event(6,'reversal',1500,a.id,null,refund.id));
  await f.append('owner',event(7,'reversal',4000,null,a.id,exp.id));
  assert.equal(await f.balance('owner'),10000);
  await assert.rejects(f.append('owner',event(8,'reversal',4000,null,a.id,exp.id)));
  await f.append('owner',event(9,'withdrawal',2000,a.id));
  assert.equal(await f.balance('owner'),8000);
  await assert.rejects(f.append('owner',event(10,'withdrawal',8001,a.id)),/insufficient balance/);
  assert.throws(()=>f.db.prepare('DELETE FROM finance_events WHERE id=?').run(exp.id),/immutable/);
  assert.throws(()=>f.db.prepare('UPDATE finance_events SET amount_sen=1 WHERE id=?').run(exp.id),/immutable/);
 }finally{f.db.close();}
});
test('idempotent retries do not double count and conflicting payloads cannot overwrite',async()=>{
 const f=fixture();try{
  const a=await f.account(),v=event(1,'contribution',5000,null,a.id);
  const first=await f.append('owner',v),second=await f.append('owner',v);
  assert.equal(first.status,'created');assert.equal(second.status,'replayed');assert.equal(second.event.id,first.event.id);
  assert.equal((await f.append('owner',{...v,amountSen:6000})).status,'conflict');
  assert.equal(await f.balance('owner'),5000);
  const spend=await Promise.allSettled([f.append('owner',event(2,'withdrawal',4000,a.id)),f.append('partner',event(3,'withdrawal',4000,a.id))]);
  assert.equal(spend.filter(x=>x.status==='fulfilled').length,1);assert.equal(await f.balance('owner'),1000);
 }finally{f.db.close();}
});
test('no membership, wrong session, expired or revoked session and disabled identity fail closed',async()=>{
 const f=fixture();try{
  const a=await f.account();
  assert.equal(await f.account('outsider'),null);
  assert.equal((await f.append('outsider',event(1,'contribution',100,null,a.id))).status,'denied');
  assert.equal(await f.ledger.sharedWeddingBalances('outsider','outsider-hash',now),null);
  assert.equal(await f.ledger.sharedWeddingBalances('partner','owner-hash',now),null);
  assert.equal(await f.ledger.sharedWeddingBalances('owner','owner-hash',now+100),null);
  f.db.exec("UPDATE auth_sessions SET revoked_at=1 WHERE subject='partner'");
  assert.equal((await f.append('partner',event(2,'contribution',100,null,a.id))).status,'denied');
  f.db.exec("UPDATE auth_allowed_users SET enabled=0 WHERE subject='owner'");
  assert.equal(await f.ledger.sharedWeddingBalances('owner','owner-hash',now),null);
 }finally{f.db.close();}
});
test('same-account transfers, repeated opening, and balance overflow rejected',async()=>{
 const f=fixture();try{
  const a=await f.account();
  await f.append('owner',event(1,'opening',1000000000000,null,a.id));
  await assert.rejects(f.append('owner',event(2,'contribution',1,null,a.id)),/balance limit/);
  await f.append('owner',event(3,'withdrawal',100,a.id));
  await assert.rejects(f.append('owner',event(4,'opening',1,null,a.id)),/opening already recorded/);
  assert.equal((await f.append('owner',event(5,'transfer',1,a.id,a.id))).status,'invalid');
 }finally{f.db.close();}
});
