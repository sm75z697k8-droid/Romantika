import test from 'node:test';
import assert from 'node:assert/strict';
import {invitationEmailView} from '../../src/features/invitation/invitation-delivery.mjs';
const base={enabled:true,activated:false,status:'',cooldown:0};
test('unconfigured provider never claims ready or permits sending',()=>{
 assert.deepEqual(invitationEmailView({...base,enabled:false}),{state:'unavailable',complete:false,canSend:false,coolingDown:false});
});
test('provider submission permits a deliberate retry after cooldown',()=>{
 assert.deepEqual(invitationEmailView({...base,status:'submitted'}),{state:'submitted',complete:true,canSend:true,coolingDown:false});
});
test('verified activation independently completes email stage, even without tracked submission',()=>{
 assert.deepEqual(invitationEmailView({...base,activated:true,enabled:false}),{state:'activated',complete:true,canSend:false,coolingDown:false});
});
test('pending, unknown, failed and limited requests never show a completed step',()=>{
 for(const status of ['','unknown','failed','rate_limited']){const r=invitationEmailView({...base,status,cooldown:60});assert.equal(r.complete,false);assert.equal(r.canSend,true);assert.equal(r.coolingDown,true);}
});
test('existing account does not imply activation or allow automatic retries',()=>{
 const r=invitationEmailView({...base,status:'account_exists'});assert.equal(r.complete,false);assert.equal(r.canSend,false);
});

test('submitted email remains retryable but reports cooldown until server deadline',()=>{
 const r=invitationEmailView({...base,status:'submitted',cooldown:120});assert.equal(r.complete,true);assert.equal(r.canSend,true);assert.equal(r.coolingDown,true);
});
test('verified activation always takes precedence over previous email status and prevents retries',()=>{
 for(const status of ['submitted','unknown','account_exists','failed']){const r=invitationEmailView({...base,activated:true,status});assert.equal(r.state,'activated');assert.equal(r.canSend,false);}
});
