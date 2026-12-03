import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProfile,normalizeName,profileChanged,nameLength,monogram} from '../../shared/profile-state.mjs';
test('Profile editor and server share Unicode normalization and validation',()=>{
 assert.equal(normalizeName('  Cafe\u0301  Nur  '),'Café Nur');
 assert.equal(nameLength('A😀'),2);
 assert.equal(monogram('  Élodie'),'É');
 assert.equal(monogram('😀 A'),'😀');
 assert.deepEqual(validateProfile({displayName:' A😀 ',locale:'ms'}),{displayName:'A😀',locale:'ms'});
 for(const displayName of ['','😀','A\u200d','A\u0000','a'.repeat(61)])assert.equal(validateProfile({displayName,locale:'en'}),null);
 assert.ok(validateProfile({displayName:'李'.repeat(60),locale:'en'}));
});
test('Profile dirty state ignores normalized whitespace but respects meaningful changes',()=>{
 const original={displayName:'Café Nur',locale:'en'};
 assert.equal(profileChanged({displayName:' Cafe\u0301  Nur ',locale:'en'},original),false);
 assert.equal(profileChanged({...original,locale:'ms'},original),true);
 assert.equal(profileChanged({...original,displayName:'café Nur'},original),true);
});
