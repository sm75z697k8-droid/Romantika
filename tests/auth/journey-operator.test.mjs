import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHash} from 'node:crypto';
import {Readable} from 'node:stream';
import {mkdtempSync,rmSync,readFileSync,statSync,chmodSync,writeFileSync,symlinkSync,realpathSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createCloudflareBackup} from '../../tools/data-assurance/cloudflare-backup.mjs';
import {withNewOwnerKey,withRecoveredOwnerKey} from '../../tools/data-assurance/owner-key.mjs';
import {createR2S3ReadTransport} from '../../tools/data-assurance/r2-s3-read.mjs';
import {createRehearsalDatabase,restoreSnapshot,restoreJourneyArchive} from '../../tools/data-assurance/rehearsal.mjs';
import {sanitizeJpeg} from '../../server/journey/image.mjs';

const accountId='a'.repeat(32),databaseId='11111111-1111-1111-1111-111111111111',bucketName='test-journey';
const accessKeyId='b'.repeat(32),secretAccessKey='c'.repeat(64);
const id='7'.repeat(64),photo='journey/v1/'+id+'.jpg';
const bytes=Buffer.from(sanitizeJpeg(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/wAALCAAMABABAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAP/Z','base64')).bytes);
const sha256=createHash('sha256').update(bytes).digest('hex');
const credentials={accountId,databaseId,d1Token:'synthetic-d1-only',bucketName,notifications:false,quiescent:true};
const page=()=>({$metadata:{httpStatusCode:200},Name:bucketName,Contents:[{Key:photo,Size:bytes.length}],KeyCount:1,IsTruncated:false});
const image=()=>({$metadata:{httpStatusCode:200},ContentLength:bytes.length,Metadata:{sha256},Body:Readable.from([bytes.subarray(0,21),bytes.subarray(21)])});
const pass=()=>Buffer.from(randomBytes(16).toString('hex'));
const root=()=>mkdtempSync(join(realpathSync(tmpdir()),'romantika-operator-'));
function inputs(path,password){
 return {primary:join(path,'key-a'),recovery:join(path,'key-b'),password:Buffer.from(password),confirmation:Buffer.from(password)};
}
function wiped(b){assert.ok(b.every(x=>x===0))}
function sdk(log){
 return class S3 {
  constructor(config){log.push(config)}
  async listObjectsV2(args,opts){log.push(['list',args,opts]);return page()}
  async getObject(args,opts){log.push(['get',args,opts]);return image()}
  destroy(){log.push('closed')}
 };
}
function database(journey){
 const db=createRehearsalDatabase({finance:true,contributions:true,journey,notifications:false});
 db.exec("INSERT INTO auth_allowed_users VALUES('owner',0);INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101);INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103)");
 if(journey){
  db.prepare("INSERT INTO journey_photos VALUES(?,'space','owner',?,'2026-12-12',?,?,?,16,12,'ready',111,'Example',1,NULL,NULL)").run(id,'8'.repeat(64),photo,sha256,bytes.length);
  db.prepare("INSERT INTO journey_days VALUES('space','2026-12-12','Test','Sample',?,1)").run(id);
 }
 return db;
}
for(const journey of [false,true])test('J5.2 recover an owner-protected '+(journey?'V7 checkpoint with bucket-only reads':'V4 checkpoint without photo access')+' after losing the first key copy',async()=>{
 const dir=root(),pw=pass(),ownerKey=inputs(dir,pw),directory=join(dir,'archive'),db=database(journey);
 const log=[];let queries=0,restored,retained;
 try{
  const fetcher=async(url,init)=>{
   assert.equal(url,'https://api.cloudflare.com/client/v4/accounts/'+accountId+'/d1/database/'+databaseId+'/query');
   assert.equal(init.headers.authorization,'Bearer synthetic-d1-only');assert.equal(init.redirect,'error');
   wiped(ownerKey.password);wiped(ownerKey.confirmation);
   for(const where of [ownerKey.primary,ownerKey.recovery])assert.equal(statSync(join(where,'archive-v1.wrapped')).mode&0o777,0o600);
   const sql=JSON.parse(init.body).sql;assert.match(sql,/^SELECT /);queries++;
   return Response.json({success:true,result:[{success:true,results:db.prepare(sql).all(),meta:{changed_db:false}}]});
  };
  const r2S3=journey?{S3:sdk(log),accessKeyId,secretAccessKey}:undefined;
  const stats=await createCloudflareBackup({...credentials,fetcher,ownerKey,directory,journey,r2S3});
  assert.ok(queries>0);assert.equal(stats.photos,journey?1:0);
  if(journey){
   assert.equal(log[0].endpoint,'https://'+accountId+'.r2.cloudflarestorage.com');
   assert.equal(log[0].region,'auto');assert.equal(log[0].followRegionRedirects,false);assert.equal(log[0].forcePathStyle,true);
   assert.deepEqual(log[0].credentials,{accessKeyId,secretAccessKey});
   assert.deepEqual(log.slice(1,-1).map(v=>v[0]),['list','get','list']);
   for(const [,args,opts] of log.slice(1,-1)){assert.equal(args.Bucket,bucketName);assert.ok(opts.abortSignal instanceof AbortSignal)}
   assert.equal(log[2][1].Key,photo);assert.equal(log.at(-1),'closed');
  }else assert.deepEqual(log,[]);
  const first=readFileSync(join(ownerKey.primary,'archive-v1.wrapped'));
  assert.deepEqual(first,readFileSync(join(ownerKey.recovery,'archive-v1.wrapped')));
  assert.ok(!first.includes(pw));rmSync(ownerKey.primary,{recursive:true});
  const unlock=Buffer.from(pw);
  await withRecoveredOwnerKey(ownerKey.recovery,unlock,async key=>{
   wiped(unlock);retained=key;assert.ok(!first.includes(key));
   if(journey){
    const saved=new Map(),target={
     async list(){return {objects:[...saved.keys()].map(key=>({key})),truncated:false}},
     async put(k,b,o){assert.equal(o.onlyIf.etagDoesNotMatch,'*');saved.set(k,{size:b.length,customMetadata:o.customMetadata,arrayBuffer:async()=>b});return {key:k}},
     async get(k){return saved.get(k)}
    };
    ({db:restored}=await restoreJourneyArchive({directory,key,target}));
    assert.deepEqual(await saved.get(photo).arrayBuffer(),bytes);
   }else restored=restoreSnapshot(JSON.parse(readFileSync(join(directory,'metadata.json'))),key);
   assert.equal(restored.prepare('SELECT count(*) n FROM profiles').get().n,1);
   assert.equal(restored.prepare('SELECT count(*) n FROM auth_sessions').get().n,0);
   assert.equal(restored.prepare('SELECT sum(enabled) n FROM auth_allowed_users').get().n,0);
  });
  wiped(retained);
 }finally{restored?.close();db.close();pw.fill(0);rmSync(dir,{recursive:true,force:true})}
});
test('J5.2 fail closed before source reads for ambiguous credentials, unsafe paths, enabled delivery and password mismatch',async()=>{
 const dir=root(),pw=pass();let n=0;
 try{
  for(const variant of ['keyFd','notifications','r2Token','noScope','samePath','nested','mismatch','short','freeze']){
   const ownerKey=inputs(dir,pw),options={...credentials,ownerKey,directory:join(dir,'archive'),fetcher:()=>n++};
   if(variant==='keyFd')options.keyFd=3;
   if(variant==='notifications')options.notifications=true;
   if(variant==='r2Token')options.r2Token='unscoped';
   if(variant==='noScope')options.journey=true;
   if(variant==='samePath')ownerKey.primary=ownerKey.recovery;
   if(variant==='nested')options.directory=join(ownerKey.primary,'unsafe');
   if(variant==='mismatch')ownerKey.confirmation[0]^=1;
   if(variant==='short'){ownerKey.password=Buffer.from('short');ownerKey.confirmation=Buffer.from('short')}
   if(variant==='freeze')options.quiescent=false;
   await assert.rejects(createCloudflareBackup(options));wiped(ownerKey.password);wiped(ownerKey.confirmation);
  }
  assert.equal(n,0);
 }finally{pw.fill(0);rmSync(dir,{recursive:true,force:true})}
});
test('J5.2 wrong password, altered, public, linked and existing wrappers are refused and keys cleared on errors',async()=>{
 const dir=root(),pw=pass(),keyInput=inputs(dir,pw),folder=keyInput.recovery,file=join(folder,'archive-v1.wrapped');
 let retained,calls=0;
 try{
  await assert.rejects(withNewOwnerKey(keyInput,async k=>{retained=k;throw Error('failure')}),/failure/);
  wiped(retained);
  const original=readFileSync(file);
  const reject=async password=>{
   await assert.rejects(withRecoveredOwnerKey(folder,password,async()=>calls++));wiped(password);
  };
  await reject(pass());
  const tampered=Buffer.from(original);tampered[tampered.length-1]^=1;
  writeFileSync(file,tampered);await reject(Buffer.from(pw));writeFileSync(file,original);
  chmodSync(file,0o644);await reject(Buffer.from(pw));chmodSync(file,0o600);
  await assert.rejects(withNewOwnerKey(inputs(dir,pw),async()=>calls++),/verification failed/);
  assert.deepEqual(readFileSync(file),original);
  unlinkSync(file);symlinkSync(join(keyInput.primary,'archive-v1.wrapped'),file);await reject(Buffer.from(pw));
  assert.equal(calls,0);
 }finally{pw.fill(0);rmSync(dir,{recursive:true,force:true})}
});
test('J5.2 object-only reader refuses wrong buckets, invalid pages, unknown keys, oversize bodies and lost metadata',async()=>{
 const config={accountId,bucketName,accessKeyId,secretAccessKey};
 let ls=page(),object=image(),requested;
 class S3 {
  async listObjectsV2(x){requested=x;return ls}
  async getObject(){if(!object)throw Error(secretAccessKey);return object}
 }
 assert.throws(()=>createR2S3ReadTransport({...config,S3,bucketName:'../bad'}));
 const source=createR2S3ReadTransport({...config,S3});
 ls={...page(),IsTruncated:true,NextContinuationToken:'opaque'};
 assert.equal((await source.list()).cursor,'opaque');
 ls={...page(),Contents:[],KeyCount:0};
 assert.equal((await source.list({cursor:'opaque'})).objects.length,0);assert.equal(requested.ContinuationToken,'opaque');
 for(const change of [{Name:'other'},{KeyCount:0},{IsTruncated:true},{NextContinuationToken:'extra'},{$metadata:{httpStatusCode:302}},{Contents:[{Key:'other',Size:12}]}]){
  ls={...page(),...change};await assert.rejects(source.list());
 }
 await assert.rejects(source.get('../other'));
 for(const change of [{Metadata:{}},{ContentLength:2_000_001},{ContentLength:5},{Body:Readable.from([Buffer.alloc(bytes.length)])}]){
  object={...image(),...change};await assert.rejects(source.get(photo));
 }
 object=null;await assert.rejects(source.get(photo),e=>e.message==='Scoped photo read failed'&&!e.message.includes(secretAccessKey));
});
