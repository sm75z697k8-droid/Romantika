import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createRehearsalDatabase,snapshot,sealSnapshot,openSnapshot,restoreSnapshot} from '../../tools/data-assurance/rehearsal.mjs';
import {createD1Store} from '../../server/auth/d1-store.mjs';
import {createWorkspaceStore} from '../../server/workspace/handler.mjs';
const now=2000000000;
const key=()=>randomBytes(32);
function fixture(couple=true){
 const db=createRehearsalDatabase();
 db.exec("INSERT INTO auth_allowed_users VALUES('owner-fixture',1),('partner-fixture',1),('unapproved-fixture',0); INSERT INTO profiles VALUES('owner-fixture','Synthetic Owner','en',1,100,101),('partner-fixture','Synthetic Partner','ms',1,100,101); INSERT INTO workspaces VALUES('workspace-fixture','owner-fixture','2020-02-29','2035-12-03',102,103);");
 if(couple){db.exec("INSERT INTO workspace_invitations VALUES('workspace-fixture','invite-fixture','invite-hash-fixture','partner@example.test',104,86504,NULL,NULL,NULL); UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner-fixture';");}
 else db.exec("INSERT INTO workspace_invitations VALUES('workspace-fixture','invite-fixture','invite-hash-fixture','partner@example.test',104,86504,NULL,NULL,NULL);");
 db.exec("INSERT INTO auth_sessions VALUES('old-hash-fixture','owner-fixture','old-secret-fixture',100,3000000000,3000000000,NULL); INSERT INTO auth_rate_limits VALUES('rate-fixture',1,3000000000); INSERT INTO auth_password_resets VALUES('owner-fixture','reset-claim-fixture',100,100,1); INSERT INTO auth_activations VALUES('activation-hash-fixture','partner-fixture','invite-fixture','partner@example.test','activation-secret-fixture',100,700,'verified'); INSERT INTO invitation_email_progress VALUES('invite-fixture','attempt-fixture',100,'submitted');");
 return db;
}
const count=(db,t)=>db.prepare('SELECT count(*) AS n FROM '+t).get().n;
test('encrypted durable round trip preserves both profiles, dates, membership and exact timestamps',()=>{
 const db=fixture(),k=key();let restored;
 try{
  const original=snapshot(db),sealed=sealSnapshot(original,k);
  assert.notEqual(sealed.iv,sealSnapshot(original,k).iv);
  assert.equal(JSON.stringify(sealed).includes('Synthetic Owner'),false);
  assert.deepEqual(openSnapshot(sealed,k),original);
  restored=restoreSnapshot(sealed,k);
  assert.deepEqual(snapshot(restored),original);
  assert.equal(count(restored,'workspace_members'),2);
  assert.equal(restored.prepare("SELECT role FROM workspace_members WHERE user_id='partner-fixture'").get().role,'partner');
 }finally{restored?.close();db.close();k.fill(0);}
});
test('old sessions, reset claims, invitation hashes, activation proofs and rate buckets never enter backup or restore',()=>{
 const db=fixture(false),k=key();let restored;
 try{
  const data=snapshot(db),serialized=JSON.stringify(data);
  for(const secret of ['old-secret-fixture','old-hash-fixture','invite-hash-fixture','partner@example.test','reset-claim-fixture','activation-secret-fixture','rate-fixture','attempt-fixture'])assert.equal(serialized.includes(secret),false);
  restored=restoreSnapshot(sealSnapshot(data,k),k);
  for(const t of ['auth_sessions','auth_rate_limits','workspace_invitations','auth_password_resets','auth_activations','invitation_email_progress']){assert.equal(count(db,t),1);assert.equal(count(restored,t),0);}
  assert.equal(count(restored,'workspace_members'),1);
  assert.equal(restored.prepare('SELECT count(*) AS n FROM auth_allowed_users WHERE enabled=1').get().n,0);
 }finally{restored?.close();db.close();k.fill(0);}
});
test('wrong key, corrupted ciphertext, modified format and malformed envelope fail closed',()=>{
 const db=fixture(),k=key(),wrong=key();
 try{
  const sealed=sealSnapshot(snapshot(db),k),bad=Buffer.from(sealed.ciphertext,'base64');bad[0]^=1;
  for(const [envelope,secret] of [[sealed,wrong],[{...sealed,ciphertext:bad.toString('base64')},k],[{...sealed,format:'future'},k],[{...sealed,tag:'AAAA'},k],[{...sealed,extra:true},k]])assert.throws(()=>restoreSnapshot(envelope,secret),/validation failed/);
 }finally{db.close();k.fill(0);wrong.fill(0);}
});
test('authenticated but invalid data or injected authorization is refused',()=>{
 const db=fixture(),k=key();
 try{
  for(const mutate of [p=>p.data.auth_allowed_users[0].enabled=1,p=>p.data.workspace_members.pop(),p=>p.data.workspace_members.push({...p.data.workspace_members[0]}),p=>p.data.profiles[0].locale='invalid',p=>p.data.workspaces[0].owner_id='missing-fixture',p=>p.data.auth_sessions=[]]){
   const p=snapshot(db);mutate(p);assert.throws(()=>restoreSnapshot(sealSnapshot(p,k),k),/validation failed/);
  }
  assert.equal(count(db,'workspace_members'),2);
 }finally{db.close();k.fill(0);}
});
test('unknown schema changes and attached databases cannot be silently backed up',()=>{
 const db=fixture();
 try{db.exec('CREATE TABLE future_money(amount INTEGER)');assert.throws(()=>snapshot(db),/validation failed/);db.exec('DROP TABLE future_money; ALTER TABLE profiles ADD COLUMN new_field TEXT');assert.throws(()=>snapshot(db),/validation failed/);}finally{db.close();}
 const other=fixture();try{other.exec("ATTACH DATABASE ':memory:' AS extra");assert.throws(()=>snapshot(other),/validation failed/);}finally{other.close();}
 const temp=fixture();try{temp.exec('CREATE TEMP TABLE profiles(user_id TEXT)');assert.throws(()=>snapshot(temp),/validation failed/);}finally{temp.close();}
 const foreign=new DatabaseSync(':memory:');try{assert.throws(()=>snapshot(foreign),/validation failed/);}finally{foreign.close();}
});
test('restored database denies old or invented access; synthetic reapproval still respects owner/partner boundaries',async()=>{
 const db=fixture(),k=key();let restored;
 try{
  restored=restoreSnapshot(sealSnapshot(snapshot(db),k),k);
  const adapter={prepare(q){return {bind(...args){return {async first(){return restored.prepare(q).get(...args)??null;}};}};}};
  const auth=createD1Store(adapter),workspace=createWorkspaceStore(adapter);
  assert.equal(await auth.allowed('owner-fixture'),false);
  assert.equal(await auth.allowed('partner-fixture'),false);
  assert.equal(await workspace.read('owner-fixture','old-hash-fixture',now),null);
  // Simulate independently reconciled test identities ONLY; no production reconciliation path exists.
  restored.exec("UPDATE auth_allowed_users SET enabled=1 WHERE subject IN ('owner-fixture','partner-fixture')");
  assert.equal(await workspace.read('owner-fixture','old-hash-fixture',now),null);
  for(const s of ['owner','partner'])restored.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').run(s+'-new-hash',s+'-fixture','synthetic-only',now-1,now+100,now+100);
  assert.equal((await workspace.read('owner-fixture','owner-new-hash',now)).role,'owner');
  assert.equal((await workspace.read('partner-fixture','partner-new-hash',now)).role,'partner');
  assert.equal(await workspace.read('unapproved-fixture','owner-new-hash',now),null);
  assert.equal(await workspace.canCreate('partner-fixture','partner-new-hash',now),false);
  assert.equal(await workspace.save('partner-fixture','partner-new-hash',{anniversary:null,weddingDate:null},now),null);
  assert.equal((await workspace.read('owner-fixture','owner-new-hash',now)).weddingDate,'2035-12-03');
 }finally{restored?.close();db.close();k.fill(0);}
});
test('empty workspace can be restored without creating accounts or data',()=>{
 const db=createRehearsalDatabase(),k=key();let restored;
 try{restored=restoreSnapshot(sealSnapshot(snapshot(db),k),k);assert.deepEqual(snapshot(restored),snapshot(db));assert.equal(count(restored,'auth_allowed_users'),0);}finally{restored?.close();db.close();k.fill(0);}
});
