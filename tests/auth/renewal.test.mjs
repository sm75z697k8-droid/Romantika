import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createVault,createSessions,digest,SESSION_ABSOLUTE_SECONDS} from '../../server/auth/session.mjs';
import {createD1Store} from '../../server/auth/d1-store.mjs';
import {createRefreshVerifier} from '../../server/auth/provider.mjs';
const identity={subject:'a',accessToken:'access-one',refreshToken:'refresh-one',expiresIn:300};
const next={subject:'a',accessToken:'access-two',refreshToken:'refresh-two',expiresIn:300};
async function fixture(refreshIdentity){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('../../server/migrations/001_auth_sessions.sql',import.meta.url),'utf8'));
 sql.prepare('INSERT INTO auth_allowed_users(subject,enabled) VALUES(?,1)').run('a');
 const db={prepare(query){return{bind(...args){return {first:async()=>sql.prepare(query).get(...args)??null,run:async()=>({meta:{changes:sql.prepare(query).run(...args).changes}})};}};},batch:async statements=>{for(const s of statements)await s.run();}};
 const store=createD1Store(db),vault=await createVault('ab'.repeat(32));let t=1000;
 const config={store,vault,refreshIdentity,verifyIdentity:async token=>['access-one','access-two'].includes(token)?{subject:'a',email:'a@example.test'}:null,now:()=>t,wait:()=>Promise.resolve()};
 const sessions=createSessions(config),other=createSessions(config);
 const started=await sessions.start(identity);const hash=await digest(started.id);
 return {sql,store,vault,sessions,other,started,hash,time:n=>t=n};
}
test('renewable session uses atomic D1 compare-and-swap, encrypted rotated tokens and fixed absolute limit',async()=>{
 let calls=0;const f=await fixture(async token=>{calls++;assert.equal(token,'refresh-one');return next;});
 try{
  assert.equal(f.started.maxAge,SESSION_ABSOLUTE_SECONDS);
  f.time(1200);assert.equal((await f.sessions.authenticate(f.started.id)).subject,'a');assert.equal(calls,1);
  assert.equal((await f.other.authenticate(f.started.id)).subject,'a');assert.equal(calls,1);
  const row=await f.store.find(f.hash);assert.equal(row.expires_at,1000+SESSION_ABSOLUTE_SECONDS);
  assert.ok(!row.encrypted_credentials.includes('refresh-two'));
  assert.equal((await f.vault.open(row.encrypted_credentials,f.hash+':a')).refreshToken,'refresh-two');
  f.time(row.idle_expires_at);assert.equal(await f.sessions.authenticate(f.started.id),null);assert.equal(calls,1);
 }finally{f.sql.close();}
});
test('concurrent isolates cannot refresh the same token twice; logout wins over in-flight refresh',async()=>{
 let release,entered;const begin=new Promise(r=>entered=r),hold=new Promise(r=>release=r);let calls=0;
 const f=await fixture(async()=>{calls++;entered();await hold;return next;});
 try{f.time(1200);const pending=f.sessions.authenticate(f.started.id);await begin;
  await assert.rejects(()=>f.other.authenticate(f.started.id),/AUTH-REFRESH-BUSY/);assert.equal(calls,1);
  await f.other.logout(f.started.id);release();assert.equal(await pending,null);
  const row=await f.store.find(f.hash);assert.notEqual(row.revoked_at,null);assert.equal(row.encrypted_credentials,'');
 }finally{release();f.sql.close();}
});
test('uncertain rotation never replays the previous token; expired lock is conditionally revoked',async()=>{
 let calls=0;const f=await fixture(async()=>{calls++;throw Error('network');});
 try{f.time(1200);await assert.rejects(()=>f.sessions.authenticate(f.started.id),/AUTH-REFRESH-UNCERTAIN/);
  await assert.rejects(()=>f.other.authenticate(f.started.id),/AUTH-REFRESH-BUSY/);f.time(1235);
  assert.equal(await f.other.authenticate(f.started.id),null);assert.equal(calls,1);assert.equal((await f.store.find(f.hash)).encrypted_credentials,'');
 }finally{f.sql.close();}
});
test('provider refusal or mismatched refresh identity never grants access',async()=>{
 for(const response of [null,{...next,subject:'other'}]){
  const f=await fixture(async()=>response);
  try{f.time(1200);assert.equal(await f.sessions.authenticate(f.started.id),null);assert.equal((await f.store.find(f.hash)).encrypted_credentials,'');}finally{f.sql.close();}
 }
});
test('refresh transport sends credentials only to configured provider and rejects redirects',async()=>{
 const config={projectUrl:'https://example.supabase.co',publishableKey:'test-key'};
 const response={access_token:'a',refresh_token:'b',expires_in:3600,user:{id:'a',email_confirmed_at:'2026-01-01T00:00:00Z'}};
 const refresh=createRefreshVerifier({...config,fetchImpl:async(url,opts)=>{assert.equal(url.href,'https://example.supabase.co/auth/v1/token?grant_type=refresh_token');assert.deepEqual(JSON.parse(opts.body),{refresh_token:'test-refresh'});assert.equal(opts.redirect,'manual');return Response.json(response);}});
 assert.deepEqual(await refresh('test-refresh'),{subject:'a',accessToken:'a',refreshToken:'b',expiresIn:3600});
 assert.equal(await createRefreshVerifier({...config,fetchImpl:async()=>new Response('',{status:400})})('test-refresh'),null);
 await assert.rejects(()=>createRefreshVerifier({...config,fetchImpl:async()=>new Response(null,{status:307,headers:{location:'https://other.test'}})})('test-refresh'),{code:'unavailable'});
});
