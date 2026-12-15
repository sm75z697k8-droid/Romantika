import test from 'node:test';
import {createDecipheriv,hkdfSync,createPublicKey,verify} from 'node:crypto';
import {runInNewContext} from 'node:vm';
import {createD1Store} from '../../server/auth/d1-store.mjs';
import {preparePushLogin} from '../../server/notifications/continuity.mjs';
import {createVault,createSessions} from '../../server/auth/session.mjs';
import {createDeviceStore,createDeviceHandler,createDeliveryRunner,revokeBrowserPush,revokeSubscriptionProof,PUSH_COOKIE} from '../../server/notifications/devices.mjs';
import {validateSubscription,encryptPush,createPushTransport,b64,unb64} from '../../server/notifications/web-push.mjs';
import {brandPng} from '../../tools/pwa/brand-png.mjs';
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
const adapter=db=>({prepare(q){return {bind(...args){return {q,args,async first(){return db.prepare(q).get(...args)??null;},async all(){return {results:db.prepare(q).all(...args)};}};}};},async batch(stmts){db.exec('BEGIN IMMEDIATE');try{const result=stmts.map(({q,args})=>{const s=db.prepare(q);const results=s.all(...args);return {results,meta:{changes:db.prepare('SELECT changes() n').get().n}};});db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}}});
async function fixture(connected=true){
 const db=createRehearsalDatabase({finance:true,contributions:true,notifications:true});
 db.exec("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1),('outsider',1); INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101),('outsider','Synthetic Outsider','en',1,100,101); INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103); INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL); ");
 if(connected)db.exec("UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner';");
 const ids={owner:key(100),partner:key(101),outsider:key(102)},hashes={};
 for(const [subject,id] of Object.entries(ids)){hashes[subject]=await digest(id);db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').run(hashes[subject],subject,'synthetic-only',now-1,now+28800,now+1800);}
 const store=createSetupStore(adapter(db)),summary=createSummaryStore(adapter(db));
 return {db,ids,hashes,store,summary};
}



const prefs=(expectedRevision=0,overrides={})=>({expectedRevision,contributions:true,corrections:true,showAmounts:false,badge:true,...overrides});
async function setup(f){
 await f.store.create('owner',f.hashes.owner,{label:'Synthetic',openingSen:167000,targetSen:300000,expectedRevision:0},now);
 return f.db.prepare('SELECT id FROM finance_accounts').get().id;
}
const entry=(accountId,n,amountSen=83500)=>({action:'record',accountId,requestKey:key(n),amountSen});

async function subscription(id='synthetic'){
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const sub={endpoint:'https://web.push.apple.com/'+id,expirationTime:null,keys:{p256dh:b64(await crypto.subtle.exportKey('raw',pair.publicKey)),auth:b64(randomBytes(16))}};
 return {pair,sub};
}
test('Web Push payload decrypts independently; VAPID signature and audience verified; no redirects or unsafe endpoints',async()=>{
 const {pair,sub}=await subscription();
 for(const endpoint of ['http://web.push.apple.com/a','https://web.push.apple.com.evil.test/a','https://web.push.apple.com@127.0.0.1/a','https://web.push.apple.com:8443/a','https://127.0.0.1/a','https://web.push.apple.com/a?x=1'])assert.equal(validateSubscription({...sub,endpoint}),null);
 assert.equal(validateSubscription({...sub,keys:{...sub.keys,auth:'abc'}}),null);
 const vapid=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']),jwk=await crypto.subtle.exportKey('jwk',vapid.privateKey);
 const tag='a'.repeat(32);let sent;
 assert.ok((await createPushTransport({privateJwk:jwk,contact:'https://example.test/'})).publicKey);
 await assert.rejects(createPushTransport({privateJwk:jwk,contact:'http://example.test/'}));
 const transport=await createPushTransport({privateJwk:jwk,contact:'mailto:synthetic@example.test',fetcher:async(url,opts)=>{sent={url,opts};return new Response(null,{status:201});}});
 assert.equal((await transport.send(sub,tag,now)).status,201);
 assert.equal(sent.url,sub.endpoint);assert.equal(sent.opts.redirect,'manual');assert.equal(sent.opts.headers.Topic,tag);assert.equal(sent.opts.headers['Content-Encoding'],'aes128gcm');
 const [jwt,publicKey]=sent.opts.headers.Authorization.slice('vapid t='.length).split(', k=');
 assert.equal(publicKey,transport.publicKey);const [header,payload,sig]=jwt.split('.');
 // Random signature bytes can encode arbitrary digits. Check the actual
 // claims and the complete cleartext header surface instead of substrings.
 assert.deepEqual(JSON.parse(Buffer.from(payload,'base64url')),{aud:'https://web.push.apple.com',exp:now+3600,sub:'mailto:synthetic@example.test'});
 assert.deepEqual(sent.opts.headers,{Authorization:'vapid t='+jwt+', k='+publicKey,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:'3600',Urgency:'normal',Topic:tag});
 assert.ok(verify('sha256',Buffer.from(header+'.'+payload),{key:createPublicKey({key:await crypto.subtle.exportKey('jwk',vapid.publicKey),format:'jwk'}),dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')));
 const body=Buffer.from(sent.opts.body),salt=body.subarray(0,16),rs=body.readUInt32BE(16),size=body[20],sender=body.subarray(21,21+size),encrypted=body.subarray(21+size);
 assert.equal(rs,4096);assert.equal(size,65);
 const peer=await crypto.subtle.importKey('raw',sender,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const secret=Buffer.from(await crypto.subtle.deriveBits({name:'ECDH',public:peer},pair.privateKey,256));
 const kdf=(ikm,salt,info,n)=>Buffer.from(hkdfSync('sha256',ikm,salt,info,n));
 const ikm=kdf(secret,unb64(sub.keys.auth),Buffer.concat([Buffer.from('WebPush: info\0'),Buffer.from(unb64(sub.keys.p256dh)),sender]),32);
 const cek=kdf(ikm,salt,Buffer.from('Content-Encoding: aes128gcm\0'),16),nonce=kdf(ikm,salt,Buffer.from('Content-Encoding: nonce\0'),12);
 const decipher=createDecipheriv('aes-128-gcm',cek,nonce);decipher.setAuthTag(encrypted.subarray(-16));
 const plain=Buffer.concat([decipher.update(encrypted.subarray(0,-16)),decipher.final()]);assert.equal(plain.at(-1),2);
 assert.deepEqual(JSON.parse(plain.subarray(0,-1)),{v:1,tag,badge:false});
 await assert.rejects(transport.send({...sub,endpoint:'https://example.test/steal'},tag,now));
});
test('repeated pushes use fresh encryption and reject noncanonical keys before sending',async()=>{
 const {sub}=await subscription(),tag='b'.repeat(32);
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const privateJwk=await crypto.subtle.exportKey('jwk',pair.privateKey);
 const bodies=[];
 const transport=await createPushTransport({privateJwk,contact:'https://example.test/',fetcher:async(_,opts)=>{
  bodies.push(Buffer.from(opts.body));
  return new Response(null,{status:201});
 }});
 await transport.send(sub,tag,now);
 await transport.send(sub,tag,now);
 assert.notDeepEqual(bodies[0].subarray(0,16),bodies[1].subarray(0,16));
 assert.notDeepEqual(bodies[0].subarray(21,86),bodies[1].subarray(21,86));
 const malformed={...sub,keys:{...sub.keys,auth:sub.keys.auth+'='}};
 await assert.rejects(transport.send(malformed,tag,now));
 await assert.rejects(encryptPush(malformed,{v:1,tag,badge:false}));
 await assert.rejects(createPushTransport({privateJwk:{...privateJwk,x:b64(new Uint8Array(31)),y:b64(new Uint8Array(33))},contact:'https://example.test/'}));
 assert.equal(bodies.length,2);
});

test('a provider redirect cannot forward a signed push, count as delivery, or trigger a retry',async()=>{
 const f=await fixture();
 try{
  const db=adapter(f.db),vault=await createVault('ab'.repeat(32)),n=createNotificationStore(db),devices=createDeviceStore(db,vault);
  const a=await setup(f),{sub}=await subscription(),h=f.hashes;
  await n.updatePreferences('partner',h.partner,prefs(),now);
  assert.equal((await devices.register('partner',h.partner,sub,now,key(4110),true)).status,'saved');
  await createContributionStore(db).change('owner',h.owner,entry(a,4111,101),now);
  const vapid=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const requests=[];
  const transport=await createPushTransport({
   privateJwk:await crypto.subtle.exportKey('jwk',vapid.privateKey),contact:origin+'/',
   fetcher:async(url,options)=>{
    const request=new Request(url,options);
    requests.push([request.url,request.redirect]);
    return new Response('Moved',{status:307,headers:{Location:'https://other.example.test/','Retry-After':'60'}});
   }
  });
  let t=now;
  const run=createDeliveryRunner({db,vault,transport,clock:()=>t});
  assert.deepEqual(await run(),{accepted:0,retried:0,discarded:1});
  t+=120;
  assert.deepEqual(await run(),{accepted:0,retried:0,discarded:0});
  assert.deepEqual(requests,[[sub.endpoint,'manual']]);
  assert.equal((await devices.read('partner',h.partner,t)).length,1);
 }finally{f.db.close();}
});
test('idle runs take one database trip, sender setup failures preserve queued work and valid sends take three trips',async()=>{
 const f=await fixture();
 try{
  const base=adapter(f.db),vault=await createVault('dc'.repeat(32)),fund=await setup(f);
  const notifications=createNotificationStore(base),devices=createDeviceStore(base,vault);
  const h=f.hashes,{sub}=await subscription();
  await notifications.updatePreferences('partner',h.partner,prefs(),now);
  await devices.register('partner',h.partner,sub,now,key(9901),true);
  // Only the scheduled path is measured. All fixture writes use the base adapter.
  let batches=0,starts=0,sends=0;
  const db={prepare:base.prepare,batch(statements){batches++;return base.batch(statements);}};
  const run=createDeliveryRunner({db,clock:()=>now,openSender:async()=>{
   if(++starts===1)throw Error('test setup failure');
   return {vault,transport:{async send(){sends++;return {status:201};}}};
  }});
  assert.deepEqual(await run(),{accepted:0,retried:0,discarded:0});
  assert.deepEqual([batches,starts,sends],[1,0,0]);
  await createContributionStore(base).change('owner',h.owner,entry(fund,9902,101),now);
  await assert.rejects(run(),/test setup failure/);
  assert.deepEqual([batches,starts,sends],[2,1,0]);
  const pending=f.db.prepare('SELECT state,attempts,lease FROM push_deliveries').get();
  assert.deepEqual({...pending},{state:'pending',attempts:0,lease:null});
  batches=0;
  assert.deepEqual(await run(),{accepted:1,retried:0,discarded:0});
  assert.deepEqual([batches,starts,sends],[3,2,1]);
  assert.equal((await run()).accepted,0);
  assert.deepEqual([batches,starts,sends],[4,2,1]);
 }finally{f.db.close();}
});

async function oneJob(f){
 const db=adapter(f.db),vault=await createVault('64'.repeat(32)),fund=await setup(f);
 const h=f.hashes,n=createNotificationStore(db),devices=createDeviceStore(db,vault);
 await n.updatePreferences('partner',h.partner,prefs(),now);
 const {sub}=await subscription('single-claim');
 const d=await devices.register('partner',h.partner,sub,now,key(9440),true);
 const add=async(i=1)=>createContributionStore(db).change('owner',h.owner,entry(fund,9440+i,101),now);
 const job=()=>f.db.prepare('SELECT state,attempts,lease,next_at FROM push_deliveries').get();
 return {db,vault,n,devices,id:d.device.id,add,job};
}

test('single scheduled delivery opens keys only on demand and releases a failed setup without spending an attempt',async()=>{
 const f=await fixture();
 try{
  const {db:base,vault,add,job}=await oneJob(f);
  let trips=0;
  const db={prepare:base.prepare,batch(s){trips++;return base.batch(s);}};
  const config={db,maxJobs:1,clock:()=>now};
  const broken=createDeliveryRunner({...config,senderKeys:{vaultKey:'invalid'}});
  assert.equal((await broken()).accepted,0);
  assert.equal(trips,1);
  await add();
  await assert.rejects(broken(),/Invalid session encryption key/);
  assert.deepEqual({...job()},{state:'pending',attempts:0,lease:null,next_at:now});
  trips=0;
  const send=createDeliveryRunner({...config,vault,transport:{send:async()=>({status:201})}});
  assert.equal((await send()).accepted,1);
  assert.equal(trips,2);
  assert.equal((await send()).accepted,0);
  assert.equal(trips,3);
  assert.equal(job().attempts,1);
  assert.equal((await f.summary.read('owner',f.hashes.owner,now)).balanceSen,167101);
 }finally{f.db.close();}
});

test('overlapping ticks and a 429 retry produce one successful handoff with the original tag',async()=>{
 const f=await fixture();
 try{
  const {db,vault,add,job}=await oneJob(f);await add();
  let t=now;
  const tags=[];
  const tick=createDeliveryRunner({db,vault,maxJobs:1,clock:()=>t,transport:{async send(_,tag){
   tags.push(tag);
   return tags.length===1?{status:429,retryAfter:'180'}:{status:201};
  }}});
  const race=()=>Promise.all(Array.from({length:8},()=>tick()));
  assert.equal((await race()).filter(r=>r.retried===1).length,1);
  assert.equal(job().next_at,now+180);
  t+=179;await race();assert.equal(tags.length,1);
  t++;assert.equal((await race()).filter(r=>r.accepted===1).length,1);
  assert.deepEqual(tags,[tags[0],tags[0]]);
  assert.deepEqual({...job()},{state:'accepted',attempts:2,lease:null,next_at:t});
 }finally{f.db.close();}
});

test('parallel ticks claim different items, with bounded retries and no lost inbox records',async()=>{
 const f=await fixture();
 try{
  const {db,vault,add,id,n}=await oneJob(f);
  const remaining=new Map(),attempts=new Map(),success=new Set();
  const count=20;
  for(let i=1;i<=count;i++){
   const event=await add(i);
   const tag=(await digest(event.receipt.eventId+':'+id)).slice(0,32);
   remaining.set(tag,(i-1)%5);
  }
  let t=now;
  const tick=createDeliveryRunner({db,vault,maxJobs:1,clock:()=>t,transport:{async send(_,tag){
   if(!remaining.has(tag)||success.has(tag))throw Error('duplicate or unexpected tag');
   attempts.set(tag,(attempts.get(tag)??0)+1);
   if(remaining.get(tag)>0){
    remaining.set(tag,remaining.get(tag)-1);
    return {status:503};
   }
   success.add(tag);return {status:201};
  }}});
  // Four simultaneous handlers must each take one distinct job while
  // respecting the backoff set by earlier rounds.
  for(let round=0;round<5;round++){
   for(let i=0;i<count-4*round;i+=4){
    const results=await Promise.all(Array.from({length:4},()=>tick()));
    for(const result of results)assert.equal(result.accepted+result.retried,1);
   }
   assert.equal(success.size,4*(round+1));
   assert.deepEqual(await tick(),{accepted:0,retried:0,discarded:0});
   t+=60*2**round;
  }
  const rows=f.db.prepare('SELECT state,attempts,lease FROM push_deliveries').all();
  assert.equal(rows.length,count);
  assert.ok(rows.every(r=>r.state==='accepted'&&r.lease===null));
  assert.equal(rows.reduce((sum,r)=>sum+r.attempts,0),60);
  assert.equal([...attempts.values()].reduce((sum,x)=>sum+x,0),60);
  assert.equal((await n.read('partner',f.hashes.partner,now)).unread,count);
  assert.equal((await f.summary.read('owner',f.hashes.owner,now)).balanceSen,167000+101*count);
 }finally{f.db.close();}
});

test('slow claim rechecks consent and cannot deliver after revocation',async()=>{
 const f=await fixture();
 try{
  const {db:base,vault,devices,id,add,job}=await oneJob(f);await add();
  let t=now,sends=0;
  const db={prepare:base.prepare,async batch(s){
   const result=await base.batch(s);
   if(t===now)await devices.revoke('partner',f.hashes.partner,id,++t);
   return result;
  }};
  const tick=createDeliveryRunner({db,vault,maxJobs:1,clock:()=>t,transport:{async send(){sends++;return {status:201};}}});
  assert.equal((await tick()).discarded,1);
  assert.equal(sends,0);
  assert.equal(job().state,'discarded');
 }finally{f.db.close();}
});

test('an expired claim cannot send and its next owner can safely resume',async()=>{
 const f=await fixture();
 try{
  const {db,vault,add,job}=await oneJob(f);await add();
  let t=now,sends=0;
  const tick=createDeliveryRunner({db,maxJobs:1,clock:()=>t,vault:{async open(...args){
   if(t===now)t+=60;
   return vault.open(...args);
  }},transport:{async send(){sends++;return {status:201};}}});
  assert.equal((await tick()).accepted,0);
  assert.equal(sends,0);
  assert.equal((await tick()).accepted,1);
  assert.equal(sends,1);
  assert.equal(job().attempts,2);
 }finally{f.db.close();}
});

test('late provider rejection cannot revoke a device after a replacement lease succeeds',async()=>{
 const f=await fixture();
 try{
  const {db,vault,add,job}=await oneJob(f);await add();
  let t=now,calls=0,second;
  const tick=createDeliveryRunner({db,vault,maxJobs:1,clock:()=>t,transport:{async send(){
   if(++calls===1){
    t+=61;second=await tick();return {status:410};
   }
   return {status:201};
  }}});
  const stale=await tick();
  assert.equal(stale.discarded,0);
  assert.equal(second.accepted,1);
  assert.equal(job().state,'accepted');
  assert.equal(f.db.prepare('SELECT count(*) n FROM push_devices WHERE revoked_at IS NULL AND sealed_subscription IS NOT NULL').get().n,1);
 }finally{f.db.close();}
});

test('one-job runs expose all inbox entries, preserve ledger order and let due work pass a backed-off job',async()=>{
 const f=await fixture();
 try{
  const db=adapter(f.db),vault=await createVault('ba'.repeat(32)),fund=await setup(f);
  const n=createNotificationStore(db),devices=createDeviceStore(db,vault),h=f.hashes;
  await n.updatePreferences('partner',h.partner,prefs(),now);
  const {sub}=await subscription('only');
  const d=await devices.register('partner',h.partner,sub,now,key(9200),true);
  const ledger=createContributionStore(db),expected=[];
  for(let i=0;i<3;i++){
   const c=await ledger.change('owner',h.owner,entry(fund,9201+i,101),now);
   expected.push((await digest(c.receipt.eventId+':'+d.device.id)).slice(0,32));
  }
  let t=now;
  const tags=[],transport={async send(_,tag){tags.push(tag);return tags.length===1?{status:429,retryAfter:'180'}:{status:201};}};
  const options={db,vault,transport,clock:()=>t};
  for(const maxJobs of [0,11,1.5,null])assert.throws(()=>createDeliveryRunner({...options,maxJobs}),/invalid delivery limit/);
  const tick=createDeliveryRunner({...options,maxJobs:1});
  assert.deepEqual(await tick(),{accepted:0,retried:1,discarded:0});
  assert.equal((await n.read('partner',h.partner,t)).unread,3);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM push_deliveries WHERE state='pending' AND attempts=0 AND lease IS NULL").get().n,2);
  for(let i=1;i<=3;i++){
   t+=60;
   assert.deepEqual(await tick(),{accepted:1,retried:0,discarded:0});
  }
  assert.deepEqual(tags,[...expected,expected[0]]);
  t+=60;
  assert.equal((await tick()).accepted,0);
  assert.equal(f.db.prepare("SELECT COUNT(*) n FROM push_deliveries WHERE state='accepted'").get().n,3);
 }finally{f.db.close();}
});

test('a queued device revoked between one-job runs never receives the delayed push',async()=>{
 const f=await fixture();
 try{
  const db=adapter(f.db),vault=await createVault('af'.repeat(32)),fund=await setup(f);
  const n=createNotificationStore(db),devices=createDeviceStore(db,vault),h=f.hashes;
  await n.updatePreferences('partner',h.partner,prefs(),now);
  for(const i of [1,2]){
   const {sub}=await subscription('queued-'+i);
   await devices.register('partner',h.partner,sub,now,key(9300+i),true);
  }
  await createContributionStore(db).change('owner',h.owner,entry(fund,9310,99),now);
  let t=now,sends=0;
  const tick=createDeliveryRunner({db,vault,transport:{async send(){sends++;return {status:201};}},maxJobs:1,clock:()=>t});
  assert.equal((await tick()).accepted,1);
  const queued=f.db.prepare("SELECT device_id FROM push_deliveries WHERE state='pending' AND attempts=0").get();
  assert.equal((await devices.revoke('partner',h.partner,queued.device_id,t+1)).status,'saved');
  t+=60;
  assert.equal((await tick()).accepted,0);
  assert.equal(sends,1);
  assert.equal(f.db.prepare("SELECT state FROM push_deliveries WHERE device_id=?").get(queued.device_id).state,'discarded');
  assert.equal((await n.read('partner',h.partner,t)).unread,1);
 }finally{f.db.close();}
});

test('revoking a second device during the first send prevents its queued delivery',async()=>{
 const f=await fixture();
 try{
  const db=adapter(f.db),vault=await createVault('de'.repeat(32)),fund=await setup(f);
  const devices=createDeviceStore(db,vault),h=f.hashes,targets=[];
  await createNotificationStore(db).updatePreferences('partner',h.partner,prefs(),now);
  for(const i of [1,2]){
   const {sub}=await subscription('device-'+i);
   const d=await devices.register('partner',h.partner,sub,now,key(9100+i),true);
   targets.push({id:d.device.id,endpoint:sub.endpoint});
  }
  await createContributionStore(db).change('owner',h.owner,entry(fund,9103,125),now);
  let starts=0,sends=0;
  const run=createDeliveryRunner({db,clock:()=>now,openSender:async()=>{
   starts++;
   return {vault,transport:{async send(sub){
    sends++;
    const other=targets.find(d=>d.endpoint!==sub.endpoint);
    await devices.revoke('partner',h.partner,other.id,now);
    return {status:201};
   }}};
  }});
  assert.deepEqual(await run(),{accepted:1,retried:0,discarded:1});
  assert.deepEqual([starts,sends],[1,1]);
  assert.equal(f.db.prepare('SELECT COUNT(*) AS n FROM push_devices WHERE revoked_at IS NOT NULL AND sealed_subscription IS NULL').get().n,1);
  assert.equal((await run()).accepted,0);
  assert.deepEqual([starts,sends],[1,1]);
 }finally{f.db.close();}
});

test('device ownership, private encrypted subscriptions, opt-in, bounded retry and revocation',async()=>{
 const f=await fixture();try{
 const db=adapter(f.db),vault=await createVault('ab'.repeat(32)),n=createNotificationStore(db),devices=createDeviceStore(db,vault),c=createContributionStore(db),h=f.hashes,a=await setup(f);
 const {sub}=await subscription(),other=(await subscription('other')).sub;
 const old=await c.change('owner',h.owner,entry(a,4000,100),now);
 await n.updatePreferences('partner',h.partner,prefs(),now);
 const d=await devices.register('partner',h.partner,sub,now,key(6001));assert.equal(d.status,'saved');
 assert.equal((await devices.register('owner',h.owner,sub,now,key(6002))).status,'conflict');
 assert.equal((await devices.register('outsider',h.outsider,other,now,key(6003))).status,'denied');
 assert.equal((await devices.read('partner',h.partner,now)).length,1);
 assert.deepEqual(await devices.read('owner',h.owner,now),[]);
 assert.equal((await devices.revoke('owner',h.owner,d.device.id,now)).status,'missing');
 const stored=f.db.prepare('SELECT * FROM push_devices').get();assert.ok(!stored.sealed_subscription.includes(sub.endpoint));assert.ok(!JSON.stringify(await devices.read('partner',h.partner,now)).includes(sub.endpoint));
 const first=await c.change('owner',h.owner,entry(a,4001,1000),now);
 let t=now,calls=[],statuses=[429,201];
 const run=createDeliveryRunner({db,vault,transport:{async send(s,tag,at,ttl){calls.push({s,tag,at,ttl});return {status:statuses.shift()??201,retryAfter:'120'};}},clock:()=>t});
 assert.deepEqual(await run(),{accepted:0,retried:1,discarded:0});assert.equal(calls.length,1);
 assert.equal(f.db.prepare('SELECT state FROM push_deliveries').get().state,'pending');
 t+=119;await run();assert.equal(calls.length,1);t++;await Promise.all([run(),run()]);assert.equal(calls.length,2);
 assert.equal(calls[0].tag,calls[1].tag);assert.equal(calls[0].s.endpoint,sub.endpoint);
 assert.equal(f.db.prepare('SELECT state FROM push_deliveries').get().state,'accepted');await run();assert.equal(calls.length,2);
 // New enrollment has a ledger watermark; it cannot deliver the existing alert.
 const second=await devices.register('partner',h.partner,other,now,key(6004));assert.equal(second.status,'saved');
 const fresh=await c.change('owner',h.owner,entry(a,4002,2000),now);
 await devices.revoke('partner',h.partner,d.device.id,now);
 statuses=[410];await run();assert.equal(calls.length,3);assert.equal(calls[2].s.endpoint,other.endpoint);
 assert.equal(f.db.prepare('SELECT count(*) n FROM push_devices WHERE sealed_subscription IS NOT NULL').get().n,0);
 assert.equal((await devices.read('partner',h.partner,now)).length,0);
 assert.equal((await f.summary.read('owner',h.owner,now)).balanceSen,170100);
 assert.equal(f.db.prepare('SELECT count(*) n FROM notification_inbox').get().n,2);
 assert.equal(f.db.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{f.db.close();}
});
test('session revocation, category opt-out and expiry stop queued delivery; disabled HTTP route rejects writes',async()=>{
 const f=await fixture();try{
 const db=adapter(f.db),vault=await createVault('cd'.repeat(32)),n=createNotificationStore(db),d=createDeviceStore(db,vault),c=createContributionStore(db),h=f.hashes,a=await setup(f);
 await n.updatePreferences('partner',h.partner,prefs(),now);
 const {sub}=await subscription();const device=await d.register('partner',h.partner,sub,now,await digest(key(6001)));assert.equal(device.status,'saved');
 const options={origin,store:d,publicKey:'synthetic',sessions:{authenticate:async id=>id===f.ids.partner?{subject:'partner'}:null},now:()=>now};
 const req=(method='GET',body=null,headers={})=>new Request(origin+'/api/notifications/devices',{method,headers:{origin,'content-type':'application/json',cookie:COOKIE_NAME+'='+f.ids.partner+'; '+PUSH_COOKIE+'='+key(6001),...headers},...(method==='GET'?{}:{body:JSON.stringify(body)})});
 assert.equal((await createDeviceHandler(options)(req())).status,503);
 const handler=createDeviceHandler({...options,enabled:true});assert.equal((await handler(req('POST',sub,{origin:'https://other.test'}))).status,403);
 assert.equal((await handler(req('POST',{...sub,recipientId:'owner'}))).status,400);
 assert.equal((await handler(req('POST',sub,{cookie:COOKIE_NAME+'='+f.ids.partner}))).status,409);
 const read=await handler(req());assert.equal(read.status,200);assert.match(read.headers.get('set-cookie'),/HttpOnly; SameSite=Strict/);assert.match(read.headers.get('cache-control'),/no-store/);const listed=await read.json();
 assert.deepEqual(listed.devices,[{...device.device,current:true}]);
 assert.deepEqual((await (await handler(req('GET',null,{cookie:COOKIE_NAME+'='+f.ids.partner+'; '+PUSH_COOKIE+'='+key(6002)}))).json()).devices,[{...device.device,current:false}]);
 assert.deepEqual((await (await handler(req('GET',null,{cookie:COOKIE_NAME+'='+f.ids.partner}))).json()).devices,[{...device.device,current:false}]);
 for(const sensitive of [sub.endpoint,sub.keys.auth,key(6001),await digest(key(6001))])assert.ok(!JSON.stringify(listed).includes(sensitive));
 await c.change('owner',h.owner,entry(a,4100,500),now);
 let calls=0,t=now;
 const run=createDeliveryRunner({db,vault,transport:{async send(){calls++;return {status:503,retryAfter:null};}},clock:()=>t});
 await run();assert.equal(calls,1);
 await n.updatePreferences('partner',h.partner,prefs(1,{contributions:false}),now);
 t+=60;await run();assert.equal(calls,1);assert.equal(f.db.prepare('SELECT state FROM push_deliveries').get().state,'discarded');
 await n.updatePreferences('partner',h.partner,prefs(2),now);
 await c.change('owner',h.owner,entry(a,4101,500),now);
 f.db.exec("UPDATE auth_sessions SET revoked_at=1 WHERE subject='partner'");
 await run();assert.equal(calls,1);assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 assert.equal(await d.read('partner',h.partner,now),null);
 }finally{f.db.close();}
});
test('PWA worker contains no fetch/cache handler and notification navigation is fixed same-origin',async()=>{
 const source=readFileSync(new URL('../../public/sw.js',import.meta.url),'utf8'),listeners={},shown=[],opened=[];
 const badges=[];const self={navigator:{setAppBadge:async(...args)=>badges.push(['set',...args]),clearAppBadge:async()=>badges.push(['clear'])},location:{origin},addEventListener:(name,fn)=>listeners[name]=fn,registration:{showNotification:async(...v)=>shown.push(v)},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}};
 runInNewContext(source,{self,URL});
 assert.deepEqual(Object.keys(listeners).sort(),['notificationclick','push']);
 let pending;const tag='b'.repeat(32);listeners.push({data:{json:()=>({v:1,tag,badge:true})},waitUntil:p=>pending=p});await pending;
 assert.equal(shown[0][0],'Romantika');assert.equal(shown[0][1].tag,tag);assert.equal(shown[0][1].body,'You have a new update in Romantika.');assert.deepEqual(badges,[['set']]);
 listeners.push({data:{json:()=>({v:1,tag,badge:false})},waitUntil:p=>pending=p});await pending;assert.deepEqual(badges,[['set'],['clear']]);
 listeners.push({data:{json:()=>({v:1,tag,url:'https://evil.test'})},waitUntil:()=>{throw Error('invalid payload');}});assert.equal(shown.length,2);
 listeners.notificationclick({notification:{close(){},data:{url:'https://evil.test'}},waitUntil:p=>pending=p});await pending;assert.deepEqual(opened,[origin+'/app#notifications']);
 const manifest=JSON.parse(readFileSync(new URL('../../public/manifest.webmanifest',import.meta.url),'utf8'));assert.equal(manifest.start_url,'/app');assert.equal(manifest.display,'standalone');
 const png=brandPng(192);assert.equal(png.readUInt32BE(16),192);assert.equal(png.readUInt32BE(20),192);
});

test('a notification tap focuses one eligible app, posts only the inbox intent and safely handles closed windows',async()=>{
 const calls=[],listeners={},app=origin+'/app';
 const client=(url,extra={})=>({url,focus:async()=>calls.push('focus '+url),postMessage:value=>calls.push(value),...extra});
 const gone=client(app,{focus:async()=>{throw Error('gone');}});
 let windows=[client('https://other.example/app'),client(origin+'/login'),client(app,{frameType:'nested'}),gone,client(app+'#savings'),client(app+'#more')];
 const self={location:{origin},addEventListener:(name,fn)=>listeners[name]=fn,
  clients:{matchAll:async()=>windows,openWindow:async url=>calls.push(url)}};
 runInNewContext(readFileSync(new URL('../../public/sw.js',import.meta.url),'utf8'),{self,URL});
 const click=()=>{
  let pending;
  listeners.notificationclick({notification:{close:()=>calls.push('close'),data:{url:'https://other.example',eventId:'private'}},waitUntil:p=>pending=p});
  return pending;
 };
 await click();assert.deepEqual(calls,['close','focus '+app+'#savings','romantika:open-inbox']);
 calls.length=0;windows=[gone];await click();assert.deepEqual(calls,['close',app+'#notifications']);
});

test('delivery expires old events, stops after five attempts and clears expired device credentials',async()=>{
 const f=await fixture();try{
 const db=adapter(f.db),vault=await createVault('ef'.repeat(32)),n=createNotificationStore(db),d=createDeviceStore(db,vault),c=createContributionStore(db),h=f.hashes,a=await setup(f);
 await n.updatePreferences('partner',h.partner,prefs(),now);
 const {sub}=await subscription();const device=await d.register('partner',h.partner,sub,now,key(6001));assert.equal(device.status,'saved');
 const event=await c.change('owner',h.owner,entry(a,4200,500),now);
 let t=now,calls=0;
 const run=createDeliveryRunner({db,vault,transport:{async send(){calls++;return {status:503,retryAfter:null};}},clock:()=>t});
 for(let i=0;i<5;i++){await run();t+=60*2**i;}
 assert.equal(calls,5);let row=f.db.prepare('SELECT state,attempts FROM push_deliveries WHERE event_id=?').get(event.receipt.eventId);assert.equal(row.state,'discarded');assert.equal(row.attempts,5);
 await run();assert.equal(calls,5);
 const older=await c.change('owner',h.owner,entry(a,4201,700),now);await n.capture(older.receipt.eventId);
 t=now+86400;await run();assert.equal(calls,5);
 t=now+30*86400;await run();assert.equal(calls,5);
 assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 assert.equal((await f.summary.read('owner',h.owner,now)).balanceSen,168200);
 }finally{f.db.close();}
});

test('explicit push lease survives idle session expiry but browser-cookie and subscription-proof revocation stop it',async()=>{
 const f=await fixture();try{
 const db=adapter(f.db),vault=await createVault('ab'.repeat(32)),n=createNotificationStore(db),d=createDeviceStore(db,vault),c=createContributionStore(db),h=f.hashes,a=await setup(f);
 await n.updatePreferences('partner',h.partner,prefs(),now);
 const {sub}=await subscription(),browser=key(6001),browserHash=await digest(browser);
 const device=await d.register('partner',h.partner,sub,now,browserHash);assert.equal(device.status,'saved');
 assert.equal((await d.register('partner',h.partner,sub,now,key(6002))).status,'conflict');
 await c.change('owner',h.owner,entry(a,4300,500),now);
 let t=now+1801,calls=0;
 const run=createDeliveryRunner({db,vault,transport:{send:async()=>{calls++;return {status:201};}},clock:()=>t});
 assert.equal(await d.read('partner',h.partner,t),null);
 await run();assert.equal(calls,1);
 const request=new Request(origin+'/api/auth/logout',{method:'POST',headers:{origin,cookie:PUSH_COOKIE+'='+browser}});
 await revokeBrowserPush(db,request,t);
 assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 const freshHash=await digest(key(4301));f.db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').run(freshHash,'partner','synthetic',t,t+3000,t+3000);
 assert.deepEqual(await d.read('partner',freshHash,t),[]);
 assert.equal((await d.register('partner',freshHash,sub,t,key(6003))).status,'saved');
 await revokeSubscriptionProof(db,vault,{...sub,keys:{...sub.keys,auth:b64(randomBytes(16))}},t);
 assert.notEqual(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 await revokeSubscriptionProof(db,vault,sub,t);
 assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 // Revocation proof never changes account identity or permits endpoint reassignment.
 assert.equal((await d.register('owner',h.owner,sub,now,key(6004))).status,'conflict');
 }finally{f.db.close();}
});
test('v5 encrypted recovery preserves historical inbox and preferences but never devices or jobs',async()=>{
 const f=await fixture();try{
 const db=adapter(f.db),vault=await createVault('ab'.repeat(32)),n=createNotificationStore(db),d=createDeviceStore(db,vault),c=createContributionStore(db),h=f.hashes,a=await setup(f);
 await n.updatePreferences('partner',h.partner,prefs(),now);
 const {sub}=await subscription();await d.register('partner',h.partner,sub,now,key(6001));
 const event=await c.change('owner',h.owner,entry(a,4400,500),now);
 const run=createDeliveryRunner({db,vault,transport:{send:async()=>({status:201})},clock:()=>now});await run();
 await n.markRead('partner',h.partner,{action:'read',eventId:event.receipt.eventId},now+1);
 await n.updatePreferences('partner',h.partner,prefs(1,{contributions:false}),now+1);
 const original=snapshot(f.db);assert.equal(original.format,'romantika-durable-v5');assert.equal(original.data.notification_inbox.length,1);assert.equal(original.data.notification_inbox[0].read_at,now+1);assert.ok(!JSON.stringify(original).includes(sub.endpoint));assert.equal(original.data.push_devices,undefined);
 const secret=randomBytes(32),envelope=sealSnapshot(original,secret),restored=restoreSnapshot(envelope,secret);
 try{assert.deepEqual(snapshot(restored),original);for(const t of ['push_devices','push_deliveries','auth_sessions'])assert.equal(restored.prepare('SELECT count(*) n FROM '+t).get().n,0);assert.equal(restored.prepare('SELECT count(*) n FROM auth_allowed_users WHERE enabled=1').get().n,0);}
 finally{restored.close();}
 const invalid=structuredClone(original);invalid.data.notification_inbox[0].recipient_id='owner';assert.throws(()=>restoreSnapshot(sealSnapshot(invalid,secret),secret));
 }finally{f.db.close();}
});
test('foreground app badge uses verified count and clears when disabled',async()=>{
 const {syncBadge}=await import('../../src/features/notifications/badge.mjs'),calls=[],target={setAppBadge:async n=>calls.push(n),clearAppBadge:async()=>calls.push('clear')};
 await syncBadge(target,3);await syncBadge(target,500);await syncBadge(target,2,false);await syncBadge(target,0);await syncBadge({},1);assert.deepEqual(calls,[3,99,'clear','clear']);
});

test('Worker login and logout revoke installation after expired web cookie even when delivery is paused',async()=>{
 const f=await fixture();try{
 const db=adapter(f.db),vaultKey='ab'.repeat(32),vault=await createVault(vaultKey),d=createDeviceStore(db,vault),h=f.hashes;
 await setup(f);
 const {sub}=await subscription(),browser=key(6200),browserHash=await digest(browser);
 assert.equal((await d.register('partner',h.partner,sub,now,browserHash)).status,'saved');
 // Auth service is synthetic; the real Worker and auth handler execute the hooks.
 const svc={store:{rate:async()=>1},verifyPassword:async({password})=>password==='correct'?{subject:'owner'}:null,sessions:{start:async identity=>identity?{id:key(6201),maxAge:600}:null,logout:async()=>{},authenticate:async()=>null}};
 const worker=createWorker({resolveServices:async()=>svc}),env={APP_ORIGIN:origin,AUTH_DB:db,AUTH_ENABLED:'true',NOTIFICATIONS_ENABLED:'false',PUSH_ENABLED:'false',PUSH_SCHEMA_READY:'true',PUSH_VAULT_KEY:vaultKey};
 const login=(password,cookie,proof)=>new Request(origin+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.1',...(cookie?{cookie}:{})},body:JSON.stringify({email:'synthetic@example.test',password,...(proof?{pushSubscription:proof}:{})})});
 assert.equal((await worker.fetch(login('wrong',PUSH_COOKIE+'='+browser),env)).status,401);
 assert.notEqual(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 assert.equal((await worker.fetch(login('correct',PUSH_COOKIE+'='+browser),env)).status,200);
 assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 assert.equal((await d.register('partner',h.partner,sub,now,browserHash)).status,'saved');
 assert.equal((await worker.fetch(login('correct',null,sub),env)).status,200);
 assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 assert.equal((await d.register('partner',h.partner,sub,now,browserHash)).status,'saved');
 const logout=new Request(origin+'/api/auth/logout',{method:'POST',headers:{origin,cookie:PUSH_COOKIE+'='+browser}});
 assert.equal((await worker.fetch(logout,env)).status,200);
 assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
 assert.equal((await worker.fetch(new Request(origin+'/api/notifications/devices'),env)).status,503);
 }finally{f.db.close();}
});

test('ongoing alerts survive a year of web inactivity without authorizing web access or replaying history',async()=>{
 const f=await fixture();try{
  const db=adapter(f.db),vault=await createVault('ca'.repeat(32)),d=createDeviceStore(db,vault);
  const inbox=createNotificationStore(db),fund=await setup(f),browser=key(8001),hash=await digest(browser),{sub}=await subscription();
  await inbox.updatePreferences('partner',f.hashes.partner,prefs(),now);
  const handler=createDeviceHandler({enabled:true,origin,store:d,sessions:{authenticate:async()=>({subject:'partner'})},publicKey:'test',now:()=>now});
  const req=(method='GET',body)=>new Request(origin+'/api/notifications/devices',{method,headers:{origin,'content-type':'application/json',cookie:COOKIE_NAME+'='+f.ids.partner+'; '+PUSH_COOKIE+'='+browser},body:body&&JSON.stringify(body)});
  assert.equal((await handler(req('POST',{keepActive:true,subscription:sub,subject:'owner'}))).status,400);
  const r=await handler(req('POST',{keepActive:true,subscription:sub}));
  assert.equal(r.status,200);assert.equal((await r.json()).device.expiresAt,null);
  assert.equal((await (await handler(req())).json()).devices[0].expiresAt,null);
  const later=now+365*86400;
  assert.equal(await d.read('partner',f.hashes.partner,later,hash),null);
  assert.equal(await inbox.read('partner',f.hashes.partner,later),null);
  const owner=key(8004);
  f.db.prepare("INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)").run(owner,'owner','synthetic',later,later+3000,later+3000);
  const event=await createContributionStore(db).change('owner',owner,entry(fund,8005,100),later);
  assert.equal(event.status,'created');
  let sent=0;
  const run=createDeliveryRunner({db,vault,clock:()=>later,transport:{send:async()=>{sent++;return {status:201};}}});
  await run();await run();assert.equal(sent,1);
  assert.equal(f.db.prepare('SELECT balance_sen AS b FROM finance_account_balances').get().b,167100);
  const finite=await subscription('finite');
  const expiry=now+900;
  assert.equal((await d.register('partner',f.hashes.partner,{...finite.sub,expirationTime:expiry*1000},now,key(8111),true)).device.expiresAt,expiry);
  await run();assert.equal(f.db.prepare("SELECT COUNT(*) n FROM push_devices WHERE revoked_at IS NULL").get().n,1);
 }finally{f.db.close();}
});

test('same-account credential login retains only the matching installation and preserves pending alerts',async()=>{
 const f=await fixture();try{
  const db=adapter(f.db),store=createD1Store(db,{recoveryEnabled:true}),vaultKey='db'.repeat(32),vault=await createVault(vaultKey);
  const devices=createDeviceStore(db,vault),browser=key(8100),{sub}=await subscription();
  const fund=await setup(f);
  await createNotificationStore(db).updatePreferences('partner',f.hashes.partner,prefs(),now);
  const device=await devices.register('partner',f.hashes.partner,sub,now,await digest(browser),true);
  await createContributionStore(db).change('owner',f.hashes.owner,entry(fund,8101,500),now+1);
  const read=()=>f.db.prepare('SELECT * FROM push_devices WHERE id=?').get(device.device.id);
  const initial=read();const t=now+1900;
  const sessions=createSessions({store,vault,now:()=>t,verifyIdentity:async()=>({subject:'partner'}),refreshIdentity:async()=>null});
  const svc={store:{rate:async()=>1},sessions,verifyPassword:async({password})=>({subject:password,expiresIn:3600,accessToken:'mock',refreshToken:'mock'})};
  const worker=createWorker({resolveServices:async()=>svc});
  const env={APP_ORIGIN:origin,AUTH_DB:db,AUTH_ENABLED:'true',PUSH_SCHEMA_READY:'true',PUSH_VAULT_KEY:vaultKey};
  const login=(subject,old)=>worker.fetch(new Request(origin+'/api/auth/login',{method:'POST',headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.1',cookie:PUSH_COOKIE+'='+browser+(old?'; '+COOKIE_NAME+'='+old:'')},body:JSON.stringify({email:'test@example.test',password:subject,pushSubscription:sub,keepDevice:true})}),env);
  const signed=await login('partner',f.ids.partner);
  assert.deepEqual(await signed.json(),{ok:true,pushRetained:true});
  const cookies=signed.headers.getSetCookie();
  assert.equal(cookies.length,2);assert.match(cookies[1],/Secure; HttpOnly; SameSite=Strict/);
  assert.notEqual(read().session_hash,initial.session_hash);
  assert.deepEqual({...read(),session_hash:initial.session_hash},{...initial});
  assert.ok(f.db.prepare('SELECT revoked_at FROM auth_sessions WHERE session_hash=?').get(f.hashes.partner).revoked_at);
  const second=await login('partner',null);assert.equal((await second.json()).pushRetained,true);
  let sends=0;
  const inbox=createNotificationStore(db);
  const run=createDeliveryRunner({db,vault,clock:()=>t,transport:{send:async()=>{sends++;return {status:201};}}});
  await run();await run();assert.equal(sends,1);
  const switched=await login('owner',null);assert.deepEqual(await switched.json(),{ok:true});
  assert.equal(read().sealed_subscription,null);assert.ok(read().revoked_at);
  assert.deepEqual(await (await login('partner',null)).json(),{ok:true});
  assert.equal(read().sealed_subscription,null);
 }finally{f.db.close();}
});

test('an in-flight sign-in cannot restore a revoked device or cross the password reset fence',async()=>{
 const f=await fixture();try{
  const db=adapter(f.db),vault=await createVault('ef'.repeat(32)),devices=createDeviceStore(db,vault),store=createD1Store(db,{recoveryEnabled:true});
  const browser=key(8200),hash=await digest(browser),{sub}=await subscription();
  const request=new Request(origin+'/api/auth/login',{headers:{cookie:PUSH_COOKIE+'='+browser}});
  const fresh=n=>({session_hash:key(n),subject:'partner',encrypted_credentials:'test',created_at:now+10,expires_at:now+90,idle_expires_at:now+60});
  const register=()=>devices.register('partner',f.hashes.partner,sub,now,hash,true);
  const prepare=()=>preparePushLogin(db,vault,request,sub,'partner',now+1,true);
  const first=await register(),pending=await prepare();
  await devices.revoke('partner',f.hashes.partner,first.device.id,now+2);
  assert.deepEqual(await store.replace(null,fresh(8210),now,pending.move),{pushRetained:false});
  assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
  await register();const race=await prepare();
  assert.equal(await store.beginReset('partner','reset-claim',now+3),true);
  assert.equal(await store.replace(null,fresh(8211),now,race.move),false);
  assert.equal(f.db.prepare('SELECT count(*) n FROM push_devices WHERE sealed_subscription IS NOT NULL').get().n,0);
 }finally{f.db.close();}
});

test('retention requires matching local permission intent, browser cookie and subscription keys',async()=>{
 for(const scenario of ['lost-cookie','changed-keys','permission-off','stale-provider']){
  const f=await fixture();try{
   const db=adapter(f.db),vault=await createVault('ab'.repeat(32)),d=createDeviceStore(db,vault),{sub}=await subscription();
   const browser=key(8300),request=new Request(origin+'/api/auth/login',{headers:scenario==='lost-cookie'?{}:{cookie:PUSH_COOKIE+'='+browser}});
   await d.register('partner',f.hashes.partner,sub,now,await digest(browser),true);
   const proof=scenario==='changed-keys'?{...sub,keys:{...sub.keys,auth:b64(randomBytes(16))}}:scenario==='stale-provider'?{...sub,expirationTime:(now-1)*1000}:sub;
   assert.equal(await preparePushLogin(db,vault,request,proof,'partner',now+1,scenario!=='permission-off'),null);
   assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
  }finally{f.db.close();}
 }
});

async function queueFixture(t){
 t.mock.method(Date,'now',()=>now*1000);
 const f=await fixture();
 t.after(()=>f.db.close());
 const db=adapter(f.db),fund=await setup(f),wakes=[],tasks=[],sent=[];
 const vaultKey='bc'.repeat(32),vault=await createVault(vaultKey);
 await createNotificationStore(db).updatePreferences('partner',f.hashes.partner,prefs(),now);
 const {sub}=await subscription('queue-test');
 await createDeviceStore(db,vault).register('partner',f.hashes.partner,sub,now,key(7777),true);
 const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
 const env={APP_ORIGIN:origin,AUTH_DB:db,AUTH_ENABLED:'true',FINANCE_ENABLED:'true',CONTRIBUTIONS_ENABLED:'true',
  NOTIFICATIONS_ENABLED:'true',PUSH_ENABLED:'true',PUSH_SCHEMA_READY:'true',PUSH_QUEUE_ENABLED:'true',
  PUSH_QUEUE_NAME:'synthetic',PUSH_QUEUE:{async send(body){wakes.push(body);}},PUSH_VAULT_KEY:vaultKey,
  PUSH_VAPID_PRIVATE_JWK:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)),PUSH_CONTACT:origin+'/'};
 const worker=createWorker({resolveServices:async()=>({sessions:{authenticate:async()=>({subject:'owner'})}})});
 t.mock.method(globalThis,'fetch',async(url,init)=>{sent.push(init.headers.Topic);return new Response(null,{status:201});});
 const post=async id=>{
  const r=await worker.fetch(new Request(origin+'/api/finance/contributions',{method:'POST',
   headers:{cookie:COOKIE_NAME+'='+f.ids.owner,origin,'content-type':'application/json'},
   body:JSON.stringify(entry(fund,id,101))}),env,{waitUntil:p=>tasks.push(p)});
  await Promise.all(tasks);
  return r;
 };
 const consume=(body,queue='synthetic')=>worker.queue({queue,messages:[{body}]},env);
 return {f,env,post,consume,wakes,sent,tick:()=>worker.scheduled({},env)};
}

test('queue signals carry no records and duplicate/replayed wakes cannot re-send an accepted job',async t=>{
 const {post,consume,wakes,sent,tick}=await queueFixture(t);
 assert.equal((await post(9876)).status,201);
 assert.equal((await post(9876)).status,200);
 assert.deepEqual(wakes,['duet-wake-v1','duet-wake-v1']);
 await Promise.all(wakes.map(body=>consume(body)));
 await consume(wakes[0]);
 await tick();
 assert.equal(wakes.length,2);
 assert.equal(sent.length,1);
});

test('publish failure preserves the receipt and recovery finds the committed contribution',async t=>{
 const {post,consume,wakes,sent,tick,env}=await queueFixture(t);
 const producer=env.PUSH_QUEUE;
 env.PUSH_QUEUE={async send(){throw Error('unavailable');}};
 const r=await post(9877);
 assert.equal(r.status,201);
 assert.equal((await r.json()).receipt.amountSen,101);
 env.PUSH_QUEUE=producer;
 await tick();
 assert.deepEqual(wakes,['duet-wake-v1']);
 assert.equal(sent.length,0);
 await consume(wakes[0]);
 assert.equal(sent.length,1);
});

test('queue validates source, signals, feature flags and revocation at consumption',async t=>{
 const {post,consume,wakes,sent,env,f}=await queueFixture(t);
 await post(9878);
 await consume(wakes[0],'wrong');
 for(const body of [null,{},'duet-wake-v1:9','duet-wake-v1:00'])await consume(body);
 for(const flag of ['PUSH_ENABLED','AUTH_ENABLED','NOTIFICATIONS_ENABLED','PUSH_SCHEMA_READY','PUSH_QUEUE_ENABLED']){
  env[flag]='false';await consume(wakes[0]);env[flag]='true';
 }
 assert.equal(sent.length,0);
 f.db.prepare("UPDATE auth_sessions SET revoked_at=? WHERE subject='partner'").run(now);
 await consume(wakes[0]);
 assert.equal(sent.length,0);
 assert.equal(f.db.prepare('SELECT sealed_subscription FROM push_devices').get().sealed_subscription,null);
});

test('queue bounds chained work and recovery drains the remaining jobs',async t=>{
 const {post,consume,wakes,sent,tick}=await queueFixture(t);
 for(let i=0;i<5;i++)assert.equal((await post(9900+i)).status,201);
 wakes.splice(1);
 for(let i=0;i<4;i++)await consume(wakes[i]);
 assert.deepEqual(wakes,['duet-wake-v1','duet-wake-v1:2','duet-wake-v1:1','duet-wake-v1:0']);
 assert.equal(sent.length,4);
 await tick();
 await consume(wakes[4]);
 assert.equal(new Set(sent).size,5);
});

test('a delayed wake honors Retry-After, refuses early delivery and never needs an active session',async t=>{
 const {post,consume,wakes,env,f}=await queueFixture(t);
 await post(9988);
 let clock=now,calls=0;
 Date.now.mock.mockImplementation(()=>clock*1000);
 globalThis.fetch.mock.mockImplementation(async()=>new Response(null,++calls===1?
  {status:429,headers:{'Retry-After':'1900'}}:{status:201}));
 const delayed=[];
 env.PUSH_QUEUE.send=async(...args)=>delayed.push(args);
 await consume(wakes[0]);
 assert.deepEqual(delayed,[['duet-wake-v1:0',{delaySeconds:1900}]]);
 clock+=1899;
 await consume(delayed[0][0]);
 assert.equal(calls,1);
 clock++;
 await consume(delayed[0][0]);
 assert.equal(calls,2);
 assert.equal(f.db.prepare('SELECT state FROM push_deliveries').get().state,'accepted');
});
