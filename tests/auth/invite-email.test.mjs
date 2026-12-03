import test from 'node:test';
import assert from 'node:assert/strict';
import {createInviteEmailProvider} from '../../server/invitation/email-provider.mjs';
import {createInvitationHandler} from '../../server/invitation/handler.mjs';
const origin='https://example.test',projectUrl='https://project123.supabase.co',secretKey='sb_secret_'+ 'x'.repeat(32),id='b'.repeat(64),cookie='__Host-romantika_session='+'a'.repeat(64);
test('server-only invite provider has fixed destination, secret header and no redirects',async()=>{
 let calls=0;
 const send=createInviteEmailProvider({projectUrl,secretKey,origin,fetchImpl:async(url,opts)=>{calls++;assert.equal(url.origin,projectUrl);assert.equal(url.pathname,'/auth/v1/invite');assert.equal(url.searchParams.get('redirect_to'),origin+'/activate');assert.equal(opts.headers.apikey,secretKey);assert.equal(opts.redirect,'manual');assert.deepEqual(JSON.parse(opts.body),{email:'partner@example.test'});return new Response('{}',{status:200});}});
 assert.equal(await send('partner@example.test'),'submitted');assert.equal(calls,1);
 assert.equal(createInviteEmailProvider({projectUrl,origin,secretKey:'sb_publishable_x'}),null);
 assert.equal(createInviteEmailProvider({projectUrl:'https://evil.test',origin,secretKey}),null);
});
test('provider failure, existing account, rate limit and uncertain outcome are not delivery',async()=>{
 for(const [status,body,expected] of [[422,{error_code:'email_exists'},'account_exists'],[429,{},'rate_limited'],[500,{},'unknown'],[401,{},'failed'],[302,{},'failed']]){
  const send=createInviteEmailProvider({projectUrl,origin,secretKey,fetchImpl:async()=>new Response(JSON.stringify(body),{status})});
  assert.equal(await send('partner@example.test'),expected);
 }
 const send=createInviteEmailProvider({projectUrl,origin,secretKey,fetchImpl:async()=>{throw Error('timeout');}});
 assert.equal(await send('partner@example.test'),'unknown');
});
const req=(body,headers={})=>new Request(origin+'/api/invitation/email',{method:'POST',headers:{origin,cookie,'content-type':'application/json',...headers},body:JSON.stringify(body)});
test('email action is disabled without configuration and rejects injected recipients, foreign origin and missing session',async()=>{
 const base={origin,sessions:{authenticate:async token=>token?{subject:'owner',email:'owner@example.test'}:null},store:{}};
 assert.equal((await createInvitationHandler(base)(req({id}))).status,503);
 const h=createInvitationHandler({...base,emailProvider:async()=>{throw Error('must not send');},rateStore:{rate:async()=>1},store:{emailRecipient:async()=>null}});
 assert.equal((await h(req({id,email:'other@example.test'}))).status,400);
 assert.equal((await h(req({id},{origin:'https://other.test'}))).status,403);
 assert.equal((await h(req({id},{cookie:''}))).status,401);
 assert.equal((await h(req({id}))).status,403);
});
test('email action uses current guarded recipient and blocks concurrent retries',async()=>{
 let sends=0;const counters=new Map();
 const h=createInvitationHandler({origin,now:()=>1000,sessions:{authenticate:async()=>({subject:'owner',email:'owner@example.test'})},store:{emailRecipient:async(s,h,i)=>i===id?'partner@example.test':null,beginEmail:async()=>true,finishEmail:async()=>{}},rateStore:{rate:async key=>{const n=(counters.get(key)||0)+1;counters.set(key,n);return n;}},emailProvider:async recipient=>{sends++;assert.equal(recipient,'partner@example.test');return 'submitted';}});
 const results=await Promise.all([h(req({id})),h(req({id}))]);assert.deepEqual(results.map(r=>r.status).sort(),[200,429]);assert.equal(sends,1);assert.deepEqual(await results.find(r=>r.ok).json(),{emailStatus:'submitted'});
});
