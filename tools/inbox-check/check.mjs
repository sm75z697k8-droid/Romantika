import {getPlatformProxy} from 'wrangler';
import {fileURLToPath} from 'node:url';
import {randomBytes} from 'node:crypto';
import {createServer} from 'node:http';
import {createInterface} from 'node:readline';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {schema} from './rehearsal.mjs';
import {digest,randomId} from '../../server/auth/session.mjs';
import app from '../../dist-inbox-check/worker.mjs';
import fixture from '../../dist-inbox-check/fixture.mjs';
const origin='https://romantika-inbox-check-0fa8012.4b9fgkmtpy.workers.dev';
const proxy=await getPlatformProxy({configPath:fileURLToPath(new URL('../../tests/auth/fixtures/finance-d1.json',import.meta.url)),persist:false,remoteBindings:false,envFiles:[]});
const db=proxy.env.DB,code=randomBytes(16).toString('hex'),q=s=>db.prepare(s);
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const env={CHECK_ONLY:'inbox-0fa8012',CHECK_END:'1797391225',CHECK_DB:db,CHECK_SIGNING:JSON.stringify(await crypto.subtle.exportKey('jwk',pair.privateKey)),CHECK_SESSION:randomId(),CHECK_VAULT:randomId(),CHECK_HASH:await digest(code)};
const clock={CHECK_ONLY:env.CHECK_ONLY,CHECK_END:env.CHECK_END,FIXTURE_DB:db};
const prepare=async()=>fixture.scheduled({},clock);
const send=async()=>app.scheduled({},env);
const runDue=async()=>{await q("UPDATE check_samples SET due_at=1797255000 WHERE state='queued'").run();await prepare();};
const originalFetch=globalThis.fetch,originalNow=Date.now;
let sent=0,unexpected=0;
const jar=new Map();
async function request(path,method='GET',body,status=200){
 const r=await app.fetch(new Request(origin+path,{method,headers:{origin,'content-type':'application/json','cf-connecting-ip':'192.0.2.12',cookie:[...jar].map(p=>p.join('=')).join('; ')},body:body?JSON.stringify(body):undefined}),env);
 for(const line of r.headers.getSetCookie()){
  const [k,v]=line.split(';')[0].split('=');jar.set(k,v);
 }
 assert.equal(r.status,status,path+' ('+r.status+')');
 return r.json();
}
async function browser(){
 const server=createServer(async(req,res)=>{
  const parts=[];for await(const chunk of req)parts.push(chunk);
  const headers=new Headers(req.headers);headers.set('origin',origin);headers.set('cf-connecting-ip','192.0.2.12');
  const reply=await app.fetch(new Request(origin+req.url,{method:req.method,headers,body:parts.length?Buffer.concat(parts):undefined}),env);
  res.writeHead(reply.status,{...Object.fromEntries(reply.headers),'set-cookie':reply.headers.getSetCookie()});res.end(new Uint8Array(await reply.arrayBuffer()));
 });
 await new Promise(ok=>server.listen(0,'127.0.0.1',ok));
 // Only for a local browser harness connected over private pipes.
 process.stdout.write(JSON.stringify([server.address().port,code])+'\n');
 for await(const cmd of createInterface({input:process.stdin})){
  if(cmd==='end')break;
  if(cmd==='due')await runDue();
  if(cmd==='tick')await send();
  const summary=await q("SELECT (SELECT count(*) FROM check_samples) AS jobs,(SELECT count(*) FROM push_devices WHERE revoked_at IS NULL) AS devices,(SELECT count(*) FROM notification_inbox WHERE read_at IS NULL) AS unread").first();
  process.stdout.write(JSON.stringify({sent,...summary})+'\n');
 }
 server.closeAllConnections();server.close();
}
try{
 await db.batch(schema.map(q));
 // Exercise only this finite test window regardless of the test machine date.
 Date.now=()=>1797255000000;
 globalThis.fetch=async(target,init)=>{
  if(target!=='https://web.push.apple.com/synthetic-test'){unexpected++;throw Error('blocked network');}
  assert.equal(init.redirect,'manual');assert.ok(init.body.byteLength>100);
  assert.ok(Number(init.headers.TTL)<=180);sent++;
  return new Response(null,{status:201});
 };
 assert.equal(fixture.fetch,undefined);
 await fixture.scheduled({},{...clock,AUTH_DB:db});
 assert.equal((await q('SELECT phase FROM check_health').first()).phase,'waiting');
 await prepare();
 await send();
 if(process.argv.includes('--browser'))await browser();
 else{
  const health=new Request(origin+'/health');
  assert.equal((await app.fetch(health,{...env,AUTH_DB:db})).status,403);
  assert.equal((await app.fetch(new Request('https://example.test/health'),env)).status,403);
  assert.equal((await request('/health')).build,'inbox-0fa8012');
  assert.equal((await app.fetch(new Request(origin+'/sw.js'),env)).headers.get('service-worker-allowed'),'/');
  const read=async file=>Buffer.from(await (await app.fetch(new Request(origin+'/'+file),env)).arrayBuffer());
  for(const file of ['sw.js',...readdirSync('dist/assets').map(n=>'assets/'+n)])assert.deepEqual(await read(file),readFileSync('dist/'+file));
  await request('/api/check','POST',{},409);
  await request('/api/auth/login','POST',{email:'duet@example.test',password:'wrong'},401);
  const login={email:'duet@example.test',password:code};
  await request('/api/auth/login','POST',login);
  const inbox='/api/notifications',devices=inbox+'/devices';
  await request('/api/finance/contributions','POST',{},404);
  await request('/api/recovery/request','POST',{},404);
  await request('/api/invitation','POST',{},404);
  assert.equal((await request(inbox)).unread,0);
  await request(inbox,'PATCH',{expectedRevision:0,contributions:true,corrections:true,badge:true,showAmounts:false});
  assert.deepEqual((await request(devices)).devices,[]);
  const key=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const sub={endpoint:'https://web.push.apple.com/synthetic-test',expirationTime:null,keys:{auth:randomBytes(16).toString('base64url'),p256dh:Buffer.from(await crypto.subtle.exportKey('raw',key.publicKey)).toString('base64url')}};
  const device=(await request(devices,'POST',{keepActive:true,subscription:sub})).device;
  assert.equal((await app.fetch(new Request(origin+'/api/check',{method:'POST',headers:{origin:'https://example.test','content-type':'application/json'},body:'{}'}),env)).status,403);
  await request('/api/check','POST',{amount:10},400);
  await request('/api/check','POST',{});
  await request('/api/check','POST',{},409);
  await send();assert.equal(sent,0);
  await runDue();assert.equal(sent,0);
  await request(inbox,'GET',undefined,401);
  // No race between the two clocks can release an unfinished, stale or
  // different installation's sample. Only the local fixture is modified.
  const original=await q('SELECT session_hash,created_at FROM check_samples').first();
  const gated=async()=>{
   await send();
   assert.equal(sent,0);
   assert.equal((await q('SELECT count(*) n FROM push_deliveries').first()).n,0);
  };
  await q("UPDATE check_samples SET state='queued'").run();
  await gated();
  await q("UPDATE check_samples SET state='recorded',session_hash=?").bind(randomId()).run();
  await gated();
  await q("UPDATE check_samples SET session_hash=?,created_at=created_at-360").bind(original.session_hash).run();
  await gated();
  await q("UPDATE check_samples SET created_at=?").bind(original.created_at).run();
  const counted=()=>{let trips=0;return {
   run:()=>app.scheduled({},{...env,CHECK_DB:{
     prepare:sql=>db.prepare(sql),
     batch:async statements=>{trips++;return db.batch(statements);}
   }}),
   count:()=>trips
  };};
  const delivery=counted();
  await delivery.run();assert.equal(delivery.count(),3);
  const idle=counted();
  await idle.run();assert.equal(idle.count(),1);assert.equal(sent,1);
  assert.equal((await q("SELECT count(*) n FROM push_deliveries WHERE state='accepted' AND attempts=1").first()).n,1);
  const back=await request('/api/auth/login','POST',{...login,pushSubscription:sub,keepDevice:true});
  assert.ok(back.pushRetained);
  assert.equal((await request(devices)).devices[0].id,device.id);
  assert.equal((await request(inbox)).unread,1);
  assert.equal((await q('SELECT balance_sen FROM finance_account_balances').first()).balance_sen,100);
  await q('UPDATE check_samples SET created_at=created_at-185').run();
  await request('/api/check','POST',{});
  await request('/api/auth/logout','POST',{});
  await runDue();await send();assert.equal(sent,1);
  assert.equal((await q("SELECT count(*) AS n FROM check_samples WHERE state='cancelled'").first()).n,1);
  await request('/api/auth/login','POST',login);
  await request(devices,'POST',{keepActive:true,subscription:sub});
  // Simulate a session change after queue creation but before claim.
  await q("UPDATE check_samples SET created_at=created_at-185").run();
  await request('/api/check','POST',{});
  await runDue();
  let batches=0;
  await app.scheduled({},{...env,CHECK_DB:{
   prepare:sql=>db.prepare(sql),
   batch:async statements=>{
    if(++batches===2)await q("UPDATE check_samples SET session_hash=? WHERE state='recorded'").bind(randomId()).run();
    return db.batch(statements);
   }
  }});
  assert.equal(batches,3);assert.equal(sent,1);
  assert.equal((await q("SELECT count(*) n FROM push_deliveries WHERE state='discarded'").first()).n,1);
  Date.now=()=>Number(env.CHECK_END)*1000;
  await send();await prepare();assert.equal((await app.fetch(health,env)).status,410);
  assert.equal((await q("SELECT count(*) AS n FROM push_devices WHERE sealed_subscription IS NOT NULL").first()).n,0);
  assert.equal((await q("SELECT count(*) AS n FROM auth_sessions WHERE revoked_at IS NULL").first()).n,0);
  assert.deepEqual((await q('PRAGMA foreign_key_check').all()).results,[]);
  console.log('PASS local isolated D1, identity, login, gated synthetic sample, expiry, one push, reauthentication, retention, logout and cleanup, sender trip counts, incomplete sample, stale request and mid-claim session change');
 }
 assert.equal(unexpected,0);
}finally{globalThis.fetch=originalFetch;Date.now=originalNow;await proxy.dispose();}
