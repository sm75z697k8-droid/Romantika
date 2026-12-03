import test from 'node:test';
import assert from 'node:assert/strict';
import {isDate,validateWorkspace,createWorkspaceHandler,createWorkspaceStore} from '../../server/workspace/handler.mjs';
const now=Date.parse('2026-12-02T16:01:00Z')/1000, origin='https://example.test', cookie='__Host-romantika_session='+'a'.repeat(64);
test('calendar dates, optional values, Kuala Lumpur day and chronology',()=>{
 assert.equal(isDate('2026-02-29'),false);assert.equal(isDate('2028-02-29'),true);assert.equal(isDate('2026-04-31'),false);
 assert.deepEqual(validateWorkspace({anniversary:null,weddingDate:null},now),{anniversary:null,weddingDate:null});
 assert.ok(validateWorkspace({anniversary:'2026-12-03',weddingDate:'2028-01-01'},now));
 for(const value of [{anniversary:'2026-12-04',weddingDate:null},{anniversary:'2025-01-01',weddingDate:'2024-01-01'},{anniversary:null,weddingDate:null,owner_id:'other'},{anniversary:null},{anniversary:'',weddingDate:null}])assert.equal(validateWorkspace(value,now),null);
});
const req=(method,body,headers={})=>new Request(origin+'/api/workspace',{method,headers:{origin,cookie,'content-type':'application/json',...headers},...(body!==undefined?{body:JSON.stringify(body)}:{})});
test('session-derived workspace access and same origin write',async()=>{
 const rows=new Map();let subject='a';const handler=createWorkspaceHandler({origin,now:()=>now,sessions:{authenticate:async id=>id?{subject}:null},store:{read:async s=>rows.get(s),save:async(s,h,d)=>{const v={...d,role:'owner'};rows.set(s,v);return v;}}});
 const dates={anniversary:null,weddingDate:null};
 assert.equal((await handler(req('GET',undefined,{cookie:''}))).status,401);
 assert.equal((await handler(req('PUT',dates,{origin:'https://other.test'}))).status,403);
 assert.equal((await handler(req('PUT',{...dates,user_id:'b'}))).status,400);
 const r=await handler(req('PUT',dates));assert.equal(r.status,200);assert.match(r.headers.get('cache-control'),/no-store/);
 subject='b';assert.deepEqual(await(await handler(req('GET'))).json(),{workspace:null});
});
test('workspace store binds owner and session and protects member role',async()=>{
 let query,args;const db={prepare(s){query=s;return{bind(...p){args=p;return{first:async()=>null};}}}};
 await createWorkspaceStore(db).save('a','hash',{anniversary:null,weddingDate:null},now);
 assert.match(query,/s\.revoked_at IS NULL/);assert.match(query,/role='owner'/);assert.match(query,/ON CONFLICT\(owner_id\)/);
 assert.deepEqual(args.slice(1),['a',null,null,now,now,'hash','a',now,now,'a','a','a']);
});

test('single-couple deployment prevents a second workspace at the write boundary',async()=>{
 let query,args;const db={prepare(s){query=s;return{bind(...p){args=p;return{first:async()=>null};}}}};
 const store=createWorkspaceStore(db);
 assert.equal(await store.canCreate('b','hash',now),false);
 assert.match(query,/NOT EXISTS \(SELECT 1 FROM workspaces\)/);
 assert.deepEqual(args,['hash','b',now,now,'b']);
 await store.save('b','hash',{anniversary:null,weddingDate:null},now);
 assert.match(query,/NOT EXISTS \(SELECT 1 FROM workspaces\) OR EXISTS \(SELECT 1 FROM workspaces WHERE owner_id=\?\)/);
});

test('conditional milestone edits require same-origin, verified account and exact request shape',async()=>{
 let calls=0;
 const handler=createWorkspaceHandler({origin,now:()=>now,sessions:{authenticate:async id=>id?{subject:'a'}:null},store:{updateDates:async(s,h,d,e)=>{calls++;return {...d,role:'owner'};}}});
 const dates={anniversary:null,weddingDate:null},body={dates,expected:dates};
 assert.equal((await handler(req('PATCH',body,{origin:'https://other.test'}))).status,403);
 assert.equal((await handler(req('PATCH',body,{cookie:''}))).status,401);
 assert.equal((await handler(req('PATCH',{...body,owner:'a'}))).status,400);
 assert.equal((await handler(req('PATCH',{dates,expected:{...dates,role:'owner'}}))).status,400);
 assert.equal((await handler(req('PATCH',body))).status,200);
 assert.equal(calls,1);
});
