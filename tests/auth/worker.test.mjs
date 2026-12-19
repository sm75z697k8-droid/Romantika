import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../../server/worker.mjs';
import {createIdentityProvider} from '../../server/auth/identity.mjs';
const origin='https://example.test';
const env={APP_ORIGIN:origin,ASSETS:{fetch:async req=>new Response(new URL(req.url).pathname)}};
const request=(path,opts)=>new Request(origin+path,opts);
test('disabled deployment denies app, index and API but serves public login',async()=>{
  const w=createWorker();
  for(const path of ['/','/app','/index.html','/unknown']){
    const r=await w.fetch(request(path),env);assert.equal(r.status,303);assert.equal(r.headers.get('location'),'/login');
  }
  const r=await w.fetch(request('/login'),env);assert.equal(r.status,200);assert.equal(await r.text(),'/index.html');assert.match(r.headers.get('cache-control'),/no-store/);
  assert.equal((await w.fetch(request('/api/auth/session'),env)).status,503);
  assert.deepEqual(await (await w.fetch(request('/api/auth/status'),env)).json(),{ready:false});
  assert.equal(await (await w.fetch(request('/assets/main.js'),env)).text(),'/assets/main.js');
});
test('worker requires identity before serving protected shell',async()=>{
  const w=createWorker({resolveServices:async()=>({sessions:{authenticate:async id=>id?{subject:'a'}:null}})});
  assert.equal((await w.fetch(request('/app'),env)).status,303);
  const r=await w.fetch(request('/app',{headers:{cookie:'__Host-romantika_session='+'a'.repeat(64)}}),env);
  assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
});
test('provider checks verified non-anonymous identity remotely',async()=>{
  const cfg={projectUrl:'https://example.supabase.co',publishableKey:'test-key'};
  const verified={id:'a',email_confirmed_at:'2026-01-01T00:00:00Z'};
  for(const [user,expected] of [[verified,{subject:'a'}],[{...verified,is_anonymous:true},null],[{id:'a'},null]]){
    const p=createIdentityProvider({...cfg,fetchImpl:async(url,opts)=>{assert.equal(url.pathname,'/auth/v1/user');assert.equal(opts.headers.authorization,'Bearer test-token');return Response.json(user);}});
    assert.deepEqual(await p.verifyIdentity('test-token'),expected);
  }
});

test('authentication documents block inline scripts, plugins and framing',async()=>{
 const worker=createWorker();
 for(const path of ['/login','/recover','/activate']){
  const response=await worker.fetch(request(path),env);
  assert.equal(response.status,200);
  const csp=response.headers.get('content-security-policy');
  assert.ok(csp.split(';').map(x=>x.trim()).includes("script-src 'self'"));
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.equal(response.headers.get('referrer-policy'),'no-referrer');
  assert.match(response.headers.get('cache-control'),/no-store/);
 }
 const script=await worker.fetch(request('/brand/theme-init.js'),env);
 assert.equal(script.status,200);
 assert.equal(await script.text(),'/brand/theme-init.js');
});

test('Journey blob decoding is scoped to the enabled private Journey shell',async()=>{
 const worker=createWorker({resolveServices:async()=>({sessions:{authenticate:async id=>id?{subject:'a'}:null}})});
 const req=request('/app',{headers:{cookie:'__Host-romantika_session='+'a'.repeat(64)}});
 for(const [flags,expected] of [[{},false],[{JOURNEY_ENABLED:'true',JOURNEY_SCHEMA_READY:'false',JOURNEY_MEDIA:{}},false],[{JOURNEY_ENABLED:'true',JOURNEY_SCHEMA_READY:'true'},false],[{JOURNEY_ENABLED:'true',JOURNEY_SCHEMA_READY:'true',JOURNEY_MEDIA:{}},true]]){
  const r=await worker.fetch(req,{...env,...flags});assert.equal(r.status,200);
  for(const path of ['/login','/activate','/recover']){
   const publicPage=await worker.fetch(request(path),{...env,...flags});
   assert.equal(publicPage.status,200);
   assert.doesNotMatch(publicPage.headers.get('content-security-policy'),/blob:/);
  }
  const policy=r.headers.get('content-security-policy');
  assert.equal(policy.split(';').find(x=>x.trim().startsWith('img-src')).includes('blob:'),expected);
  assert.ok(policy.includes("script-src 'self'"));assert.ok(policy.includes("connect-src 'self'"));
 }
});
