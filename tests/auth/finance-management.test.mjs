import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createRehearsalDatabase,snapshot,sealSnapshot,restoreSnapshot} from '../../tools/data-assurance/rehearsal.mjs';
import {createSetupStore,createSetupHandler,validateSetup} from '../../server/finance/setup.mjs';
import {createSummaryStore,summarize} from '../../server/finance/summary.mjs';
import {digest,COOKIE_NAME} from '../../server/auth/session.mjs';
import {parseAmount,formatSen,formatProgress,isSummary,initialPrivacy,canKeepSummary} from '../../src/features/finance/finance-state.mjs';
import {createManagementStore,createManagementHandler} from '../../server/finance/management.mjs';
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

test('audited correction, replay, reset, restore and encrypted lifecycle recovery',async()=>{
 const f=await fixture();const k=randomBytes(32);let restored;try{
  const {store,summary,db,hashes}=f,m=createManagementStore(adapter(db)),now=2000000000;
  assert.equal(await store.create('owner',hashes.owner,{label:'Synthetic',openingSen:167000,targetSen:300000,expectedRevision:0},now),'created');
  const a=(await m.read('owner',hashes.owner,now)).accounts[0];
  const v={accountId:a.id,requestKey:key(700),action:'correct',revision:0,beforeSen:167000,afterSen:150000,label:a.label,keepTarget:true,goalRevision:1};
  assert.equal((await m.change('owner',hashes.owner,v,now)).status,'saved');
  assert.equal((await m.change('owner',hashes.owner,v,now)).status,'saved');
  assert.equal((await m.change('partner',hashes.partner,{...v,requestKey:key(701)},now)).status,'conflict');
  assert.equal((await summary.read('partner',hashes.partner,now)).balanceSen,150000);
  assert.equal(db.prepare("SELECT count(*) n FROM finance_events WHERE kind='contribution'").get().n,0);
  const reset={...v,action:'reset',requestKey:key(702),revision:1,beforeSen:150000,afterSen:0};
  assert.equal((await m.change('owner',hashes.owner,reset,now)).status,'saved');
  assert.equal((await summary.read('owner',hashes.owner,now)).state,'target_only');
  assert.equal((await summary.read('owner',hashes.owner,now)).targetSen,300000);
  const restore={...reset,action:'restore',requestKey:key(703),revision:2,beforeSen:0};
  assert.equal((await m.change('owner',hashes.owner,restore,now)).status,'saved');
  assert.equal((await summary.read('owner',hashes.owner,now)).balanceSen,0);
  const before=snapshot(db);restored=restoreSnapshot(sealSnapshot(before,k),k);assert.deepEqual(snapshot(restored),before);
  assert.equal(await m.read('outsider',hashes.outsider,now),null);
  assert.equal((await m.change('outsider',hashes.outsider,{...restore,requestKey:key(704)},now)).status,'denied');
 }finally{restored?.close();f.db.close();k.fill(0);}
});
test('nonzero archive blocked; rename and reset clear target with revision checks; new setup allowed after reset',async()=>{
 const f=await fixture();try{
 const m=createManagementStore(adapter(f.db)),h=f.hashes.owner;
 await f.store.create('owner',h,{label:'A',openingSen:100,targetSen:500,expectedRevision:0},now);
 const a=(await m.read('owner',h,now)).accounts[0],v={accountId:a.id,requestKey:key(800),action:'archive',revision:0,beforeSen:100,afterSen:100,label:'A',keepTarget:true,goalRevision:1};
 assert.equal((await m.change('owner',h,v,now)).status,'conflict');
 assert.equal((await m.change('owner',h,{...v,action:'rename',label:'B',requestKey:key(801)},now)).status,'saved');
 const reset={...v,action:'reset',label:'B',revision:1,afterSen:0,keepTarget:false,requestKey:key(802)};
 assert.equal((await m.change('owner',h,{...reset,goalRevision:0},now)).status,'conflict');
 assert.equal((await m.change('owner',h,reset,now)).status,'saved');
 assert.equal((await f.summary.read('owner',h,now)).state,'unconfigured');
 assert.equal(await f.store.create('owner',h,{label:'C',openingSen:200,targetSen:null,expectedRevision:2},now),'created');
 assert.equal((await m.change('owner',h,{...reset,action:'restore',revision:2,beforeSen:0,keepTarget:true,requestKey:key(803)},now)).status,'conflict');
 }finally{f.db.close();}
});
