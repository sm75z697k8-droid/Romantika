import {test} from 'node:test';
import assert from 'node:assert/strict';
import {initialActivation} from '../../src/features/auth/activation-state.mjs';
test('bare activation route requires an invitation and does not start verification',()=>assert.deepEqual(initialActivation(''),{stage:'missing',proof:''}));
test('malformed or unrelated fragments are invalid and not retained',()=>{for(const hash of ['#activation=','#activation=short','#invite='+ 'a'.repeat(64),'#activation='+ 'a'.repeat(257),'#activation='+ 'a'.repeat(32)+'&extra=1'])assert.deepEqual(initialActivation(hash),{stage:'invalid',proof:''});});
test('well-formed invitation is only awaiting verification, never activated',()=>{for(const length of [32,64,256]){const proof='a_-0'.repeat(length/4);assert.deepEqual(initialActivation('#activation='+proof),{stage:'verify',proof});}});
