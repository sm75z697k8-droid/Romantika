import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createInvitationStore,createInvitationHandler} from '../../server/invitation/handler.mjs';
import {createWorkspaceStore,createWorkspaceHandler} from '../../server/workspace/handler.mjs';
import {createProfileStore,createProfileHandler} from '../../server/profile/handler.mjs';
import {digest,COOKIE_NAME} from '../../server/auth/session.mjs';
const origin='https://example.test',now=2000000000;
const accounts={a:{subject:'a',email:'owner@example.test',token:'a'.repeat(64)},b:{subject:'b',email:'partner@example.test',token:'b'.repeat(64)},c:{subject:'c',email:'other@example.test',token:'c'.repeat(64)},d:{subject:'d',email:'partner@example.test',token:'d'.repeat(64)}};
async function fixture(){
 const sql=new DatabaseSync(':memory:');
 sql.exec('PRAGMA foreign_keys=ON');
 for(const filename of ['001_auth_sessions.sql','002_profiles.sql','003_workspaces.sql','004_invitations.sql','006_account_activation.sql','007_invitation_progress.sql'])sql.exec(readFileSync(new URL('../../server/migrations/'+filename,import.meta.url),'utf8'));
 // All records are disposable test data. Use the production prepared SQL and triggers.
 const db={prepare(query){return {bind(...args){return {async first(){const row=sql.prepare(query).get(...args);return row?{...row}:null;}};}};}};
 const profileStore=createProfileStore(db),workspaceStore=createWorkspaceStore(db),store=createInvitationStore(db);
 const sessions={authenticate:async token=>Object.values(accounts).find(a=>a.token===token)??null};
 let time=now;
 for(const a of Object.values(accounts)){
  sql.prepare('INSERT INTO auth_allowed_users(subject,enabled) VALUES(?,1)').run(a.subject);
  sql.prepare('INSERT INTO auth_sessions(session_hash,subject,encrypted_credentials,created_at,expires_at,idle_expires_at) VALUES(?,?,?,?,?,?)').run(await digest(a.token),a.subject,'test-only',now-1,now+200000,now+200000);
 }
 const profile=createProfileHandler({origin,sessions,store:profileStore,workspaceStore,now:()=>time});
 const workspace=createWorkspaceHandler({origin,sessions,store:workspaceStore,now:()=>time});
 const invite=createInvitationHandler({origin,sessions,store,now:()=>time});
 const send=async(handler,path,account,body,method=body===undefined?'GET':'POST')=>handler(new Request(origin+path,{method,headers:{origin,'content-type':'application/json',...(account?{cookie:COOKIE_NAME+'='+accounts[account].token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 for(const [account,displayName] of [['a','Owner'],['b','Partner'],['c','Stranger'],['d','Second recipient']]){
  assert.equal((await send(profile,'/api/profile',account,{displayName,locale:'en'},'PUT')).status,200);
 }
 return {sql,send,profile,workspace,invite,setTime:t=>time=t};
}
const dates={anniversary:'2020-02-29',weddingDate:'2035-12-03'};
test('real SQLite: workspace isolation, recipient preview, atomic acceptance, shared reads and owner-only setup',async()=>{
 const f=await fixture(),{sql,send,profile,workspace,invite}=f;
 try{
  assert.equal((await send(workspace,'/api/workspace','a',dates,'PUT')).status,200);
  assert.equal((await send(workspace,'/api/workspace','b',dates,'PUT')).status,403);
  assert.equal((await(await send(profile,'/api/profile','b')).json()).workspace,null);
  assert.equal((await send(invite,'/api/invitation/create','b',{email:'other@example.test'})).status,403);
  const created=await(await send(invite,'/api/invitation/create','a',{email:'partner@example.test'})).json();assert.match(created.token,/^[0-9a-f]{64}$/);
  const token=created.token;
  assert.equal(sql.prepare('SELECT token_hash FROM workspace_invitations').get().token_hash,await digest(token));
  const preview=async account=>(await(await send(invite,'/api/invitation/preview',account,{token})).json()).preview;
  assert.deepEqual(await preview('c'),{status:'unavailable'});
  assert.deepEqual(await preview('b'),{status:'verified',displayName:'Owner',expiresAt:now+86400});
  assert.equal((await send(invite,'/api/invitation/accept','c',{token})).status,403);
  assert.equal((await send(invite,'/api/invitation/accept','b',{token})).status,200);
  assert.equal((await send(invite,'/api/invitation/accept','b',{token})).status,403);
  assert.equal((await send(invite,'/api/invitation/accept','d',{token})).status,403);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM workspace_members').get().n,2);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM workspaces').get().n,1);
  const a=await(await send(profile,'/api/profile','a')).json(),b=await(await send(profile,'/api/profile','b')).json(),c=await(await send(profile,'/api/profile','c')).json();
  assert.deepEqual(a.workspace,{...dates,role:'owner',partnerName:'Partner'});
  assert.deepEqual(b.workspace,{...dates,role:'partner',partnerName:'Owner'});
  assert.equal(a.profile.completedChapters,3);assert.equal(b.profile.completedChapters,3);assert.equal(c.workspace,null);
  assert.equal((await send(workspace,'/api/workspace','b',{anniversary:null,weddingDate:null},'PUT')).status,403);
  assert.equal((await send(invite,'/api/invitation/revoke','a',{id:created.invitation.id})).status,409);
  assert.equal((await send(invite,'/api/invitation/create','a',{email:'other@example.test'})).status,403);
  const updated={...dates,weddingDate:'2036-12-03'};
  assert.equal((await send(workspace,'/api/workspace','a',updated,'PUT')).status,200);
  assert.equal((await(await send(workspace,'/api/workspace','b')).json()).workspace.weddingDate,updated.weddingDate);
  assert.equal((await send(profile,'/api/profile','b',{displayName:'New Partner',locale:'ms'},'PUT')).status,200);
  assert.equal((await(await send(profile,'/api/profile','a')).json()).workspace.partnerName,'New Partner');
  sql.prepare('UPDATE auth_allowed_users SET enabled=0 WHERE subject=?').run('b');
  assert.equal((await(await send(profile,'/api/profile','a')).json()).workspace.partnerName,null);
  assert.equal((await(await send(workspace,'/api/workspace','b')).json()).workspace,null);
 }finally{sql.close();}
});
test('real SQLite: replacement, revocation, expiry and revoked session block preview and acceptance',async()=>{
 const f=await fixture(),{sql,send,workspace,invite,setTime}=f;
 try{
  assert.equal((await send(workspace,'/api/workspace','a',dates,'PUT')).status,200);
  const create=async()=>{const r=await send(invite,'/api/invitation/create','a',{email:'partner@example.test'});assert.equal(r.status,200);return r.json();};
  const a=await create(),b=await create();assert.notEqual(a.token,b.token);
  const preview=async(account,token)=>(await(await send(invite,'/api/invitation/preview',account,{token})).json()).preview;
  assert.deepEqual(await preview('b',a.token),{status:'unavailable'});
  assert.equal((await send(invite,'/api/invitation/revoke','a',{id:a.invitation.id})).status,409);
  assert.equal((await send(invite,'/api/invitation/revoke','b',{id:b.invitation.id})).status,409);
  assert.equal((await send(invite,'/api/invitation/revoke','a',{id:b.invitation.id})).status,200);
  assert.deepEqual(await preview('b',b.token),{status:'unavailable'});
  const c=await create();setTime(now+86400);
  assert.deepEqual(await preview('b',c.token),{status:'expired'});
  assert.deepEqual(await preview('c',c.token),{status:'unavailable'});
  assert.equal((await send(invite,'/api/invitation/accept','b',{token:c.token})).status,403);
  const d=await create();
  sql.prepare('UPDATE auth_sessions SET revoked_at=? WHERE subject=?').run(now+86400,'b');
  assert.deepEqual(await preview('b',d.token),{status:'unavailable'});
  assert.equal((await send(invite,'/api/invitation/accept','b',{token:d.token})).status,403);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM workspace_members').get().n,1);
 }finally{sql.close();}
});

test('real SQLite: both members edit and clear milestones while stale drafts require review',async()=>{
 const f=await fixture(),{sql,send,workspace,invite}=f;
 try{
  const initial={anniversary:'2020-02-29',weddingDate:'2035-12-03'},edited={...initial,weddingDate:'2036-01-01'};
  assert.equal((await send(workspace,'/api/workspace','a',initial,'PUT')).status,200);
  const patch=(actor,dates,expected)=>send(workspace,'/api/workspace',actor,{dates,expected},'PATCH');
  assert.equal((await patch('a',edited,initial)).status,200);
  const stale=await patch('a',{anniversary:null,weddingDate:null},initial);assert.equal(stale.status,409);assert.equal((await stale.json()).workspace.weddingDate,edited.weddingDate);
  assert.equal((await patch('c',initial,edited)).status,403);
  const created=await(await send(invite,'/api/invitation/create','a',{email:'partner@example.test'})).json();
  assert.equal((await patch('b',initial,edited)).status,403,'an invitation alone is not membership');
  assert.equal((await send(invite,'/api/invitation/accept','b',{token:created.token})).status,200);
  const membership=()=>sql.prepare('SELECT * FROM workspace_members ORDER BY user_id').all();
  const before=membership();
  const ours={anniversary:'2020-03-01',weddingDate:'2036-02-29'},empty={anniversary:null,weddingDate:null};
  const conflict=await patch('b',ours,initial);
  assert.equal(conflict.status,409);
  assert.deepEqual(await conflict.json(),{error:'milestones_changed',workspace:{...edited,role:'partner',partnerName:'Owner'}});
  const saved=await patch('b',ours,edited);
  assert.equal(saved.status,200);
  assert.deepEqual(await saved.json(),{workspace:{...ours,role:'partner'}});
  assert.deepEqual((await (await send(workspace,'/api/workspace','a')).json()).workspace,{...ours,role:'owner',partnerName:'Partner'});
  assert.equal((await patch('a',empty,edited)).status,409,'stale owner cannot overwrite partner');
  assert.equal((await patch('b',empty,ours)).status,200);
  assert.equal((await patch('b',edited,empty)).status,200);
  assert.equal((await patch('a',empty,edited)).status,200);
  assert.equal((await patch('a',initial,empty)).status,200);
  assert.equal((await send(workspace,'/api/workspace','b',empty,'PUT')).status,403);
  assert.equal(sql.prepare('SELECT owner_id FROM workspaces').get().owner_id,'a');
  assert.deepEqual(membership(),before);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM workspaces').get().n,1);
  assert.equal((await(await send(workspace,'/api/workspace','b')).json()).workspace.weddingDate,initial.weddingDate);
 }finally{sql.close();}
});

test('real SQLite: the date write rechecks membership and session, rejects extra fields and never leaks conflicts',async()=>{
 const {sql,send,workspace,invite,setTime}=await fixture();
 try{
  await send(workspace,'/api/workspace','a',dates,'PUT');
  const {token}=await (await send(invite,'/api/invitation/create','a',{email:'partner@example.test'})).json();
  assert.equal((await send(invite,'/api/invitation/accept','b',{token})).status,200);
  const patch=body=>send(workspace,'/api/workspace','b',body,'PATCH');
  const body={dates:{anniversary:null,weddingDate:null},expected:dates};
  for(const extra of [{role:'owner'},{owner_id:'b'},{workspace_id:'other'}]){
   assert.equal((await patch({...body,dates:{...body.dates,...extra}})).status,400);
  }
  assert.equal((await patch({...body,dates:{...dates,weddingDate:'2019-01-01'}})).status,400);
  const denied=async()=>{
   for(const expected of [dates,body.dates]){
    const r=await patch({...body,expected});
    assert.equal(r.status,403);
    assert.deepEqual(await r.json(),{error:'not_permitted'});
   }
  };
  setTime(now+200000);await denied();setTime(now);
  sql.exec("UPDATE auth_allowed_users SET enabled=0 WHERE subject='b'");
  await denied();
  sql.exec("UPDATE auth_allowed_users SET enabled=1 WHERE subject='b'");
  sql.exec("UPDATE auth_sessions SET revoked_at=2000000000 WHERE subject='b'");
  await denied();
  sql.exec("UPDATE auth_sessions SET revoked_at=NULL WHERE subject='b'; DELETE FROM workspace_members WHERE user_id='b'");
  await denied();
  assert.equal(sql.prepare('SELECT anniversary FROM workspaces').get().anniversary,dates.anniversary);
  assert.equal(sql.prepare('SELECT wedding_date FROM workspaces').get().wedding_date,dates.weddingDate);
 }finally{sql.close();}
});

test('real SQLite: profile PATCH preserves progress, rejects stale values and isolates partner profiles',async()=>{
 const {sql,send,profile,workspace,invite}=await fixture();
 try{
  const base={displayName:'Owner',locale:'en'},next={displayName:'Owner updated',locale:'ms'};
  assert.equal((await send(workspace,'/api/workspace','a',dates,'PUT')).status,200);
  const created=await(await send(invite,'/api/invitation/create','a',{email:'partner@example.test'})).json();
  assert.equal((await send(invite,'/api/invitation/accept','b',{token:created.token})).status,200);
  assert.equal((await send(invite,'/api/invitation/finish','a',{})).status,200);
  const patch=(actor,values,expected)=>send(profile,'/api/profile',actor,{profile:values,expected},'PATCH');
  const r=await patch('a',next,base);assert.equal(r.status,200);assert.deepEqual((await r.json()).profile,{...next,completedChapters:3});
  const stale=await patch('a',base,base);assert.equal(stale.status,409);assert.deepEqual((await stale.json()).profile,{...next,completedChapters:3});
  const partnerBefore=(await(await send(profile,'/api/profile','b')).json()).profile;
  assert.equal(partnerBefore.displayName,'Partner');assert.equal(partnerBefore.locale,'en');
  assert.equal((await patch('b',base,next)).status,409);
  assert.equal((await patch('b',{displayName:'Partner updated',locale:'ms'},{displayName:'Partner',locale:'en'})).status,200);
  assert.deepEqual((await(await send(profile,'/api/profile','a')).json()).profile,{...next,completedChapters:3});
  sql.prepare('UPDATE auth_allowed_users SET enabled=0 WHERE subject=?').run('a');
  assert.equal((await patch('a',base,next)).status,401);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM workspace_members').get().n,2);
 }finally{sql.close();}
});

test('real SQLite: email recipient lookup is restricted to owner, current invitation and live session',async()=>{
 const {sql,send,workspace,invite}=await fixture();
 try{
  assert.equal((await send(workspace,'/api/workspace','a',dates,'PUT')).status,200);
  const created=await(await send(invite,'/api/invitation/create','a',{email:'partner@example.test'})).json();
  const db={prepare(query){return{bind(...args){return{async first(){return sql.prepare(query).get(...args)??null;}}}}}};
  const store=createInvitationStore(db),hash=await digest(accounts.a.token);
  // Fixture preapproves multiple test accounts, while the live app permits only one pending partner.
  sql.prepare('UPDATE auth_allowed_users SET enabled=0 WHERE subject<>?').run('a');
  assert.equal(await store.emailRecipient('a',hash,created.invitation.id,now),'partner@example.test');
  assert.equal(await store.emailRecipient('b',await digest(accounts.b.token),created.invitation.id,now),null);
  assert.equal(await store.emailRecipient('a',hash,'c'.repeat(64),now),null);
  assert.equal(await store.emailRecipient('a',hash,created.invitation.id,now+86400),null);
  await send(invite,'/api/invitation/revoke','a',{id:created.invitation.id});
  assert.equal(await store.emailRecipient('a',hash,created.invitation.id,now),null);
 }finally{sql.close();}
});

test('single-link consent: only completed activation subject and exact current invitation, never automatic membership',async()=>{
 const {sql,send,workspace,invite,setTime}=await fixture();
 try{
  await send(workspace,'/api/workspace','a',dates,'PUT');
  const create=async()=> (await(await send(invite,'/api/invitation/create','a',{email:'partner@example.test'})).json());
  const old=await create();
  const grant=(id,state='completed')=>sql.prepare("INSERT INTO auth_activations(handle_hash,subject,invitation_id,recipient_email,encrypted_credentials,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,?)").run(id,'b',id,'partner@example.test','',now,now+600,state);
  grant(old.invitation.id);
  const preview=async a=>(await(await send(invite,'/api/invitation/activated-preview',a,{})).json()).preview;
  assert.equal((await preview('b')).invitationId,old.invitation.id);
  assert.deepEqual(await preview('d'),{status:'unavailable'});
  assert.equal(sql.prepare('SELECT count(*) AS n FROM workspace_members').get().n,1);
  const current=await create();
  assert.equal((await send(invite,'/api/invitation/activated-accept','b',{id:old.invitation.id})).status,403);
  assert.deepEqual(await preview('b'),{status:'unavailable'});
  grant(current.invitation.id,'verified');assert.deepEqual(await preview('b'),{status:'unavailable'});
  sql.prepare("UPDATE auth_activations SET state='completed' WHERE invitation_id=?").run(current.invitation.id);
  const owner=await(await send(invite,'/api/invitation','a')).json();assert.equal(owner.progress.activated,true);
  assert.equal((await send(invite,'/api/invitation/activated-accept','d',{id:current.invitation.id})).status,403);
  setTime(now+86400);assert.equal((await send(invite,'/api/invitation/activated-accept','b',{id:current.invitation.id})).status,403);
  setTime(now+1);
  assert.equal((await send(invite,'/api/invitation/activated-accept','b',{id:current.invitation.id})).status,200);
  assert.equal((await send(invite,'/api/invitation/activated-accept','b',{id:current.invitation.id})).status,403);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM workspace_members').get().n,2);
 }finally{sql.close();}
});
test('durable owner-only email progress survives fresh reads and rejects stale attempts',async()=>{
 const {sql,send,workspace,invite}=await fixture();
 try{
  await send(workspace,'/api/workspace','a',dates,'PUT');
  const {invitation}=await(await send(invite,'/api/invitation/create','a',{email:'partner@example.test'})).json();
  const db={prepare(q){return{bind(...args){return{first:async()=>sql.prepare(q).get(...args)??null}}}}};
  const store=createInvitationStore(db),hash=await digest(accounts.a.token);
  assert.equal(await store.beginEmail('a',hash,invitation.id,'one',now),true);
  assert.equal((await store.progress('a',hash,invitation.id,now)).emailStatus,'unknown');
  assert.equal(await store.beginEmail('a',hash,invitation.id,'two',now+120),true);
  await store.finishEmail(invitation.id,'one','submitted');
  assert.equal((await store.progress('a',hash,invitation.id,now+120)).emailStatus,'unknown');
  await store.finishEmail(invitation.id,'two','failed');
  assert.equal((await(await send(invite,'/api/invitation','a')).json()).progress.emailStatus,'failed');
  assert.equal(await store.progress('b',await digest(accounts.b.token),invitation.id,now),null);
 }finally{sql.close();}
});
