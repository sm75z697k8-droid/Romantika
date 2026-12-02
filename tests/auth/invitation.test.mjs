import test from 'node:test';
import assert from 'node:assert/strict';
import {createInvitationHandler,normalizeEmail,createInvitationStore} from '../../server/invitation/handler.mjs';
import {digest} from '../../server/auth/session.mjs';
const origin='https://example.test',cookie='__Host-romantika_session='+'a'.repeat(64),t=1000;
const req=(action='',body,headers={})=>new Request(origin+'/api/invitation'+action,{method:body===undefined?'GET':'POST',headers:{cookie,origin,'content-type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)})});
test('invitation email normalization and session, CSRF, recipient validation',async()=>{
 assert.equal(normalizeEmail(' Test@Example.test '),'test@example.test');
 assert.equal(normalizeEmail('bad'),null);
 const h=createInvitationHandler({origin,sessions:{authenticate:async id=>id?{subject:'a',email:'owner@example.test'}:null},store:{}});
 assert.equal((await h(req('',undefined,{cookie:''}))).status,401);
 assert.equal((await h(req('/create',{email:'partner@example.test'},{origin:'https://other.test'}))).status,403);
 assert.equal((await h(req('/create',{email:'OWNER@example.test'}))).status,400);
 assert.equal((await h(req('/create',{email:'partner@example.test',subject:'b'}))).status,400);
});
test('creation returns token only once, stores hash and acceptance uses verified email',async()=>{
 let stored;const h=createInvitationHandler({origin,now:()=>t,sessions:{authenticate:async()=>({subject:'a',email:'owner@example.test'})},store:{create:async(s,h,e,hash,id,n)=>{stored={s,e,hash,id,n};return {id,email:e,status:'pending',createdAt:n,expiresAt:n+86400};},read:async()=>({id:stored.id,email:stored.e,status:'pending'}),connected:async()=>null,accept:async(s,h,e,hash)=>{assert.equal(e,'owner@example.test');assert.equal(hash,stored.hash);return false;}}});
 const r=await h(req('/create',{email:'partner@example.test'}));assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
 const data=await r.json();assert.equal(stored.hash,await digest(data.token));assert.notEqual(stored.hash,data.token);assert.equal(data.invitation.expiresAt,t+86400);
 const read=await(await h(req())).json();assert.equal(read.token,undefined);
 assert.equal((await h(req('/accept',{token:data.token}))).status,403);
});
test('conditional acceptance includes expiry, recipient, session and membership guards',async()=>{
 let sql,args;const store=createInvitationStore({prepare(s){sql=s;return{bind(...a){args=a;return{first:async()=>null};}}}});
 assert.equal(await store.accept('a','session','person@example.test','tokenhash',t),false);
 for(const check of [/recipient_email=\?/,/expires_at>\?/,/revoked_at IS NULL/,/accepted_at IS NULL/,/NOT EXISTS \(SELECT 1 FROM workspace_members WHERE user_id=\?\)/])assert.match(sql,check);
 assert.deepEqual(args,[t,'a','tokenhash','person@example.test',t,'session','a',t,t,'a','a','a']);
});

test('preview returns only server-projected verified inviter and denies unrelated identity',async()=>{
 let seen;const h=createInvitationHandler({origin,now:()=>t,sessions:{authenticate:async id=>id?{subject:'b',email:'Partner@Example.test'}:null},store:{preview:async(...args)=>{seen=args;return {status:'verified',displayName:'Inviter',expiresAt:t+100};}}});
 const token='b'.repeat(64);
 assert.equal((await h(req('/preview',{token},{cookie:''}))).status,401);
 assert.equal((await h(req('/preview',{token},{origin:'https://other.test'}))).status,403);
 assert.equal((await h(req('/preview',{token,subject:'a'}))).status,400);
 const response=await h(req('/preview',{token}));assert.equal(response.status,200);assert.match(response.headers.get('cache-control'),/no-store/);
 assert.deepEqual(await response.json(),{preview:{status:'verified',displayName:'Inviter',expiresAt:t+100},serverTime:t});
 assert.equal(seen[2],'partner@example.test');assert.equal(seen[3],await digest(token));
});
test('preview eligibility, expiry and name disclosure guards are bound in SQL',async()=>{
 let query,args,row;const s=createInvitationStore({prepare(q){query=q;return{bind(...a){args=a;return{first:async()=>row};}}}});
 assert.deepEqual(await s.preview('b','hash','recipient@example.test','tokenhash',t),{status:'unavailable'});
 assert.match(query,/recipient_email=\?/);assert.match(query,/s.revoked_at IS NULL/);assert.match(query,/NOT EXISTS \(SELECT 1 FROM workspace_members WHERE user_id=\?\)/);
 assert.deepEqual(args,[t,t,t,'tokenhash','recipient@example.test','hash','b',t,t,'b','b','b']);
 row={status:'expired',displayName:'must not leak',expiresAt:100};
 assert.deepEqual(await s.preview('b','hash','recipient@example.test','tokenhash',t),{status:'expired'});
 row={status:'unavailable',displayName:'must not leak'};
 assert.deepEqual(await s.preview('b','hash','recipient@example.test','tokenhash',t),{status:'unavailable'});
});
