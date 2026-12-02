import test from 'node:test';
import assert from 'node:assert/strict';
import { createPasswordVerifier } from '../../server/auth/provider.mjs';
const config = { projectUrl: 'https://example.supabase.co', publishableKey: 'test-publishable-key' };
const credentials = { email: ' test@example.com ', password: 'example-only' };
const valid = { access_token: 'test-access', refresh_token: 'test-refresh', expires_in: 3600,
  user: { id: 'example-user', email: 'test@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' } };
test('sends password grant only to configured HTTPS provider', async()=>{
  const verify=createPasswordVerifier({...config,fetchImpl:async(url,opts)=>{
    assert.equal(url.href,'https://example.supabase.co/auth/v1/token?grant_type=password');
    assert.equal(opts.headers.apikey,config.publishableKey);
    assert.equal(opts.redirect,'manual');
    assert.deepEqual(JSON.parse(opts.body),{email:'test@example.com',password:'example-only'});
    return Response.json(valid);
  }});
  assert.equal((await verify(credentials)).subject,'example-user');
});
test('rejects unverified identities and malformed token payloads', async()=>{
  for(const value of [{...valid,user:{...valid.user,email_confirmed_at:null}}, {...valid,refresh_token:null}, null]){
    const verify=createPasswordVerifier({...config,fetchImpl:async()=>Response.json(value)});
    await assert.rejects(()=>verify(credentials),{code:'invalid_credentials'});
  }
});
test('generic failures do not expose provider error body', async()=>{
  for(const [status,code] of [[400,'invalid_credentials'],[401,'invalid_credentials'],[403,'invalid_credentials'],[429,'rate_limited'],[503,'unavailable']]){
    const verify=createPasswordVerifier({...config,fetchImpl:async()=>new Response('private detail',{status})});
    await assert.rejects(()=>verify(credentials),{code,message:code});
  }
});
test('network failure and bad JSON fail closed', async()=>{
  for(const fetchImpl of [async()=>{throw Error('private detail')},async()=>new Response('not-json')]){
    await assert.rejects(()=>createPasswordVerifier({...config,fetchImpl})(credentials),{code:'unavailable'});
  }
});
test('rejects unsafe project URLs and invalid input before network', async()=>{
  for(const projectUrl of ['http://example.supabase.co','https://example.supabase.co.evil.test','https://example.supabase.co/path','https://u:p@example.supabase.co']){
    assert.throws(()=>createPasswordVerifier({...config,projectUrl}));
  }
  const verify=createPasswordVerifier({...config,fetchImpl:async()=>{throw Error('should not call')}});
  await assert.rejects(()=>verify({email:'invalid',password:'x'}),{code:'invalid_credentials'});
});

test('default transport preserves the global fetch receiver and refuses redirects',async()=>{
  const original=globalThis.fetch;
  try {
    globalThis.fetch=async function(url,opts){
      assert.equal(this,globalThis);
      assert.equal(opts.redirect,'manual');
      assert.equal(url.hostname,'example.supabase.co');
      return Response.json(valid);
    };
    assert.equal((await createPasswordVerifier(config)(credentials)).subject,'example-user');
  } finally {globalThis.fetch=original;}
  let calls=0;
  const verify=createPasswordVerifier({...config,fetchImpl:async()=>{calls++;return new Response(null,{status:307,headers:{location:'https://other.example.test'}});}});
  await assert.rejects(()=>verify(credentials),{code:'unavailable',reference:'AUTH-REDIRECT'});
  assert.equal(calls,1);
});
