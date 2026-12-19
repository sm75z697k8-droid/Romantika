// Local only. The database, accounts, media, credentials and targets are disposable.
// No configuration or credentials from the application are used by this exercise.
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {mkdtempSync,readFileSync,realpathSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {S3} from '@aws-sdk/client-s3';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {sanitizeJpeg} from '../../../server/journey/image.mjs';
import {createCloudflareBackup} from '../cloudflare-backup.mjs';
import {withRecoveredOwnerKey} from '../owner-key.mjs';
import {createR2S3ReadTransport} from '../r2-s3-read.mjs';
import {createRehearsalDatabase,restoreJourneyArchive} from '../rehearsal.mjs';

const accountId='a'.repeat(32),databaseId='11111111-1111-1111-1111-111111111111';
const bucketName='local-source',ids=['7'.repeat(64),'8'.repeat(64)];
const photo=id=>'journey/v1/'+id+'.jpg';
const jpeg=Buffer.from(sanitizeJpeg(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/wAALCAAMABABAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAP/Z','base64')).bytes);
const sha256=createHash('sha256').update(jpeg).digest('hex');
const putOptions={customMetadata:{sha256},httpMetadata:{contentType:'image/jpeg',cacheControl:'no-store, private'},sha256};
function seed(db){
 db.exec(`
  INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1);
  INSERT INTO profiles VALUES('owner','Test Owner','en',1,100,101),('partner','Test Partner','ms',1,100,101);
  INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103);
  INSERT INTO workspace_invitations VALUES('space','demo','example','partner@example.test',104,86504,NULL,NULL,NULL);
  UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner';
  INSERT INTO finance_accounts VALUES('acct','space','owner','Sample','wedding','shared',106);
  INSERT INTO finance_events VALUES(1,'opening','space','owner','${'1'.repeat(64)}','opening',5000,NULL,'acct',NULL,107);
  INSERT INTO finance_events VALUES(2,'deposit','space','partner','${'2'.repeat(64)}','contribution',1234,NULL,'acct',NULL,108);
  INSERT INTO finance_contribution_attributions VALUES('deposit','space','partner');
  UPDATE auth_allowed_users SET enabled=0;
 `);
 for(const id of ids){
  db.prepare("INSERT INTO journey_photos VALUES(?,'space','owner',?,'2026-12-12',?,?,?,16,12,'ready',111,'Example',1,NULL,NULL)").run(id,id,photo(id),sha256,jpeg.length);
 }
 db.prepare("INSERT INTO journey_days VALUES('space','2026-12-12','Sample','Test',?,1)").run(ids[0]);
}

test('private operator uses signed S3 pagination and restores an archive after loss of the primary key copy',async t=>{
 const credentials={accessKeyId:randomBytes(16).toString('hex'),secretAccessKey:randomBytes(32).toString('hex')};
 const mf=new Miniflare(convertV4MiniflareOptions({
  host:'127.0.0.1',port:0,cf:false,modules:true,compatibilityDate:'2026-06-01',
  script:'export default {fetch(){return new Response(null,{status:404})}}',
  r2Buckets:{SOURCE:{id:bucketName,s3Credentials:credentials},TARGET:'empty-target'},r2Persist:false
 }));
 t.after(()=>mf.dispose());
 const url=await mf.ready;
 assert.equal(url.hostname,'127.0.0.1');
 const source=await mf.getR2Bucket('SOURCE'),target=await mf.getR2Bucket('TARGET');
 const db=createRehearsalDatabase({finance:true,contributions:true,journey:true,notifications:false});
 t.after(()=>db.close());
 seed(db);
 for(const id of ids)await source.put(photo(id),jpeg,putOptions);

 // Only this test subclass redirects the SDK to Miniflare. The shipped reader
 // never accepts an arbitrary endpoint. Preserve signing, XML and streams.
 const calls=[];
 class LocalS3 extends S3 {
  constructor(config){
   assert.equal(config.endpoint,'https://'+accountId+'.r2.cloudflarestorage.com');
   super({...config,endpoint:url.origin+'/cdn-cgi/local/r2/s3'});
   this.middlewareStack.add((next,context)=>async args=>{
    assert.equal(args.input.Bucket,bucketName);
    calls.push(context.commandName);
    return next(args);
   },{step:'initialize',name:'sampleBucket'});
  }
 }
 const r2S3={S3:LocalS3,...credentials};
 const reader=createR2S3ReadTransport({accountId,bucketName,...r2S3});
 try{
  const first=await reader.list({limit:1});
  assert.equal(first.truncated,true);
  const last=await reader.list({limit:1,cursor:first.cursor});
  assert.equal(last.truncated,false);
  assert.deepEqual([...first.objects,...last.objects].map(v=>v.key),ids.map(photo));
  await source.put(photo(ids[0]),jpeg);
  await assert.rejects(reader.get(photo(ids[0])),/Scoped photo read failed/);
  await source.put(photo(ids[0]),jpeg,putOptions);
 }finally{reader.close()}

 const root=mkdtempSync(join(realpathSync(tmpdir()),'romantika-s3-'));
 const password=Buffer.from(randomBytes(24).toString('hex'));
 t.after(()=>{password.fill(0);rmSync(root,{recursive:true,force:true})});
 const primary=join(root,'primary'),recovery=join(root,'recovery'),directory=join(root,'archive');
 const ownerKey={primary,recovery,password:Buffer.from(password),confirmation:Buffer.from(password)};
 const fetcher=async(url,init)=>{
  assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+accountId+'/d1/database/'+databaseId+'/query');
  assert.equal(init.method,'POST');
  const {sql}=JSON.parse(init.body);
  assert.match(sql,/^SELECT /);
  return Response.json({success:true,result:[{success:true,results:db.prepare(sql).all(),meta:{changed_db:false}}]});
 };
 calls.length=0;
 const stats=await createCloudflareBackup({accountId,databaseId,d1Token:'fixture',bucketName,r2S3,ownerKey,
  fetcher,directory,notifications:false,journey:true,quiescent:true});
 assert.deepEqual(calls,['ListObjectsV2Command','GetObjectCommand','GetObjectCommand','ListObjectsV2Command']);
 assert.deepEqual(stats,{photos:ids.length,bytes:ids.length*jpeg.length});
 assert.deepEqual(readFileSync(join(primary,'archive-v1.wrapped')),readFileSync(join(recovery,'archive-v1.wrapped')));
 rmSync(primary,{recursive:true});
 await withRecoveredOwnerKey(recovery,password,async key=>{
  const {db:restored}=await restoreJourneyArchive({directory,key,target});
  try{
   for(const table of ['profiles','workspace_members','finance_events','finance_contribution_attributions','journey_days','journey_photos']){
    const query='SELECT * FROM '+table+' ORDER BY 1';
    assert.deepEqual(restored.prepare(query).all(),db.prepare(query).all());
   }
   assert.equal(restored.prepare('SELECT balance_sen n FROM finance_account_balances').get().n,6234);
   assert.equal(restored.prepare('SELECT sum(enabled) n FROM auth_allowed_users').get().n,0);
   for(const table of ['auth_sessions','workspace_invitations','auth_activations']){
    assert.equal(restored.prepare('SELECT count(*) n FROM '+table).get().n,0);
   }
   for(const id of ids){
    const stored=await target.get(photo(id));
    assert.equal(stored.customMetadata.sha256,sha256);
    assert.equal(stored.httpMetadata.cacheControl,'no-store, private');
    assert.deepEqual(Buffer.from(await stored.arrayBuffer()),jpeg);
   }
   await assert.rejects(restoreJourneyArchive({directory,key,target}));
  }finally{restored.close()}
 });
 assert.ok(password.every(v=>v===0));
});
