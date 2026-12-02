import test from 'node:test';
import assert from 'node:assert/strict';
import {createVault,createSessions,readCookie,sessionCookie,digest,COOKIE_NAME} from '../../server/auth/session.mjs';
import {createAuthHandler} from '../../server/auth/handler.mjs';
const identity={subject:'user-a',accessToken:'access-secret',refreshToken:'refresh-secret',expiresIn:3600};
async function fixture(){
  const rows=new Map();let t=1000,allowed=true,provider=true;
  const store={allowed:async s=>allowed&&s==='user-a',replace:async(old,row)=>{if(old&&rows.has(old))rows.get(old).revoked_at=t;rows.set(row.session_hash,{...row,revoked_at:null});},find:async h=>rows.get(h),touch:async(h,n,idle)=>{const row=rows.get(h);if(!row||row.revoked_at!==null||!allowed||row.expires_at<=n||row.idle_expires_at<=n)return false;row.idle_expires_at=idle;return true;},revoke:async h=>{if(rows.has(h))rows.get(h).revoked_at=t;}};
  const vault=await createVault('ab'.repeat(32));
  const sessions=createSessions({store,vault,verifyIdentity:async token=>provider&&token===identity.accessToken?{subject:'user-a'}:null,now:()=>t});
  return {rows,store,vault,sessions,setTime:n=>t=n,disable:()=>allowed=false,providerOff:()=>provider=false};
}
test('vault authenticates ciphertext and session context',async()=>{
  const v=await createVault('ab'.repeat(32));const encrypted=await v.seal({token:'private'},'a');
  assert.ok(!encrypted.includes('private'));assert.deepEqual(await v.open(encrypted,'a'),{token:'private'});
  await assert.rejects(()=>v.open(encrypted,'b'));await assert.rejects(()=>createVault('bad'));
});
test('opaque cookie, encrypted storage and allowlist',async()=>{
  const f=await fixture(),s=await f.sessions.start(identity);
  const row=f.rows.get(await digest(s.id));
  assert.ok(!JSON.stringify(row).includes('access-secret'));assert.ok(!JSON.stringify(row).includes('refresh-secret'));assert.ok(!f.rows.has(s.id));
  assert.deepEqual(await f.sessions.authenticate(s.id),{subject:'user-a'});
  const cookie=sessionCookie(s.id,s.maxAge);assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);
  assert.equal(readCookie(new Request('https://example.test',{headers:{cookie:COOKIE_NAME+'='+s.id}})),s.id);
  assert.equal(readCookie(new Request('https://example.test',{headers:{cookie:COOKIE_NAME+'='+s.id+'; '+COOKIE_NAME+'='+s.id}})),null);
  assert.equal(await f.sessions.start({...identity,subject:'stranger'}),null);
});
test('rotation, logout, expiry and provider or allowlist removal deny access',async()=>{
  const f=await fixture(),a=await f.sessions.start(identity),b=await f.sessions.start(identity,a.id);
  assert.notEqual(a.id,b.id);assert.equal(await f.sessions.authenticate(a.id),null);
  await f.sessions.logout(b.id);assert.equal(await f.sessions.authenticate(b.id),null);
  const c=await f.sessions.start(identity);f.setTime(2800);assert.equal(await f.sessions.authenticate(c.id),null);
  const d=await f.sessions.start(identity);f.providerOff();assert.equal(await f.sessions.authenticate(d.id),null);f.disable();assert.equal(await f.sessions.start(identity),null);
});
test('staged HTTP handler fails closed, blocks cross-origin and rate limited login',async()=>{
  const url='https://example.test/api/auth/login';
  const request=(origin='https://example.test')=>new Request(url,{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.1'},body:'{}'});
  assert.equal((await createAuthHandler({})(request())).status,503);
  const handler=createAuthHandler({enabled:true,origin:'https://example.test',store:{rate:async()=>9},verifyPassword:async()=>{throw Error('must not call');}});
  assert.equal((await handler(request('https://other.test'))).status,403);
  const limited=await handler(request());assert.equal(limited.status,429);assert.equal(limited.headers.get('cache-control'),'no-store, private');
});
test('oversized bodies and unavailable sessions never produce sign-in success',async()=>{
  const url='https://example.test/api/auth/login';
  const handler=createAuthHandler({enabled:true,origin:'https://example.test',store:{rate:async()=>1},verifyPassword:async()=>identity,sessions:{start:async()=>null}});
  const req=body=>new Request(url,{method:'POST',headers:{origin:'https://example.test','content-type':'application/json','cf-connecting-ip':'192.0.2.1'},body});
  assert.equal((await handler(req('x'.repeat(4097)))).status,413);assert.equal((await handler(req('{}'))).status,401);
});
