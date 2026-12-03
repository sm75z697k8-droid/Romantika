import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfileHandler,validateProfile,createProfileStore} from '../../server/profile/handler.mjs';
const origin='https://example.test',cookie='__Host-romantika_session='+'a'.repeat(64);
function req(method='GET',body,headers={}){
 return new Request(origin+'/api/profile',{method,headers:{cookie,origin,'content-type':'application/json',...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
}
test('profile input normalized and identity/progress cannot be injected',()=>{
 assert.deepEqual(validateProfile({displayName:'  Aisyah  Nur ',locale:'ms'}),{displayName:'Aisyah Nur',locale:'ms'});
 for(const b of [{displayName:' ',locale:'en'},{displayName:'a'.repeat(61),locale:'en'},{displayName:'a',locale:'fr'},{displayName:'a',locale:'en',user_id:'other'},{displayName:'a',locale:'en',completedChapters:3},{displayName:'a\u0000',locale:'en'}])assert.equal(validateProfile(b),null);
});
test('profile endpoint derives owner only from verified cookie and isolates accounts',async()=>{
 const rows=new Map();let subject='a';
 const handler=createProfileHandler({origin,sessions:{authenticate:async id=>id?{subject}:null},store:{read:async s=>rows.get(s)??null,save:async(s,h,p)=>{const saved={...p,completedChapters:1};rows.set(s,saved);return saved;}}});
 assert.equal((await handler(req('GET',undefined,{cookie:''}))).status,401);
 assert.equal((await handler(req('PUT',{displayName:'A',locale:'en'},{origin:'https://other.test'}))).status,403);
 const saved=await handler(req('PUT',{displayName:'A',locale:'en'}));assert.equal(saved.status,200);assert.match(saved.headers.get('cache-control'),/no-store/);
 subject='b';assert.deepEqual(await(await handler(req())).json(),{authenticated:true,profile:null});
 assert.equal((await handler(req('PUT',{displayName:'B',locale:'ms',subject:'a'}))).status,400);
 subject='a';assert.equal((await(await handler(req())).json()).profile.displayName,'A');
});
test('failed conditional write denies session',async()=>{
 const handler=createProfileHandler({origin,sessions:{authenticate:async()=>({subject:'a'})},store:{save:async()=>null}});
 assert.equal((await handler(req('PUT',{displayName:'A',locale:'en'}))).status,401);
});
test('D1 profile write binds verified owner and session, never client progress',async()=>{
 let query,params;
 const store=createProfileStore({prepare(sql){query=sql;return{bind(...args){params=args;return{first:async()=>({displayName:'A',locale:'en',completedChapters:1})};}};}});
 await store.save('a','hash',{displayName:'A',locale:'en'},100);
 assert.match(query,/s\.revoked_at IS NULL/);assert.match(query,/ON CONFLICT\(user_id\)/);assert.deepEqual(params,['a','A','en',100,100,'hash','a',100,100]);
});

test('profile PATCH requires authenticated same-origin requests and exact allowed fields',async()=>{
 let writes=0;
 const profile={displayName:'New name',locale:'ms'},expected={displayName:'Old name',locale:'en'},body={profile,expected};
 const handler=createProfileHandler({origin,sessions:{authenticate:async id=>id?{subject:'a'}:null},store:{updateProfile:async(s,h,p,e)=>{writes++;assert.equal(s,'a');assert.deepEqual(e,expected);return {...p,completedChapters:3};}}});
 assert.equal((await handler(req('PATCH',body,{cookie:''}))).status,401);
 assert.equal((await handler(req('PATCH',body,{origin:'https://other.test'}))).status,403);
 assert.equal((await handler(req('PATCH',body,{'sec-fetch-site':'cross-site'}))).status,403);
 assert.equal((await handler(req('PATCH',{...body,subject:'b'}))).status,400);
 assert.equal((await handler(req('PATCH',{profile:{...profile,completedChapters:3},expected}))).status,400);
 assert.equal((await handler(req('PATCH',body))).status,200);assert.equal(writes,1);
});
