import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createNotificationStore,createNotificationHandler,validatePreferences,validateReadAction} from '../../server/notifications/handler.mjs';
import {createWorker} from '../../server/worker.mjs';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createRehearsalDatabase,snapshot,sealSnapshot,restoreSnapshot} from '../../tools/data-assurance/rehearsal.mjs';
import {createSetupStore,createSetupHandler,validateSetup} from '../../server/finance/setup.mjs';
import {createSummaryStore,summarize,summarizeContributions} from '../../server/finance/summary.mjs';
import {digest,COOKIE_NAME} from '../../server/auth/session.mjs';
import {parseAmount,formatSen,formatProgress,isSummary,isContributionSummary,initialPrivacy,canKeepSummary} from '../../src/features/finance/finance-state.mjs';
import {createManagementStore,createManagementHandler} from '../../server/finance/management.mjs';
import {createContributionStore,createContributionHandler,validateContribution} from '../../server/finance/contributions.mjs';
const now=2000000000,origin='https://example.test',key=n=>n.toString(16).padStart(64,'0');
const adapter=db=>({prepare(q){return {bind(...args){return {q,args,async first(){return db.prepare(q).get(...args)??null;},async all(){return {results:db.prepare(q).all(...args)};}};}};},async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const result=stmts.map(({q,args})=>{const s=db.prepare(q);return {results:s.all(...args)};});db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}});
async function fixture(connected=true){
 const db=createRehearsalDatabase({finance:true,contributions:true});
 db.exec(readFileSync(new URL('../../server/notifications/staged-notifications.sql',import.meta.url),'utf8'));
 db.exec("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1),('outsider',1); INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101),('outsider','Synthetic Outsider','en',1,100,101); INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103); INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL); ");
 if(connected)db.exec("UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner';");
 const ids={owner:key(100),partner:key(101),outsider:key(102)},hashes={};
 for(const [subject,id] of Object.entries(ids)){hashes[subject]=await digest(id);db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').run(hashes[subject],subject,'synthetic-only',now-1,now+100,now+100);}
 const store=createSetupStore(adapter(db)),summary=createSummaryStore(adapter(db));
 return {db,ids,hashes,store,summary};
}



const prefs=(expectedRevision=0,overrides={})=>({expectedRevision,contributions:true,corrections:true,showAmounts:false,badge:true,...overrides});
async function setup(f){
 await f.store.create('owner',f.hashes.owner,{label:'Synthetic',openingSen:167000,targetSen:300000,expectedRevision:0},now);
 return f.db.prepare('SELECT id FROM finance_accounts').get().id;
}
const entry=(accountId,n,amountSen=83500)=>({action:'record',accountId,requestKey:key(n),amountSen});
test('opt-in boundaries, recipient-only inbox, idempotency, correction and amount privacy',async()=>{
 const f=await fixture();try{
 const db=adapter(f.db),n=createNotificationStore(db),c=createContributionStore(db),h=f.hashes,a=await setup(f);
 const old=await c.change('owner',h.owner,entry(a,2000),now);await n.capture(old.receipt.eventId);
 assert.deepEqual((await n.read('partner',h.partner,now)),{preferences:{revision:0,contributions:false,corrections:false,showAmounts:false,badge:true},items:[],unread:0});
 assert.equal((await n.updatePreferences('partner',h.partner,prefs(),now)).status,'saved');
 assert.equal((await n.updatePreferences('owner',h.owner,prefs(),now)).status,'saved');
 await n.capture(old.receipt.eventId);assert.equal((await n.read('partner',h.partner,now)).unread,0);
 const fresh=await c.change('owner',h.owner,entry(a,2001),now);
 await Promise.all([n.capture(fresh.receipt.eventId),n.capture(fresh.receipt.eventId)]);
 const replay=await c.change('owner',h.owner,entry(a,2001),now);assert.equal(replay.status,'replayed');await n.capture(replay.receipt.eventId);
 let p=await n.read('partner',h.partner,now);
 assert.deepEqual(p.items,[{eventId:fresh.receipt.eventId,kind:'contribution',createdAt:now,readAt:null,amountSen:null}]);assert.equal(p.unread,1);
 assert.equal((await n.read('owner',h.owner,now)).unread,0);
 assert.equal(await n.read('outsider',h.outsider,now),null);assert.equal(await n.read('partner',h.owner,now),null);
 assert.equal((await n.markRead('owner',h.owner,{action:'read',eventId:fresh.receipt.eventId},now)).status,'missing');
 assert.equal((await n.updatePreferences('partner',h.partner,prefs(1,{showAmounts:true}),now)).status,'saved');
 assert.equal((await n.read('partner',h.partner,now)).items[0].amountSen,83500);
 assert.equal((await n.updatePreferences('partner',h.partner,prefs(1),now)).status,'conflict');
 assert.equal((await n.updatePreferences('partner',h.partner,prefs(2),now)).status,'saved');
 assert.equal((await n.read('partner',h.partner,now)).items[0].amountSen,null);
 const undo=await c.change('owner',h.owner,{action:'reverse',eventId:fresh.receipt.eventId,requestKey:key(2002)},now);
 await n.capture(undo.receipt.eventId);p=await n.read('partner',h.partner,now);assert.equal(p.unread,2);assert.equal(p.items[0].kind,'correction');
 assert.equal((await n.markRead('partner',h.partner,{action:'read_through',eventId:fresh.receipt.eventId},now+1)).status,'saved');
 p=await n.read('partner',h.partner,now+1);assert.equal(p.unread,1);assert.equal(p.items[1].readAt,now+1);assert.equal(p.items[0].readAt,null);
 assert.equal((await n.markRead('partner',h.partner,{action:'read',eventId:undo.receipt.eventId},now+2)).status,'saved');
 assert.equal((await n.read('partner',h.partner,now+2)).unread,0);
 const other=await c.change('partner',h.partner,entry(a,2003,40000),now);await n.capture(other.receipt.eventId);
 assert.equal((await n.read('owner',h.owner,now)).unread,1);
 assert.equal((await n.read('partner',h.partner,now)).unread,0);
 assert.equal((await f.summary.read('owner',h.owner,now)).balanceSen,290500);
 assert.equal(f.db.prepare('SELECT count(*) n FROM notification_inbox').get().n,3);
 assert.equal(await n.read('owner',h.owner,now+100),null);
 }finally{f.db.close();}
});
test('failed capture reconciles after commit; disabled intervals and late joins do not backfill',async()=>{
 const f=await fixture(false);try{
 const db=adapter(f.db),n=createNotificationStore(db),c=createContributionStore(db),h=f.hashes,a=await setup(f);
 const old=await c.change('owner',h.owner,entry(a,2010),now);await n.capture(old.receipt.eventId);
 assert.equal(f.db.prepare('SELECT count(*) n FROM notification_inbox').get().n,0);
 assert.equal((await n.updatePreferences('partner',h.partner,prefs(),now)).status,'denied');
 f.db.exec("UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner'");
 await n.updatePreferences('partner',h.partner,prefs(),now);
 const opts={enabled:true,origin,sessions:{authenticate:async id=>id===f.ids.owner?{subject:'owner'}:null},store:c,now:()=>now,onConfirmed:async()=>{throw Error('synthetic capture failure')}};
 const v=entry(a,2011,1000),request=()=>new Request(origin+'/api/finance/contributions',{method:'POST',headers:{origin,'content-type':'application/json',cookie:COOKIE_NAME+'='+f.ids.owner},body:JSON.stringify(v)});
 const handler=createContributionHandler(opts);
 const response=await handler(request());assert.equal(response.status,201);const receipt=(await response.json()).receipt;
 assert.equal(f.db.prepare('SELECT count(*) n FROM notification_inbox').get().n,0);
 assert.equal((await handler(request())).status,200);
 assert.equal((await n.read('partner',h.partner,now)).items[0].eventId,receipt.eventId);
 assert.equal((await f.summary.read('owner',h.owner,now)).balanceSen,251500);
 // Disable one category without altering the other; re-enable starts at new watermark.
 await n.updatePreferences('partner',h.partner,prefs(1,{contributions:false}),now);
 const skipped=await c.change('owner',h.owner,entry(a,2012,100),now);await n.capture(skipped.receipt.eventId);
 await n.updatePreferences('partner',h.partner,prefs(2),now);await n.capture(skipped.receipt.eventId);
 assert.equal((await n.read('partner',h.partner,now)).items.length,1);
 const fresh=await c.change('owner',h.owner,entry(a,2013,200),now);
 assert.equal((await n.read('partner',h.partner,now)).items[0].eventId,fresh.receipt.eventId);
 f.db.exec("UPDATE auth_allowed_users SET enabled=0 WHERE subject='partner'");
 assert.equal(await n.read('partner',h.partner,now),null);
 assert.equal((await n.updatePreferences('partner',h.partner,prefs(3),now)).status,'denied');
 }finally{f.db.close();}
});
test('notification route is disabled by default, private, origin-checked and rejects identity injection',async()=>{
 const f=await fixture();try{
 const n=createNotificationStore(adapter(f.db)),opts={origin,sessions:{authenticate:async id=>Object.keys(f.ids).includes('partner')&&id===f.ids.partner?{subject:'partner'}:null},store:n,now:()=>now};
 const request=(method='GET',body=prefs(),headers={})=>new Request(origin+'/api/notifications',{method,headers:{origin,'content-type':'application/json',cookie:COOKIE_NAME+'='+f.ids.partner,...headers},...(method==='GET'?{}:{body:JSON.stringify(body)})});
 const handler=createNotificationHandler({...opts,enabled:true});
 assert.equal((await createNotificationHandler(opts)(request())).status,503);
 assert.equal((await handler(request('GET',null,{cookie:''}))).status,401);
 assert.equal((await handler(request('PATCH',prefs(),{origin:'https://other.test'}))).status,403);
 assert.equal((await handler(request('GET',null,{'sec-fetch-site':'cross-site'}))).status,403);
 assert.equal((await handler(request('PATCH',{...prefs(),recipientId:'owner'}))).status,400);
 assert.equal((await handler(request('PATCH',prefs(0,{showAmounts:'true'})))).status,400);
 assert.equal((await handler(request('PATCH'))).status,200);
 assert.equal((await handler(request('PATCH'))).status,409);
 const result=await handler(request());assert.equal(result.status,200);assert.match(result.headers.get('cache-control'),/no-store/);assert.equal((await result.json()).preferences.showAmounts,false);
 assert.equal((await handler(request('POST',{action:'read',eventId:key(999)}))).status,404);
 assert.equal(validateReadAction({action:'read',eventId:key(999),recipientId:'owner'}),null);
 assert.equal(validatePreferences({...prefs(),expectedRevision:-1}),null);
 }finally{f.db.close();}
});

test('database recipient guard excludes legacy and non-wedding events and cross-workspace users',async()=>{
 const f=await fixture();try{
 const {db,hashes:h}=f,a=await setup(f),n=createNotificationStore(adapter(db)),c=createContributionStore(adapter(db));
 await n.updatePreferences('owner',h.owner,prefs(),now);
 await n.updatePreferences('partner',h.partner,prefs(),now);
 db.exec("INSERT INTO workspaces VALUES('other-space','outsider',NULL,NULL,102,103)");
 await n.updatePreferences('outsider',h.outsider,prefs(),now);
 const fresh=await c.change('owner',h.owner,entry(a,2100,1000),now);
 const put=(subject,workspace,joined,event)=>db.prepare('INSERT INTO notification_inbox(workspace_id,recipient_id,joined_at,event_id) VALUES(?,?,?,?)').run(workspace,subject,joined,event);
 assert.throws(()=>put('owner','space',102,fresh.receipt.eventId),/invalid notification/);
 assert.throws(()=>put('outsider','other-space',102,fresh.receipt.eventId),/invalid notification/);
 const legacy=key(2101);
 db.prepare("INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,destination_id,created_at) VALUES(?,'space','owner',?,'contribution',200,?,?)").run(legacy,key(2102),a,now);
 assert.throws(()=>put('partner','space',105,legacy),/invalid notification/);
 await n.capture(legacy);
 const p=await n.read('partner',h.partner,now);assert.equal(p.items.length,1);assert.equal(p.items[0].eventId,fresh.receipt.eventId);
 assert.deepEqual((await n.read('outsider',h.outsider,now)).items,[]);
 assert.equal((await n.markRead('outsider',h.outsider,{action:'read',eventId:fresh.receipt.eventId},now)).status,'missing');
 await n.markRead('partner',h.partner,{action:'read',eventId:fresh.receipt.eventId},now);
 assert.throws(()=>db.exec('UPDATE notification_inbox SET read_at=NULL'),/immutable notification/);
 assert.throws(()=>db.exec("UPDATE notification_inbox SET recipient_id='owner'"),/immutable notification/);
 assert.equal((await n.read('partner',h.partner,now)).unread,0);
 }finally{f.db.close();}
});
test('worker route respects staged feature gates and captures only committed contribution receipts',async()=>{
 const f=await fixture();try{
 const a=await setup(f),db=adapter(f.db),n=createNotificationStore(db);
 await n.updatePreferences('partner',f.hashes.partner,prefs(),now);
 const worker=createWorker({resolveServices:async()=>({sessions:{authenticate:async id=>{const pair=Object.entries(f.ids).find(([,v])=>v===id);return pair?{subject:pair[0]}:null;}}})});
 const env={APP_ORIGIN:origin,AUTH_DB:db,FINANCE_ENABLED:'true',CONTRIBUTIONS_ENABLED:'true',NOTIFICATIONS_ENABLED:'false',PUSH_ENABLED:'false'};
 const request=(path,subject,method='GET',body)=>new Request(origin+path,{method,headers:{origin,'content-type':'application/json',cookie:COOKIE_NAME+'='+f.ids[subject]},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 assert.equal((await worker.fetch(request('/api/notifications','partner'),env)).status,503);
 const on={...env,NOTIFICATIONS_ENABLED:'true'};
 const v=entry(a,2105,500);
 const r=await worker.fetch(request('/api/finance/contributions','owner','POST',v),on);assert.equal(r.status,201);
 const receipt=(await r.json()).receipt;assert.equal(f.db.prepare('SELECT count(*) n FROM notification_inbox').get().n,1);
 assert.equal((await worker.fetch(request('/api/finance/contributions','owner','POST',v),on)).status,200);
 assert.equal(f.db.prepare('SELECT count(*) n FROM notification_inbox').get().n,1);
 const result=await worker.fetch(request('/api/notifications','partner'),on);assert.equal(result.status,200);
 assert.equal((await result.json()).items[0].eventId,receipt.eventId);
 }finally{f.db.close();}
});
