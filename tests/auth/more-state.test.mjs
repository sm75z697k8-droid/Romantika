import test from 'node:test';
import assert from 'node:assert/strict';
import {connectionState,parseInvitationStatus} from '../../src/features/more/connection.mjs';
const base={role:'owner',partner:null,invitation:null,checked:true,now:100};
test('More distinguishes no invitation, pending, expired and revoked from unknown',()=>{
 assert.equal(connectionState(base),'none');
 assert.equal(connectionState({...base,checked:false}),'unknown');
 assert.equal(connectionState({...base,invitation:{status:'pending',expiresAt:101}}),'pending');
 assert.equal(connectionState({...base,invitation:{status:'pending',expiresAt:100}}),'expired');
 assert.equal(connectionState({...base,invitation:{status:'expired',expiresAt:90}}),'expired');
 assert.equal(connectionState({...base,invitation:{status:'revoked',expiresAt:1000}}),'revoked');
});
test('More trusts verified partner name instead of accepted invite alone',()=>{
 assert.equal(connectionState({...base,partner:'Synthetic partner'}),'connected');
 assert.equal(connectionState({...base,invitation:{status:'connected',expiresAt:1000}}),'unavailable');
 assert.equal(connectionState({...base,role:'partner'}),'unavailable');
});
test('More retains only necessary invitation status, not email or token',()=>{
 assert.deepEqual(parseInvitationStatus({serverTime:100,invitation:{status:'pending',expiresAt:200,email:'test@example.test',token:'test'}}),{serverTime:100,invitation:{status:'pending',expiresAt:200}});
 assert.deepEqual(parseInvitationStatus({serverTime:100,invitation:null}),{serverTime:100,invitation:null});
 for(const value of [null,{}, {serverTime:100,invitation:{status:'fake',expiresAt:200}}])assert.throws(()=>parseInvitationStatus(value));
});
