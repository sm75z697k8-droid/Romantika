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
    const rows=!notifications&&sql.includes('sqlite_schema')?result.results.map(row=>{
     if(!['auth_activations','auth_password_resets','workspace_invitation_accepted','workspace_owner_created'].includes(row.name))return row;
     let sql=row.sql.replace(/\n +/g,' ').replace(/\n/g,' ');
     if(row.type==='table')sql=sql.replace('( ','(').replace(' )',')');
     return {...row,sql};
    }):result.results;
    return reply({success:true,result:[{success:true,results:rows,meta:{changed_db:false}}]});
   }
   assert.equal(opts.method,'GET');
   if(u.pathname.endsWith('/objects')){const listed=await bucket.list({limit:1000,...(u.searchParams.has('start_after')?{startAfter:u.searchParams.get('start_after')}:{})});const rows=listed.objects.filter(o=>!u.searchParams.has('start_after')||o.key>u.searchParams.get('start_after'));return reply(notifications?{success:true,result:rows,result_info:{is_truncated:listed.truncated,cursor:listed.cursor}}:{success:true,result:rows})}
   const object=await bucket.get(decodeURIComponent(u.pathname.split('/objects/')[1]));return object?new Response(await object.arrayBuffer()):new Response(null,{status:404});
  };
  // Diagnostic restricted to synthetic local databases. Keep the strict production
  // comparison unchanged and identify the exact provider schema difference.
  async function compareSyntheticSchema(journey){
   const expectedDb=createRehearsalDatabase({finance:true,management:true,contributions:true,notifications,journey});
   const sql="SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT IN ('_cf_KV','d1_migrations') AND tbl_name NOT IN ('_cf_KV','d1_migrations') ORDER BY type,name";
   try{
    const expected=expectedDb.prepare(sql).all().map(r=>({...r})),observed=(await db.prepare(sql).all()).results.map(r=>({...r}));
    const byKey=rows=>new Map(rows.map(r=>[r.type+':'+r.name,r]));
    const a=byKey(expected),b=byKey(observed);
    for(const k of new Set([...a.keys(),...b.keys()])){
     if(JSON.stringify(a.get(k))!==JSON.stringify(b.get(k)))console.log('J5.1 SYNTHETIC_SCHEMA_DIFF',JSON.stringify({name:k,expected:a.get(k),observed:b.get(k)}));
    }
   }finally{expectedDb.close()}
  }
  if(notifications)await compareSyntheticSchema(false);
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
  if(notifications)await compareSyntheticSchema(true);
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
