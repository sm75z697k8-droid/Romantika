import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createActivationStore} from '../../server/auth/activation-store.mjs';
import {createActivationHandler} from '../../server/auth/activation-handler.mjs';
import {createRecoveryProvider} from '../../server/auth/recovery-provider.mjs';
import {createVault} from '../../server/auth/session.mjs';
const origin='https://example.test',proof='a'.repeat(64),now=2000000000;
async function fixture(){
 const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
 for(const p of ['001_auth_sessions.sql','002_profiles.sql','003_workspaces.sql','004_invitations.sql','006_account_activation.sql'])sql.exec(readFileSync(new URL('../../server/migrations/'+p,import.meta.url),'utf8'));
 sql.prepare("INSERT INTO auth_allowed_users(subject) VALUES('owner')").run();
 sql.prepare("INSERT INTO profiles(user_id,display_name,locale,created_at,updated_at) VALUES('owner','Owner','en',?,?)").run(now,now);
 sql.prepare("INSERT INTO workspaces(id,owner_id,created_at,updated_at) VALUES('w','owner',?,?)").run(now,now);
 sql.prepare("INSERT INTO workspace_invitations(workspace_id,invitation_id,token_hash,recipient_email,created_at,expires_at) VALUES('w','i','hash','partner@example.test',?,?)").run(now,now+86400);
 const db={prepare(q){return{bind(...a){return{first:async()=>sql.prepare(q).get(...a)??null,run:async()=>({meta:{changes:sql.prepare(q).run(...a).changes}})}}}},batch:async statements=>{const rows=[];sql.exec('BEGIN');try{for(const s of statements)rows.push(await s.run());sql.exec('COMMIT');return rows;}catch(e){sql.exec('ROLLBACK');throw e;}}};
 const store=createActivationStore(db),vault=await createVault('ab'.repeat(32));
 let t=now,email='partner@example.test',updates=0,used=false;
 const provider={verifyInvite:async token=>{if(token!==proof||used)return null;used=true;return{subject:'partner',accessToken:'private-token'};},update:async()=>{updates++;return true;},revokeActivation:async()=>{}};
 const handler=createActivationHandler({enabled:true,origin,store,vault,provider,rateStore:{rate:async()=>1},verifyIdentity:async()=>({subject:'partner',email}),now:()=>t});
 const send=(action,body,cookie='',extra={})=>handler(new Request(origin+'/api/activation/'+action,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.1',cookie,...extra},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 return {sql,send,store,setTime:n=>t=n,setEmail:s=>email=s,updates:()=>updates};
}
test('verified invite creates restricted cookie, masked identity and no membership; explicit completion approves only the account',async()=>{
 const f=await fixture();try{
  assert.equal((await f.send('verify',{token:proof},'',{origin:'https://other.test'})).status,403);
  const r=await f.send('verify',{token:proof});assert.equal(r.status,200);assert.deepEqual(await r.json(),{verified:true,maskedEmail:'p••••@example.test',expiresAt:now+600,serverTime:now});const cookie=r.headers.get('set-cookie');assert.match(cookie,/HttpOnly; SameSite=Strict/);assert.ok(!cookie.includes('private-token'));
  assert.equal(f.sql.prepare("SELECT count(*) n FROM auth_allowed_users").get().n,1);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM workspace_members").get().n,1);
  assert.equal((await f.send('complete',{password:'a secure passphrase'})).status,400);
  const completed=await f.send('complete',{password:'a secure passphrase'},cookie.split(';')[0]);assert.equal(completed.status,200);assert.deepEqual(await completed.json(),{activated:true});
  assert.equal(f.sql.prepare("SELECT count(*) n FROM auth_allowed_users").get().n,2);
  assert.equal(f.sql.prepare("SELECT count(*) n FROM workspace_members").get().n,1);
  assert.equal(f.sql.prepare("SELECT accepted_at FROM workspace_invitations").get().accepted_at,null);
  assert.equal(f.sql.prepare("SELECT encrypted_credentials FROM auth_activations").get().encrypted_credentials,'');
  assert.equal((await f.send('complete',{password:'a secure passphrase'},cookie.split(';')[0])).status,400);assert.equal(f.updates(),1);
 }finally{f.sql.close();}
});
test('wrong email, expired authorization, revoked/replaced invitation cannot approve account',async()=>{
 for(const reason of ['email','expired','revoked','replaced']){
  const f=await fixture();try{if(reason==='email')f.setEmail('wrong@example.test');
   const r=await f.send('verify',{token:proof});
   if(reason==='email'){assert.equal(r.status,400);}else{assert.equal(r.status,200);if(reason==='expired')f.setTime(now+600);if(reason==='revoked')f.sql.prepare('UPDATE workspace_invitations SET revoked_at=?').run(now);if(reason==='replaced')f.sql.exec("UPDATE workspace_invitations SET invitation_id='new'");assert.equal((await f.send('complete',{password:'a secure passphrase'},r.headers.get('set-cookie').split(';')[0])).status,400);}
   assert.equal(f.sql.prepare('SELECT count(*) n FROM auth_allowed_users').get().n,1);assert.equal(f.updates(),0);
  }finally{f.sql.close();}
 }
});
test('activation is disabled by default and invite verification uses explicit provider type',async()=>{
 const h=createActivationHandler({enabled:false,origin});assert.deepEqual(await(await h(new Request(origin+'/api/activation/status'))).json(),{ready:false});
 const p=createRecoveryProvider({projectUrl:'https://example.supabase.co',publishableKey:'test',fetchImpl:async(url,o)=>{assert.equal(url.pathname,'/auth/v1/verify');assert.deepEqual(JSON.parse(o.body),{type:'invite',token_hash:proof});assert.equal(o.redirect,'manual');return Response.json({access_token:'test',user:{id:'partner',email_confirmed_at:'2026-01-01T00:00:00Z'}});}});
 assert.deepEqual(await p.verifyInvite(proof),{subject:'partner',accessToken:'test'});
});
