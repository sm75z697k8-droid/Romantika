import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,chmod,rm,readFile} from 'node:fs/promises';
import {openSync,closeSync,readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {getPlatformProxy} from 'wrangler';
import {createHash} from 'node:crypto';
import {createSetupStore} from '../../server/finance/setup.mjs';
import {createContributionStore} from '../../server/finance/contributions.mjs';
import {createRehearsalDatabase,captureDurableSnapshot,restoreSnapshot,restoreJourneyArchive} from '../../tools/data-assurance/rehearsal.mjs';
import {createCloudflareBackup} from '../../tools/data-assurance/cloudflare-backup.mjs';
import {createD1ReadTransport} from '../../tools/data-assurance/d1-read.mjs';
import {readArchiveKey,withArchiveKey} from '../../tools/data-assurance/archive-key.mjs';
import {sanitizeJpeg} from '../../server/journey/image.mjs';
// Independent schema-only fixture from the reviewed pre-Journey baseline.
// Keep the literal spacing. Do not synthesize it with the capture algorithm.
const compactDDL={
  "auth_activations": "CREATE TABLE auth_activations (handle_hash TEXT PRIMARY KEY NOT NULL,subject TEXT NOT NULL,invitation_id TEXT NOT NULL,recipient_email TEXT NOT NULL,encrypted_credentials TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,state TEXT NOT NULL CHECK(state IN ('verified','working','completed','failed')),CHECK(expires_at>created_at))",
  "auth_password_resets": "CREATE TABLE auth_password_resets (subject TEXT PRIMARY KEY NOT NULL REFERENCES auth_allowed_users(subject), claim TEXT NOT NULL, started_at INTEGER NOT NULL, cutoff INTEGER NOT NULL, pending INTEGER NOT NULL CHECK(pending IN (0,1)))",
  "workspace_invitation_accepted": "CREATE TRIGGER workspace_invitation_accepted AFTER UPDATE OF accepted_at ON workspace_invitations WHEN OLD.accepted_at IS NULL AND NEW.accepted_at IS NOT NULL BEGIN INSERT INTO workspace_members(user_id,workspace_id,role,joined_at) VALUES(NEW.accepted_by,NEW.workspace_id,'partner',NEW.accepted_at); UPDATE profiles SET onboarding_step=3,updated_at=NEW.accepted_at WHERE user_id IN (NEW.accepted_by,(SELECT owner_id FROM workspaces WHERE id=NEW.workspace_id)); END",
  "workspace_owner_created": "CREATE TRIGGER workspace_owner_created AFTER INSERT ON workspaces BEGIN INSERT INTO workspace_members(user_id,workspace_id,role,joined_at) VALUES(NEW.owner_id,NEW.id,'owner',NEW.created_at); UPDATE profiles SET onboarding_step=MAX(onboarding_step,2),updated_at=NEW.updated_at WHERE user_id=NEW.owner_id; END"
};
const historical=rows=>rows.map(row=>Object.hasOwn(compactDDL,row.name)?{...row,sql:compactDDL[row.name]}:row);
test('J5.2 exact historical baseline fingerprint and rejected activation constraint drift',async()=>{
 const db=createRehearsalDatabase({finance:true,contributions:true});
 let restored;
 try{
  const query=async sql=>sql.includes('sqlite_schema')?historical(db.prepare(sql).all()):db.prepare(sql).all();
  const baseline=await query("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name");
  assert.equal(baseline.length,46);
  assert.equal(createHash('sha256').update(JSON.stringify(baseline)).digest('hex'),'ad67d0e7840a6d4f768d4818674e6fc8ef037af59500ebe8b75219db6c020e9f');
  const options={notifications:false,quiescent:true};
  restored=await captureDurableSnapshot({...options,query});
  await assert.rejects(captureDurableSnapshot({...options,query:async sql=>{
   const rows=await query(sql);
   return rows.map(r=>r.name==='auth_activations'?{...r,sql:r.sql.replace('expires_at>created_at','expires_at>=created_at')}:r);
  }}),/validation failed/);
 }finally{restored?.close();db.close()}
});
const key=n=>n.toString(16).padStart(64,'0');
const sample=Buffer.from(sanitizeJpeg(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/wAALCAAMABABAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAP/Z','base64')).bytes);
test('J5.1 secret descriptor: permissions, exact length, error-path zeroing',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'romantika-key-')),file=join(dir,'key');let fd;
 try{
  await writeFile(file,'a'.repeat(64)+'\n',{mode:0o600});
  fd=openSync(file,'r');assert.deepEqual(readArchiveKey(fd),Buffer.alloc(32,170));closeSync(fd);fd=undefined;
  fd=openSync(file,'r');let retained;
  await assert.rejects(withArchiveKey(fd,async k=>{retained=k;throw Error('synthetic failure')}));
  assert.ok(retained.equals(Buffer.alloc(32)));closeSync(fd);fd=undefined;
  await chmod(file,0o644);fd=openSync(file,'r');assert.throws(()=>readArchiveKey(fd),/permissions/);closeSync(fd);fd=undefined;
  await chmod(file,0o600);await writeFile(file,'a'.repeat(65));fd=openSync(file,'r');assert.throws(()=>readArchiveKey(fd),/Invalid archive key/);
 }finally{if(fd!==undefined)closeSync(fd);await rm(dir,{recursive:true,force:true})}
});
for(const notifications of [true,false])test('J5.2 read-only production-shaped capture: exact D1 finances, '+(notifications?'V5/V6':'V4/V7')+' archives, R2 reads, schema and access guards',async()=>{
 const proxy=await getPlatformProxy({configPath:fileURLToPath(new URL('./fixtures/journey-d1-r2.json',import.meta.url)),persist:false,remoteBindings:false,envFiles:[]});
 const targetProxy=await getPlatformProxy({configPath:fileURLToPath(new URL('./fixtures/journey-d1-r2.json',import.meta.url)),persist:false,remoteBindings:false,envFiles:[]});
 const root=await mkdtemp(join(tmpdir(),'romantika-capture-')),keyFile=join(root,'key');let fd,restored;
 try{
  const db=proxy.env.DB,bucket=proxy.env.MEDIA,now=2000000000;
  async function migrate(dir){
   for(const file of readdirSync(dir).filter(x=>x.endsWith('.sql')).sort()){
    if(!notifications&&['011_notifications.sql','012_push.sql'].includes(file))continue;
    const statements=[];let buf='',trigger=false;
    for(const line of readFileSync(new URL(file,dir),'utf8').split('\n')){
     const l=line.trim();if(!l||l.startsWith('--'))continue;
     if(/^CREATE TRIGGER/i.test(l))trigger=true;
     buf+=line+'\n';
     if(trigger){if(/END;\s*$/i.test(l)&&(/^END;$/i.test(l)||/^CREATE TRIGGER/i.test(l))){statements.push(buf.trim());buf='';trigger=false;}}
     else if(l.endsWith(';')){statements.push(buf.trim());buf='';}
    }
    assert.equal(buf.trim(),'');await db.batch(statements.map(s=>db.prepare(s)));
   }
  }
  await migrate(new URL('../../server/migrations/',import.meta.url));
  await db.batch([
   db.prepare("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1)"),
   db.prepare("INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101)"),
   db.prepare("INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103)"),
   db.prepare("INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL)"),
   db.prepare("UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner'"),
   ...['owner','partner'].map(s=>db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').bind(s+'-hash',s,'synthetic-only',now-1,now+100,now+100))
  ]);
  assert.equal(await createSetupStore(db).create('owner','owner-hash',{label:'Synthetic ASB',openingSen:5000,targetSen:30000,expectedRevision:0},now),'created');
  const accountId=(await db.prepare('SELECT id FROM finance_accounts').first()).id;
  assert.equal((await createContributionStore(db).change('partner','partner-hash',{action:'record',accountId,requestKey:key(900),amountSen:1234},now)).status,'created');
  const account='a'.repeat(32),database='11111111-1111-1111-1111-111111111111',token='synthetic-token',calls=[];
  const reply=data=>new Response(JSON.stringify(data),{status:200,headers:{'content-type':'application/json'}});
  const fetcher=async(url,opts)=>{
   assert.equal(opts.redirect,'error');assert.equal(opts.headers.authorization,'Bearer '+token);
   const u=new URL(url);assert.equal(u.origin,'https://api.cloudflare.com');calls.push(u.pathname);
   if(u.pathname.endsWith('/query')){
    assert.equal(opts.method,'POST');const {sql}=JSON.parse(opts.body);assert.match(sql,/^SELECT /);
    assert.ok(!/encrypted_credentials|SELECT \* FROM auth_sessions/.test(sql));
    const result=await db.prepare(sql).all();
    const rows=!notifications&&sql.includes('sqlite_schema')?historical(result.results):result.results;
    return reply({success:true,result:[{success:true,results:rows,meta:{changed_db:false}}]});
   }
   assert.equal(opts.method,'GET');
   if(u.pathname.endsWith('/objects')){const listed=await bucket.list({limit:1000,...(u.searchParams.has('start_after')?{startAfter:u.searchParams.get('start_after')}:{})});const rows=listed.objects.filter(o=>!u.searchParams.has('start_after')||o.key>u.searchParams.get('start_after'));return reply(notifications?{success:true,result:rows,result_info:{is_truncated:listed.truncated,cursor:listed.cursor}}:{success:true,result:rows})}
   const object=await bucket.get(decodeURIComponent(u.pathname.split('/objects/')[1]));return object?new Response(await object.arrayBuffer()):new Response(null,{status:404});
  };
  const cfg={notifications,accountId:account,databaseId:database,d1Token:token,r2Token:token,bucketName:'test-journey',quiescent:true,fetcher};
  await writeFile(keyFile,'a'.repeat(64)+'\n',{mode:0o600});
  fd=openSync(keyFile,'r');await createCloudflareBackup({...cfg,directory:join(root,'v5'),keyFd:fd});closeSync(fd);fd=undefined;
  const v5Envelope=JSON.parse(await readFile(join(root,'v5','metadata.json'),'utf8'));assert.equal(v5Envelope.format,notifications?'romantika-durable-v5':'romantika-durable-v4');
  const v5=restoreSnapshot(v5Envelope,Buffer.alloc(32,170));
  try{assert.equal(v5.prepare('SELECT count(*) n FROM finance_events').get().n,2);assert.equal(v5.prepare('SELECT sum(amount_sen) n FROM finance_events').get().n,6234);assert.equal(v5.prepare('SELECT count(*) n FROM auth_sessions').get().n,0)}finally{v5.close()}
  await migrate(new URL('../../server/journey/staged-migrations/',import.meta.url));
  const id=key(9),obj='journey/v1/'+id+'.jpg',hash=createHash('sha256').update(sample).digest('hex');
  await db.prepare("INSERT INTO journey_photos(id,workspace_id,author_id,request_key,memory_date,object_key,sha256,byte_size,width,height,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,'ready',?)").bind(id,'space','owner',key(8),'2026-12-12',obj,hash,sample.length,16,12,now).run();
  await bucket.put(obj,sample);
  const query=createD1ReadTransport({accountId:account,databaseId:database,token,fetcher});
  await assert.rejects(query('DELETE FROM profiles'),/Read-only/);
  await assert.rejects(captureDurableSnapshot({query,notifications,journey:true}),/validation failed/);
  await db.prepare("CREATE TABLE unexpected_schema(x TEXT)").run();
  await assert.rejects(captureDurableSnapshot({query,notifications,journey:true,quiescent:true}),/validation failed/);
  await db.prepare('DROP TABLE unexpected_schema').run();
  // The exact reviewed comment variant is permitted, but actual trigger changes are not.
  await assert.rejects(captureDurableSnapshot({journey:true,notifications,quiescent:true,query:async sql=>{const rows=await query(sql);return sql.includes('sqlite_schema')?rows.map(r=>r.name==='finance_event_rules'?{...r,sql:r.sql.replace('finance membership','altered membership')}:r):rows}}),/validation failed/);
  fd=openSync(keyFile,'r');await createCloudflareBackup({...cfg,journey:true,directory:join(root,'v6'),keyFd:fd});closeSync(fd);fd=undefined;
  assert.equal(JSON.parse(await readFile(join(root,'v6','metadata.json'),'utf8')).format,notifications?'romantika-durable-v6':'romantika-durable-v7');
  restored=await restoreJourneyArchive({directory:join(root,'v6'),target:targetProxy.env.MEDIA,key:Buffer.alloc(32,170)});
  assert.equal(restored.db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name='notification_inbox'").get().n,notifications?1:0);
  assert.equal(restored.photos,1);assert.equal(restored.bytes,sample.length);
  for(const table of ['profiles','workspaces','workspace_members','finance_accounts','finance_events','finance_goals','finance_contribution_attributions','journey_photos']){
   const original=(await db.prepare('SELECT * FROM '+table+' ORDER BY 1').all()).results;
   assert.deepEqual(restored.db.prepare('SELECT * FROM '+table+' ORDER BY 1').all().map(r=>({...r})),original.map(r=>({...r})));
  }
  assert.equal(restored.db.prepare('SELECT count(*) n FROM auth_sessions').get().n,0);
  assert.equal(restored.db.prepare('SELECT count(*) n FROM auth_allowed_users WHERE enabled=1').get().n,0);
  assert.ok(calls.some(p=>p.includes('/objects/')));assert.equal((await db.prepare('SELECT count(*) n FROM auth_sessions').first()).n,2);
 }finally{if(fd!==undefined)closeSync(fd);restored?.db.close();await targetProxy.dispose();await proxy.dispose();await rm(root,{recursive:true,force:true})}
});
