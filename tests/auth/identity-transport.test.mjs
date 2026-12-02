import test from 'node:test';
import assert from 'node:assert/strict';
import {createIdentityProvider} from '../../server/auth/identity.mjs';
test('identity transport retains fetch receiver and denies redirects',async()=>{
  const original=globalThis.fetch;
  try{
    globalThis.fetch=async function(url,opts){assert.equal(this,globalThis);assert.equal(opts.redirect,'manual');return Response.json({id:'example',email_confirmed_at:'2026-01-01T00:00:00Z'});};
    const p=createIdentityProvider({projectUrl:'https://example.supabase.co',publishableKey:'test'});
    assert.deepEqual(await p.verifyIdentity('test-token'),{subject:'example'});
    let calls=0;
    globalThis.fetch=async()=>{calls++;return new Response(null,{status:307,headers:{location:'https://other.example.test'}});};
    await assert.rejects(()=>p.verifyIdentity('test-token'),{code:'unavailable'});
    await assert.rejects(()=>p.revokeProvider('test-token'),{code:'unavailable'});
    assert.equal(calls,2);
  }finally{globalThis.fetch=original;}
});
