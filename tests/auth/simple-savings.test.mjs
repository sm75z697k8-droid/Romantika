import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveSavingsName,defaultSavingsName} from '../../src/features/finance/simple-savings.mjs';
import {validateSetup} from '../../server/finance/setup.mjs';
test('default savings name is optional in presentation but explicit and validated in ledger payload',()=>{
 for(const name of ['', '   '])assert.equal(resolveSavingsName(name),defaultSavingsName);
 assert.equal(resolveSavingsName('  ASB  '),'ASB');assert.equal(resolveSavingsName('a'.repeat(81)),null);assert.equal(resolveSavingsName(null),null);
 const v={label:resolveSavingsName(''),openingSen:0,targetSen:null,expectedRevision:0};assert.deepEqual(validateSetup(v),v);assert.equal(validateSetup({...v,label:''}),null);
});
