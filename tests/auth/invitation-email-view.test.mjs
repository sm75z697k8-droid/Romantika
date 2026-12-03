import test from 'node:test';
import assert from 'node:assert/strict';
import {invitationEmailView} from '../../src/features/invitation/invitation-delivery.mjs';
const base={enabled:true,activated:false,status:'',cooldown:0};
test('unconfigured provider never claims ready or permits sending',()=>{
 assert.deepEqual(invitationEmailView({...base,enabled:false}),{state:'unavailable',complete:false,canSend:false,coolingDown:false});
});
test('provider submission is not activation or delivery; no duplicate request',()=>{
 assert.deepEqual(invitationEmailView({...base,status:'submitted'}),{state:'submitted',complete:true,canSend:false,coolingDown:false});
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
