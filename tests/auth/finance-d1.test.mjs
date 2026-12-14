import test from 'node:test';
import assert from 'node:assert/strict';
import {getPlatformProxy} from 'wrangler';
import {fileURLToPath} from 'node:url';
import {readFileSync,readdirSync} from 'node:fs';
import {createVault} from '../../server/auth/session.mjs';
import {createDeviceStore,createDeliveryRunner} from '../../server/notifications/devices.mjs';
import {b64} from '../../server/notifications/web-push.mjs';
import {createNotificationStore} from '../../server/notifications/handler.mjs';
import {createContributionStore} from '../../server/finance/contributions.mjs';
import {createSetupStore} from '../../server/finance/setup.mjs';
import {createSummaryStore} from '../../server/finance/summary.mjs';
test('isolated local D1 runtime: migration, atomic setup, concurrent partners and rollback',async()=>{
 const mf=await getPlatformProxy({configPath:fileURLToPath(new URL('./fixtures/finance-d1.json',import.meta.url)),persist:false,remoteBindings:false,envFiles:[]});
 try{
  const db=mf.env.DB;
  // D1 exec splits on newlines; preserve full trigger statements via prepared batches.
  const dir=new URL('../../server/migrations/',import.meta.url);
  const sql=readdirSync(dir).filter(x=>x.endsWith('.sql')).sort().map(x=>readFileSync(new URL(x,dir),'utf8'));
  for(const source of sql){
   const statements=[];let buf='',trigger=false;
   for(const line of source.split('\n')){
    const l=line.trim();if(!l||l.startsWith('--'))continue;
    if(/^CREATE TRIGGER/i.test(l))trigger=true;
    buf+=line+'\n';
    if(trigger){if(/END;\s*$/i.test(l)&&(/^END;$/i.test(l)||/^CREATE TRIGGER/i.test(l))){statements.push(buf.trim());buf='';trigger=false;}}
    else if(l.endsWith(';')){statements.push(buf.trim());buf='';}
   }
   assert.equal(buf.trim(),'');await db.batch(statements.map(s=>db.prepare(s)));
  }
  const now=2000000000;
  await db.batch([
   db.prepare("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1)"),
   db.prepare("INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101)"),
   db.prepare("INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103)"),
   db.prepare("INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL)"),
   db.prepare("UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner'"),
   ...['owner','partner'].map(s=>db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').bind(s+'-hash',s,'synthetic-only',now-1,now+100,now+100))
  ]);
  const setup=createSetupStore(db),summary=createSummaryStore(db),v={label:'Synthetic ASB',openingSen:5000,targetSen:30000,expectedRevision:0};
  await db.prepare("CREATE TRIGGER synthetic_failure BEFORE INSERT ON finance_goals BEGIN SELECT RAISE(ABORT,'test rollback'); END;").run();
  await assert.rejects(setup.create('owner','owner-hash',v,now));
  for(const t of ['finance_accounts','finance_events','finance_goals'])assert.equal((await db.prepare('SELECT count(*) n FROM '+t).first()).n,0);
  await db.prepare('DROP TRIGGER synthetic_failure').run();
  const results=await Promise.all([setup.create('owner','owner-hash',v,now),setup.create('partner','partner-hash',v,now)]);
  assert.deepEqual(results.sort(),['conflict','created']);
  const a=await summary.read('owner','owner-hash',now),b=await summary.read('partner','partner-hash',now);
  assert.deepEqual(a,b);assert.equal(a.balanceSen,5000);assert.equal(a.targetSen,30000);
  assert.equal(await summary.read('partner','owner-hash',now),null);
  const combinedSummary=createSummaryStore(db,{contributions:true});
  const contributions=createContributionStore(db),accountId=(await db.prepare('SELECT id FROM finance_accounts').first()).id;
  const key=n=>n.toString(16).padStart(64,'0'),entry={action:'record',accountId,requestKey:key(900),amountSen:1000};
  await db.prepare("CREATE TRIGGER synthetic_attribution_failure BEFORE INSERT ON finance_contribution_attributions BEGIN SELECT RAISE(ABORT,'test rollback'); END;").run();
  await assert.rejects(contributions.change('owner','owner-hash',entry,now));
  assert.equal((await summary.read('owner','owner-hash',now)).balanceSen,5000);
  assert.equal((await db.prepare('SELECT count(*) n FROM finance_contribution_attributions').first()).n,0);
  await db.prepare('DROP TRIGGER synthetic_attribution_failure').run();
  const repeats=await Promise.all([contributions.change('owner','owner-hash',entry,now),contributions.change('owner','owner-hash',entry,now)]);
  assert.deepEqual(repeats.map(x=>x.status).sort(),['created','replayed']);
  assert.equal(repeats[0].receipt.eventId,repeats[1].receipt.eventId);
  assert.equal((await contributions.change('partner','partner-hash',{...entry,amountSen:2000},now)).status,'created');
  const undo={action:'reverse',eventId:repeats[0].receipt.eventId,requestKey:key(901)};
  assert.equal((await contributions.change('partner','partner-hash',undo,now)).status,'conflict');
  const reversed=await Promise.all([contributions.change('owner','owner-hash',undo,now),contributions.change('owner','owner-hash',{...undo,requestKey:key(902)},now)]);
  assert.deepEqual(reversed.map(x=>x.status).sort(),['conflict','created']);
  assert.equal((await summary.read('owner','owner-hash',now)).balanceSen,7000);
  assert.equal((await summary.read('partner','partner-hash',now)).balanceSen,7000);
  const ownerView=await combinedSummary.read('owner','owner-hash',now),partnerView=await combinedSummary.read('partner','partner-hash',now);
  assert.equal(ownerView.balanceSen,7000);assert.equal(ownerView.targetSen,30000);
  assert.deepEqual(ownerView.contributions,{youSen:0,partnerSen:2000,combinedSen:2000,unallocatedSen:0,partnerState:'connected'});
  assert.deepEqual(partnerView.contributions,{youSen:2000,partnerSen:0,combinedSen:2000,unallocatedSen:0,partnerState:'connected'});
  assert.equal(await combinedSummary.read('partner','owner-hash',now),null);
  const activity=await contributions.read('owner','owner-hash',now);assert.equal(activity.accounts[0].balanceSen,7000);assert.equal(activity.activity.length,3);assert.equal(activity.activity.filter(x=>x.kind==='reversal').length,1);assert.ok(activity.activity.every(x=>x.canReverse===0));
  const inbox=createNotificationStore(db),preferences={expectedRevision:0,contributions:true,corrections:true,showAmounts:false,badge:true};
  assert.equal((await inbox.updatePreferences('partner','partner-hash',preferences,now)).status,'saved');
  assert.equal((await inbox.read('partner','partner-hash',now)).unread,0);
  const alertEvent=await contributions.change('owner','owner-hash',{...entry,requestKey:key(904),amountSen:500},now);
  await Promise.all([inbox.capture(alertEvent.receipt.eventId),inbox.capture(alertEvent.receipt.eventId)]);
  assert.deepEqual((await inbox.read('partner','partner-hash',now)).items,[{eventId:alertEvent.receipt.eventId,kind:'contribution',createdAt:now,readAt:null,amountSen:null}]);
  assert.equal((await inbox.read('owner','owner-hash',now)).unread,0);
  assert.equal((await inbox.markRead('owner','owner-hash',{action:'read',eventId:alertEvent.receipt.eventId},now)).status,'missing');
  assert.equal((await inbox.markRead('partner','partner-hash',{action:'read',eventId:alertEvent.receipt.eventId},now)).status,'saved');
  assert.equal((await inbox.read('partner','partner-hash',now)).unread,0);
  assert.equal((await combinedSummary.read('owner','owner-hash',now)).balanceSen,7500);
  const vault=await createVault('ab'.repeat(32)),devices=createDeviceStore(db,vault);
  const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const sub={endpoint:'https://web.push.apple.com/synthetic-only',expirationTime:null,keys:{p256dh:b64(await crypto.subtle.exportKey('raw',pair.publicKey)),auth:b64(crypto.getRandomValues(new Uint8Array(16)))}};
  const device=await devices.register('partner','partner-hash',sub,now,key(6001));assert.equal(device.status,'saved');
  assert.deepEqual(await devices.read('partner','partner-hash',now,key(6001)),[{...device.device,current:true}]);
  assert.deepEqual(await devices.read('partner','partner-hash',now,key(6002)),[{...device.device,current:false}]);
  assert.equal((await devices.register('owner','owner-hash',sub,now,key(6002))).status,'conflict');
  await contributions.change('owner','owner-hash',{...entry,requestKey:key(905),amountSen:500},now);
  let sends=0;
  const deliver=createDeliveryRunner({db,vault,transport:{send:async()=>{sends++;return {status:201,retryAfter:null};}},reconcile:t=>inbox.reconcileRecent(t),clock:()=>now});
  await Promise.all([deliver(),deliver()]);assert.equal(sends,1);
  await db.prepare("UPDATE auth_sessions SET revoked_at=1 WHERE subject='partner'").run();
  await deliver();assert.equal(sends,1);assert.equal((await db.prepare('SELECT sealed_subscription FROM push_devices').first()).sealed_subscription,null);
  assert.equal(await inbox.read('partner','partner-hash',now),null);
  assert.equal((await contributions.change('partner','partner-hash',{...entry,requestKey:key(903)},now)).status,'denied');
  assert.equal(await combinedSummary.read('partner','partner-hash',now),null);
  assert.equal(await summary.read('partner','partner-hash',now),null);
 }finally{await mf.dispose();}
});
