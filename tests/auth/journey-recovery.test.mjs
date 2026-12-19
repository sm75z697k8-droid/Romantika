import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,rename} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {getPlatformProxy} from 'wrangler';
import {fileURLToPath} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {createRehearsalDatabase,snapshot,sealJourneyBundle,restoreJourneyBundle,restoreSnapshot,exportJourneyArchive,restoreJourneyArchive} from '../../tools/data-assurance/rehearsal.mjs';
import {sanitizeJpeg} from '../../server/journey/image.mjs';
const raw=Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/wAALCAAMABABAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAP/Z','base64'),bytes=Buffer.from(sanitizeJpeg(raw).bytes);
const id='a'.repeat(64),objectKey='journey/v1/'+id+'.jpg',hash=createHash('sha256').update(bytes).digest('hex');
function fixture(){
 const db=createRehearsalDatabase({finance:true,management:true,contributions:true,notifications:true,journey:true});
 db.exec("INSERT INTO auth_allowed_users VALUES('owner',1);INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101);INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103);INSERT INTO auth_sessions VALUES('session','owner','secret',100,1000,1000,NULL)");
 db.prepare("INSERT INTO journey_photos(id,workspace_id,author_id,request_key,memory_date,object_key,sha256,byte_size,width,height,state,created_at,caption,revision) VALUES(?,?,?,?,?,?,?,?,?,?,'ready',?,?,?)").run(id,'space','owner','b'.repeat(64),'2026-12-12',objectKey,hash,bytes.length,16,12,104,'A memory',1);
 db.prepare("INSERT INTO journey_days VALUES('space','2026-12-12','Our day','A story',?,1)").run(id);
 return db;
}
test('J4 encrypted v6 rehearsal preserves records, bytes and historical metadata without restoring access',()=>{
 const db=fixture(),key=randomBytes(32),objects=new Map([[objectKey,bytes]]);let restored;
 try{
  assert.throws(()=>snapshot(db),/validation failed/); // metadata-only backup is forbidden
  const bundle=sealJourneyBundle(db,objects,key);assert.equal(bundle.format,'romantika-durable-v6');
  assert.ok(!JSON.stringify(bundle).includes('A memory'));
  assert.throws(()=>restoreSnapshot(bundle.metadata,key),/validation failed/);
  restored=restoreJourneyBundle(bundle,key);
  assert.deepEqual(restored.objects.get(objectKey),bytes);
  for(const table of ['journey_photos','journey_days','profiles','workspaces','workspace_members'])assert.deepEqual(restored.db.prepare('SELECT * FROM '+table).all(),db.prepare('SELECT * FROM '+table).all());
  assert.equal(restored.db.prepare('SELECT enabled FROM auth_allowed_users').get().enabled,0);
  assert.equal(restored.db.prepare('SELECT count(*) n FROM auth_sessions').get().n,0);
  assert.equal(restored.db.prepare('PRAGMA foreign_key_check').all().length,0);
  const other=sealJourneyBundle(db,objects,key);
  for(const bad of [{...bundle,media:[]},{...bundle,media:other.media},{...bundle,media:[{...bundle.media[0],ciphertext:'AAAA'}]},{...bundle,metadata:other.metadata}]){
   assert.throws(()=>restoreJourneyBundle(bad,key),/validation failed/);
  }
  assert.throws(()=>restoreJourneyBundle(bundle,randomBytes(32)),/validation failed/);
  assert.throws(()=>sealJourneyBundle(db,new Map(),key),/validation failed/);
  assert.throws(()=>sealJourneyBundle(db,new Map([[objectKey,Buffer.alloc(bytes.length)]]),key),/validation failed/);
  db.prepare("UPDATE journey_photos SET deleted_at=105,revision=2 WHERE id=?").run(id);
  assert.equal(db.prepare("SELECT cover_id FROM journey_days").get().cover_id,null);
  assert.throws(()=>sealJourneyBundle(db,objects,key),/validation failed/);
  db.prepare("UPDATE journey_photos SET purged_at=106 WHERE id=?").run(id);
  assert.throws(()=>sealJourneyBundle(db,objects,key),/validation failed/);
  const removed=restoreJourneyBundle(sealJourneyBundle(db,new Map(),key),key);
  try{assert.equal(removed.objects.size,0);assert.equal(removed.db.prepare('SELECT purged_at FROM journey_photos').get().purged_at,106)}finally{removed.db.close()}
 }finally{restored?.db.close();db.close();key.fill(0)}
});

