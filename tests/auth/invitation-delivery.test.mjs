import test from 'node:test';
import assert from 'node:assert/strict';
import {invitationEmailDraft} from '../../src/features/invitation/invitation-delivery.mjs';
const origin='https://romantika.example.test',link=origin+'/login#invite='+'a'.repeat(64);
const args={recipient:'partner@example.test',link,origin,locale:'en',displayName:'Owner'};
test('local invitation email draft includes private link and separate activation instructions',()=>{
 const draft=invitationEmailDraft(args);assert.ok(draft.startsWith('mailto:partner@example.test?'));
 const params=new URL(draft).searchParams;assert.match(params.get('subject'),/Romantika/);assert.ok(params.get('body').includes(link));assert.match(params.get('body'),/separate activation email/);
 assert.match(new URL(invitationEmailDraft({...args,locale:'ms'})).searchParams.get('body'),/pengaktifan berasingan/);
});
test('email draft rejects additional recipients, header injection and foreign or malformed invitation URLs',()=>{
 for(const recipient of ['a@example.test,b@example.test','a@example.test?bcc=x@y.test','a@example.test\r\nBcc: x@y.test','a@example.test;evil@example.test'])assert.equal(invitationEmailDraft({...args,recipient}),null);
 for(const value of ['https://other.example.test/login#invite='+'a'.repeat(64),origin+'/activate#activation='+'a'.repeat(64),origin+'/login?x=1#invite='+'a'.repeat(64),origin+'/login#invite=bad'])assert.equal(invitationEmailDraft({...args,link:value}),null);
 const draft=invitationEmailDraft({...args,recipient:'name+test@example.test',displayName:'Owner\r\nBcc: x@y.test'});assert.ok(draft.startsWith('mailto:name%2Btest@example.test?'));assert.equal(new URL(draft).searchParams.has('bcc'),false);
});
