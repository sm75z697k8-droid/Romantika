import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuthHandler} from '../../server/auth/handler.mjs';
import {createPasswordVerifier} from '../../server/auth/provider.mjs';
const origin='https://example.test';
const request=()=>new Request(origin+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.1'},body:JSON.stringify({email:'test@example.test',password:'private-test-value'})});
test('upstream network failure has fixed safe reference',async()=>{
 const verifyPassword=createPasswordVerifier({projectUrl:'https://example.supabase.co',publishableKey:'test',fetchImpl:async()=>{throw Error('private upstream message');}});
 const handler=createAuthHandler({enabled:true,origin,store:{rate:async()=>1},verifyPassword});
 const r=await handler(request());assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'unavailable',reference:'AUTH-NETWORK'});
});
test('session error does not expose exception details',async()=>{
 const handler=createAuthHandler({enabled:true,origin,store:{rate:async()=>1},verifyPassword:async()=>({subject:'example'}),sessions:{start:async()=>{throw Error('private storage details');}}});
 const r=await handler(request());assert.equal(r.status,503);assert.deepEqual(await r.json(),{error:'unavailable',reference:'AUTH-SESSION'});
});