test('J4.1 encrypted per-photo archive: isolated R2 round trip, incomplete archives, nonempty target and tamper rejection',async()=>{
 const db=fixture(),key=randomBytes(32),root=await mkdtemp(join(tmpdir(),'romantika-journey-archive-'));
 const configPath=fileURLToPath(new URL('./fixtures/journey-d1-r2.json',import.meta.url));
 let sourceProxy,targetProxy,restored;
 try{
  sourceProxy=await getPlatformProxy({configPath,persist:false,remoteBindings:false,envFiles:[]});
  targetProxy=await getPlatformProxy({configPath,persist:false,remoteBindings:false,envFiles:[]});
  const source=sourceProxy.env.MEDIA,target=targetProxy.env.MEDIA,directory=join(root,'archive');
  await source.put(objectKey,bytes);
  await source.put('unexpected-object',bytes);
  await assert.rejects(exportJourneyArchive({db,source,directory,key}),/validation failed/);
  await source.delete('unexpected-object');
  // A write lease makes a recovery snapshot invalid, even if all image bytes exist.
  db.prepare('INSERT INTO journey_mutations VALUES(?,?)').run('c'.repeat(64),200);
  await assert.rejects(exportJourneyArchive({db,source,directory,key}),/validation failed/);
  db.exec('DELETE FROM journey_mutations');
  const exported=await exportJourneyArchive({db,source,directory,key});
  assert.deepEqual(exported,{photos:1,bytes:bytes.length});
  await assert.rejects(exportJourneyArchive({db,source,directory,key}));
  const file=join(directory,id+'.bin'),ciphertext=await readFile(file);
  assert.equal(ciphertext.length,bytes.length+28);assert.ok(!ciphertext.equals(bytes));
  const manifest=await readFile(join(directory,'metadata.json'),'utf8');assert.ok(!manifest.includes('A memory'));
  await rename(file,file+'.missing');
  await assert.rejects(restoreJourneyArchive({directory,target,key}),/validation failed/);
  assert.equal((await target.list()).objects.length,0);
  await rename(file+'.missing',file);
  const tampered=Buffer.from(ciphertext);tampered[tampered.length-1]^=1;await writeFile(file,tampered);
  await assert.rejects(restoreJourneyArchive({directory,target,key}),/validation failed/);
  assert.equal((await target.list()).objects.length,0);
  await writeFile(file,ciphertext);
  await assert.rejects(restoreJourneyArchive({directory,target,key:randomBytes(32)}),/validation failed/);
  await target.put('existing-object',bytes);
  await assert.rejects(restoreJourneyArchive({directory,target,key}),/validation failed/);
  assert.equal((await target.list()).objects.length,1);
  await target.delete('existing-object');
  // Correct bytes without the checksum metadata cannot be served by Journey.
  const lostMetadata={
   list:opts=>target.list(opts),
   put:(k,b,opts)=>target.put(k,b,{...opts,customMetadata:{}}),
   get:k=>target.get(k)
  };
  await assert.rejects(restoreJourneyArchive({directory,target:lostMetadata,key}),/validation failed/);
  assert.equal((await target.list()).objects.length,1);
  await target.delete(objectKey); // isolated known fixture only
  restored=await restoreJourneyArchive({directory,target,key});
  assert.equal(restored.photos,1);assert.equal(restored.bytes,bytes.length);
  const actual=await target.get(objectKey);assert.deepEqual(Buffer.from(await actual.arrayBuffer()),bytes);
  assert.equal(actual.customMetadata.sha256,hash);
  assert.deepEqual(restored.db.prepare('SELECT * FROM journey_photos').all(),db.prepare('SELECT * FROM journey_photos').all());
  assert.deepEqual(restored.db.prepare('SELECT * FROM journey_days').all(),db.prepare('SELECT * FROM journey_days').all());
  assert.equal(restored.db.prepare('SELECT enabled FROM auth_allowed_users').get().enabled,0);
  assert.equal(restored.db.prepare('SELECT count(*) n FROM auth_sessions').get().n,0);
  assert.equal(restored.db.prepare('SELECT lock_id FROM journey_maintenance').get().lock_id,null);
 }finally{restored?.db.close();db.close();key.fill(0);await targetProxy?.dispose();await sourceProxy?.dispose();await rm(root,{recursive:true,force:true})}
});
