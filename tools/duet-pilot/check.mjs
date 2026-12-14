import {getPlatformProxy} from 'wrangler';
import {readFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import worker from '../../dist-pilot/worker.mjs';

const origin='https://romantika-push-pilot.4b9fgkmtpy.workers.dev';
const mock=await getPlatformProxy({configPath:fileURLToPath(new URL('../../tests/auth/fixtures/finance-d1.json',import.meta.url)),persist:false,remoteBindings:false,envFiles:[]});
const db=mock.env.DB;
const now=()=>Math.floor(Date.now()/1000);
const code=randomBytes(16).toString('hex');
const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
const env={PILOT_ONLY:'true',PILOT_END:String(now()+3600),PILOT_DB:db,PILOT_ORIGIN:origin,PUSH_CONTACT:origin+'/',PUSH_VAULT_KEY:randomBytes(32).toString('hex'),PUSH_VAPID_PRIVATE_JWK:await crypto.subtle.exportKey('jwk',pair.privateKey),PILOT_ACCESS_HASH:createHash('sha256').update(code).digest('hex')};
const cookies=new Map();
async function call(path,method='GET',body,expected=200){
 const req=new Request(origin+path,{method,headers:{origin,cookie:[...cookies].map(([k,v])=>k+'='+v).join('; '),'content-type':'application/json'},body:body&&JSON.stringify(body)});
 const r=await worker.fetch(req,env);
 for(const line of r.headers.getSetCookie()){const [k,v]=line.split(';')[0].split('=');cookies.set(k,v);}
 const v=await r.json();assert.equal(r.status,expected,path+' '+r.status+' '+(v.error??''));return v;
}
const recordSample=async()=>{
 await db.prepare("UPDATE pilot_jobs SET due_at=? WHERE state='queued'").bind(now()).run();
 await worker.scheduled({},env);
};
const run=async()=>{
 await recordSample();
 await worker.scheduled({},env);
};
const seed=async()=>{
 const dir=new URL('../../server/migrations/',import.meta.url);
 for(const file of [...readdirSync(dir).filter(f=>f.endsWith('.sql')).sort().map(f=>new URL(f,dir)),new URL('fixture.sql',import.meta.url),new URL('pilot.sql',import.meta.url)]){
  let buf='',trigger=false;const commands=[];
  for(const line of readFileSync(file,'utf8').split('\n')){
   const l=line.trim();if(!l||l.startsWith('--'))continue;
   if(/^CREATE TRIGGER/i.test(l))trigger=true;
   buf+=line+'\n';
   if(trigger?!/END;$/i.test(l)||!(/^END;$/i.test(l)||/^CREATE TRIGGER/i.test(l)):!l.endsWith(';'))continue;
   commands.push(db.prepare(buf.trim()));buf='';trigger=false;
  }
  assert.equal(buf,'');await db.batch(commands);
 }
};
async function localBrowser(){
 // Local test server only. No provider requests and no user credentials.
 const server=createServer(async(req,res)=>{
  const chunks=[];for await(const c of req)chunks.push(c);
  const headers=new Headers({'content-type':'application/json',cookie:req.headers.cookie||'',origin});
  const response=await worker.fetch(new Request(origin+req.url,{headers,method:req.method,body:chunks.length?Buffer.concat(chunks):undefined}),env);
  res.writeHead(response.status,{...Object.fromEntries(response.headers),'set-cookie':response.headers.getSetCookie()});res.end(new Uint8Array(await response.arrayBuffer()));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 // Pipe the ephemeral code directly to the local browser harness.
 process.stdout.write(JSON.stringify([server.address().port,code])+'\n');
 await new Promise(resolve=>process.stdin.once('data',resolve));server.close();
}
const originalFetch=globalThis.fetch;
let sent=0;
try{
 await seed();
 globalThis.fetch=async(req,init)=>{
  if(typeof req==='string'&&req.startsWith('https://web.push.apple.com/')){
   assert.equal(req,'https://web.push.apple.com/synthetic-test');assert.equal(init.redirect,'manual');
   assert.ok(init.body.byteLength>100);sent++;return new Response(null,{status:201});
  }
  throw Error('Unexpected network request');
 };
 await run();
 if(process.argv.includes('--browser'))await localBrowser();
 else{
  const req=new Request(origin+'/health');
  assert.equal((await call('/health')).build,'duet-c61f541');
  await worker.scheduled({},{...env,PUSH_VAULT_KEY:undefined,PUSH_VAPID_PRIVATE_JWK:undefined});
  assert.equal((await worker.fetch(req,{...env,AUTH_DB:db})).status,410);
  assert.equal((await worker.fetch(new Request(origin+'/api/pilot/status',{headers:{'sec-fetch-site':'cross-site'}}),env)).status,403);
  await call('/api/pilot/status','GET',undefined,401);
  await call('/api/pilot/login','POST',{code:'b'.repeat(32)},401);
  await call('/api/pilot/login','POST',{code});
  const endpoint='/api/notifications',devices=endpoint+'/devices',queue='/api/pilot/queue';
  assert.equal((await call(endpoint)).unread,0);
  const prefs={expectedRevision:0,contributions:true,corrections:true,showAmounts:false,badge:true};
  await call(endpoint,'PATCH',prefs);
  await call(queue,'POST',{kind:'correction',expireSession:false},409);
  await call(queue,'POST',{kind:'contribution',expireSession:false,amountSen:800},400);
  assert.equal((await call(devices)).devices.length,0);
  const keys=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const sub={endpoint:'https://web.push.apple.com/synthetic-test',expirationTime:null,keys:{auth:randomBytes(16).toString('base64url'),p256dh:Buffer.from(await crypto.subtle.exportKey('raw',keys.publicKey)).toString('base64url')}};
  await call(devices,'POST',sub);
  const device=(await call(devices)).devices[0];assert.equal(device.current,true);
  assert.equal(device.expiresAt,Number(env.PILOT_END));assert.equal(device.renewable,false);
  const job={kind:'contribution',expireSession:false};
  assert.ok((await call(queue,'POST',job)).dueAt>=now()+89);
  await call(queue,'POST',job,409);await worker.scheduled({},env);assert.equal(sent,0);
  await recordSample();assert.equal(sent,0);
  const inbox=await call(endpoint);assert.equal(inbox.unread,1);assert.equal(inbox.items[0].amountSen,null);
  assert.equal((await call('/api/pilot/status')).jobs[0].delivery,'none');
  await worker.scheduled({},env);assert.equal(sent,1);
  await worker.scheduled({},env);assert.equal(sent,1);
  await call(endpoint,'POST',{action:'read',eventId:inbox.items[0].eventId});
  await call(queue,'POST',{kind:'correction',expireSession:false});await run();assert.equal(sent,2);
  assert.equal((await call(endpoint)).items[0].kind,'correction');
  assert.equal((await db.prepare('SELECT balance_sen AS balance FROM finance_account_balances').first()).balance,0);
  await call(queue,'POST',job);await recordSample();assert.equal(sent,2);
  await call(devices,'DELETE',{deviceId:device.id});await worker.scheduled({},env);assert.equal(sent,2);
  await call(devices,'POST',sub);await call(queue,'POST',{...job,expireSession:true});
  await call(endpoint,'GET',undefined,401);await run();assert.equal(sent,3);
  const before=await db.prepare('SELECT id,after_seq,sealed_subscription FROM push_devices WHERE revoked_at IS NULL').first();
  const restored=await call('/api/pilot/login','POST',{code,subscription:sub,keepDevice:true});
  assert.equal(restored.pushRetained,true);
  assert.deepEqual(await db.prepare('SELECT id,after_seq,sealed_subscription FROM push_devices WHERE revoked_at IS NULL').first(),before);
  assert.equal((await call(devices)).devices[0].current,true);
  // A second rotation with a still-present session cookie exercises the old-session trigger.
  assert.equal((await call('/api/pilot/login','POST',{code,subscription:sub,keepDevice:true})).pushRetained,true);
  await call(queue,'POST',job);await run();assert.equal(sent,4);
  // Simulate a missed delivery minute. Two unread samples must take two runs.
  for(let i=0;i<2;i++){
   await call(queue,'POST',job);await recordSample();assert.equal(sent,4);
  }
  await worker.scheduled({},env);assert.equal(sent,5);
  assert.equal((await db.prepare("SELECT COUNT(*) AS n FROM push_deliveries WHERE state='pending' AND attempts=0 AND lease IS NULL").first()).n,1);
  await worker.scheduled({},env);assert.equal(sent,6);
  await worker.scheduled({},env);assert.equal(sent,6);
  await call('/api/pilot/login','POST',{code});assert.equal((await call(devices)).devices.length,0);
  await call(devices,'POST',sub);await call('/api/pilot/logout','POST',{});await call(endpoint,'GET',undefined,401);
  await call('/api/pilot/login','POST',{code});await call(devices,'POST',sub);
  env.PILOT_END=String(now()-1);await run();
  assert.equal((await worker.fetch(req,env)).status,410);
  assert.equal((await db.prepare('SELECT count(*) AS n FROM push_devices WHERE sealed_subscription IS NOT NULL').first()).n,0);
  assert.equal((await db.prepare('SELECT status FROM pilot_health').first()).status,'expired');
  console.log('PASS: isolated D1, login, scopes, enrollment, split ticks, one attempt per run, deduplication, encrypted mock sends, correction, expiry, logout, revocation, cleanup');
 }
}finally{globalThis.fetch=originalFetch;await mock.dispose();}
