import test from 'node:test';
import assert from 'node:assert/strict';
import {getPlatformProxy} from 'wrangler';
import {fileURLToPath} from 'node:url';
import {readFileSync,readdirSync} from 'node:fs';
import {digest} from '../../server/auth/session.mjs';
import {sanitizeJpeg,readBounded} from '../../server/journey/image.mjs';
import {JOURNEY_LAUNCH_BYTES,createJourneyHandler,createJourneyStore} from '../../server/journey/handler.mjs';
import {acquireMaintenance,releaseMaintenance,beginMutation,endMutation} from '../../server/journey/gate.mjs';
import {sweepJourney} from '../../server/journey/maintenance.mjs';
import {createWorker} from '../../server/worker.mjs';
import {createRehearsalDatabase,snapshot} from '../../tools/data-assurance/rehearsal.mjs';
const staged=new URL('../../server/journey/staged-migrations/013_journey_photos.sql',import.meta.url),stagedJ3=new URL('../../server/journey/staged-migrations/014_journey_editing.sql',import.meta.url),stagedJ4=new URL('../../server/journey/staged-migrations/015_journey_lifecycle.sql',import.meta.url),stagedGate=new URL('../../server/journey/staged-migrations/016_journey_maintenance.sql',import.meta.url);
test('J5.2 launch byte cap is exactly 1 GB',()=>assert.equal(JOURNEY_LAUNCH_BYTES,1000000000));
test('J2 staged schema preserves legacy backup fail-closed protection',()=>{const db=createRehearsalDatabase();try{assert.ok(snapshot(db));db.exec(readFileSync(staged,'utf8'));assert.throws(()=>snapshot(db),/validation failed/)}finally{db.close()}});

// Synthetic 16x12 grayscale JPEG, generated with Pillow and decoded after sanitization, no private photograph.
const sample=Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/wAALCAAMABABAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAP/Z','base64'));
const key=n=>n.toString(16).padStart(64,'0');
const origin='https://romantika.example.test',now=2000000000;
test('J2 validates and strips JPEG metadata, rejects malformed and oversized bodies',async()=>{
 const result=sanitizeJpeg(sample);assert.ok(result);assert.equal(result.width,16);assert.equal(result.height,12);assert.ok(result.bytes.length<sample.length);
 const tagged=new Uint8Array(sample.length+10);tagged.set(sample.subarray(0,2));tagged.set([255,225,0,8,71,80,83,1,2,3],2);tagged.set(sample.subarray(2),12);
 assert.deepEqual(sanitizeJpeg(tagged).bytes,result.bytes);
 assert.equal(sanitizeJpeg(sample.subarray(0,-1)),null);
 assert.equal(sanitizeJpeg(Uint8Array.of(255,216,255,217)),null);
 assert.equal(sanitizeJpeg(Uint8Array.of(60,115,118,103,62)),null);
 const oversized=sample.slice(),sof=oversized.findIndex((v,i)=>v===255&&oversized[i+1]===192);assert.ok(sof>0);oversized[sof+7]=255;oversized[sof+8]=255;
 assert.equal(sanitizeJpeg(oversized),null);
 const trailing=new Uint8Array(sample.length+1);trailing.set(sample);assert.equal(sanitizeJpeg(trailing),null);
 assert.equal(await readBounded(new Request(origin,{method:'POST',body:sample}),10),null);
 assert.equal(await readBounded(new Request(origin,{method:'POST',body:sample,headers:{'content-length':'99999999'}})),null);
 assert.deepEqual(await readBounded(new Request(origin,{method:'POST',body:sample})),sample);
});
test('J2 disabled route is fail-closed even without a bucket or migrated schema',async()=>{
 const worker=createWorker({resolveServices:async()=>({sessions:{authenticate:async()=>{throw Error('should not authenticate disabled Journey')}}})});
 const res=await worker.fetch(new Request(origin+'/api/journey'),{APP_ORIGIN:origin,AUTH_DB:{},JOURNEY_ENABLED:'false',JOURNEY_SCHEMA_READY:'false'});
 assert.equal(res.status,503);assert.equal((await res.json()).error,'journey_not_enabled');assert.match(res.headers.get('cache-control'),/no-store/);
});
test('J2 local D1/R2: shared daily photos, isolation, retries, quota, failed writes and revocation',async()=>{
 const mf=await getPlatformProxy({configPath:fileURLToPath(new URL('./fixtures/journey-d1-r2.json',import.meta.url)),persist:false,remoteBindings:false,envFiles:[]});
 try{
 const db=mf.env.DB,bucket=mf.env.MEDIA;
 const dir=new URL('../../server/migrations/',import.meta.url);
 for(const source of [...readdirSync(dir).filter(x=>x.endsWith('.sql')).sort().map(file=>new URL(file,dir)),staged,stagedJ3,stagedJ4,stagedGate]){
  const statements=[];let buf='',trigger=false;
  for(const line of readFileSync(source,'utf8').split('\n')){
   const l=line.trim();if(!l||l.startsWith('--'))continue;
   if(/^CREATE TRIGGER/i.test(l))trigger=true;
   buf+=line+'\n';
   if(trigger){if(/END;\s*$/i.test(l)&&(/^END;$/i.test(l)||/^CREATE TRIGGER/i.test(l))){statements.push(buf.trim());buf='';trigger=false;}}
   else if(l.endsWith(';')){statements.push(buf.trim());buf='';}
  }
  assert.equal(buf.trim(),'');await db.batch(statements.map(s=>db.prepare(s)));
 }
 const identities=new Map([[key(1),'owner'],[key(2),'partner'],[key(3),'outsider'],[key(4),'unjoined']]);
 await db.batch([
  db.prepare("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1),('outsider',1),('unjoined',1)"),
  db.prepare("INSERT INTO profiles VALUES('owner','Synthetic Owner','en',3,100,101),('partner','Synthetic Partner','ms',3,100,101),('outsider','Other workspace','en',3,100,101),('unjoined','Unjoined','en',1,100,101)"),
  db.prepare("INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103),('other-space','outsider',NULL,NULL,102,103)"),
  db.prepare("INSERT INTO workspace_members(user_id,workspace_id,role,joined_at) VALUES('partner','space','partner',104)"),
  ...await Promise.all([...identities].map(async([cookie,subject])=>db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').bind(await digest(cookie),subject,'synthetic-only',now-1,now+100,now+100)))
 ]);
 const sessions={authenticate:async id=>identities.has(id)?{subject:identities.get(id)}:null};
 const store=createJourneyStore(db,{maxPhotos:4,quota:5000});
 const handler=(b=bucket)=>createJourneyHandler({enabled:true,origin,sessions,store,bucket:b,now:()=>now});
 const call=(path,who=1,opts={})=>handler()(new Request(origin+path,{...opts,headers:{...(who?{cookie:'__Host-romantika_session='+key(who)}:{}),...opts.headers}}));
 const uploadReq=(who,n,date='2026-12-12',body=sample,extra={})=>new Request(origin+'/api/journey?date='+date,{method:'POST',body,headers:{cookie:'__Host-romantika_session='+key(who),origin,'content-type':'image/jpeg','x-journey-request':key(n),...extra}});
 const upload=(who,n,date,body,extra)=>handler()(uploadReq(who,n,date,body,extra));
 assert.equal((await call('/api/journey',0)).status,401);
 assert.equal((await call('/api/journey',4)).status,403);
 assert.equal((await upload(1,10,'2026-02-30')).status,400);
 assert.equal((await upload(1,10,'2099-01-01')).status,400);
 assert.equal((await upload(1,10,undefined,undefined,{origin:'https://evil.test'})).status,403);
 assert.equal((await upload(1,10,undefined,undefined,{'content-type':'image/png'})).status,415);
 assert.equal((await upload(1,10,undefined,Uint8Array.of(1,2,3))).status,422);
 const first=await upload(1,10);assert.equal(first.status,201,await first.clone().text());const a=await first.json();
 const replay=await upload(1,10);assert.equal(replay.status,200);assert.deepEqual(await replay.json(),a);
 assert.equal((await upload(1,10,'2026-12-11')).status,409);
 const second=await upload(2,10);assert.equal(second.status,201,await second.clone().text());const b=await second.json();assert.notEqual(a.id,b.id);
 for(const who of [1,2]){
  const response=await call('/api/journey',who);assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control'),/no-store/);
  const list=await response.json();assert.equal(list.photos.length,2);assert.ok(list.photos.every(p=>p.date==='2026-12-12'));assert.deepEqual(new Set(list.photos.map(p=>p.author)),new Set(['Synthetic Owner','Synthetic Partner']));
  assert.ok(list.photos.every(p=>!('object_key' in p)&&!('sha256' in p)));
  const file=await call('/api/journey/photo/'+a.id,who);assert.equal(file.status,200);assert.equal(file.headers.get('content-type'),'image/jpeg');assert.match(file.headers.get('cache-control'),/no-store/);assert.deepEqual(new Uint8Array(await file.arrayBuffer()),sanitizeJpeg(sample).bytes);
 }
 assert.equal((await call('/api/journey/photo/'+a.id,3)).status,404);
 assert.equal((await (await call('/api/journey',3)).json()).photos.length,0);
 const failingBucket={head:async()=>null,put:async()=>{throw Error('synthetic interrupted write')}};
 const failed=await handler(failingBucket)(uploadReq(1,11));assert.equal(failed.status,503);
 assert.equal((await db.prepare("SELECT count(*) n FROM journey_photos WHERE state='pending'").first()).n,1);
 assert.equal((await (await call('/api/journey')).json()).photos.length,2);
 const recovered=await upload(1,11);assert.equal(recovered.status,201,await recovered.clone().text());
 const concurrent=await Promise.all([upload(2,12),upload(2,12)]);assert.ok(concurrent.every(r=>[200,201].includes(r.status)),JSON.stringify(concurrent.map(r=>r.status)));const ids=await Promise.all(concurrent.map(r=>r.json()));assert.equal(ids[0].id,ids[1].id);
 assert.equal((await upload(2,13)).status,409);
 assert.equal((await db.prepare('SELECT count(*) n FROM journey_photos').first()).n,4);
 assert.equal((await bucket.list()).objects.length,4);
 assert.equal((await call('/api/journey?after=bad')).status,400);
 const firstPage=(await (await call('/api/journey')).json()).photos;const cursor=firstPage[1].date+':'+firstPage[1].id;const remaining=await (await call('/api/journey?after='+encodeURIComponent(cursor))).json();assert.deepEqual(remaining.photos.map(p=>p.id),firstPage.slice(2).map(p=>p.id));
 const patch=(who,body,extra={})=>call('/api/journey',who,{method:'PATCH',body:JSON.stringify(body),headers:{origin,'content-type':'application/json',...extra}});
 const day={action:'day',date:'2026-12-12',title:'Our day',note:'Together',coverId:b.id,expectedRevision:0};
 assert.equal((await patch(3,day)).status,409);
 assert.equal((await patch(1,{...day,coverId:key(999)})).status,409);
 assert.equal((await patch(1,day,{origin:'https://evil.test'})).status,403);
 const saves=await Promise.all([patch(1,day),patch(2,{...day,title:'Partner day'})]);
 assert.deepEqual(saves.map(r=>r.status).sort(),[200,409]);
 assert.equal((await patch(2,{...day,expectedRevision:1,title:'Shared day'})).status,200);
 const caption={action:'caption',id:a.id,caption:'My photo',expectedRevision:0};
 assert.equal((await patch(2,caption)).status,409);
 assert.equal((await patch(1,caption)).status,200);
 assert.equal((await patch(1,caption)).status,409);
 assert.equal((await patch(1,{...caption,expectedRevision:1,caption:'x'.repeat(501)})).status,400);
 for(const who of [1,2]){
  const items=(await (await call('/api/journey',who)).json()).photos;
  assert.ok(items.every(p=>p.title==='Shared day'&&p.dayRevision===2&&p.coverId===b.id));
  const p=items.find(p=>p.id===a.id);assert.equal(p.caption,'My photo');assert.equal(p.revision,1);assert.equal(p.canEdit,who===1?1:0);
 }
 // J4: move a cover across dates, remove a photo, and deny stale/foreign writes.
 const move={action:'move',id:b.id,date:'2026-12-11',expectedRevision:0};
 assert.equal((await patch(1,move)).status,409);
 assert.equal((await patch(3,move)).status,409);
 assert.equal((await patch(2,{...move,date:'2026-02-30'})).status,400);
 assert.equal((await patch(2,move)).status,200);
 assert.equal((await patch(2,move)).status,409);
 const afterMove=(await (await call('/api/journey')).json()).photos;
 assert.equal(afterMove.find(p=>p.id===b.id).date,'2026-12-11');
 assert.ok(afterMove.filter(p=>p.date==='2026-12-12').every(p=>p.coverId===null&&p.dayRevision===3));
 assert.equal((await patch(1,{...day,expectedRevision:2})).status,409);
 assert.equal((await patch(1,{...day,expectedRevision:3})).status,409);
 const remove={action:'delete',id:a.id,expectedRevision:1};
 // A previous client cannot retire anyone's photo, even with a fresh revision.
 for(const who of [1,2]){
  const rejected=await patch(who,remove);
  assert.equal(rejected.status,403);
  assert.equal((await rejected.json()).error,'photo_deletion_disabled');
  assert.equal((await call('/api/journey/photo/'+a.id,who)).status,200);
 }
 assert.equal((await patch(1,{...remove,expectedRevision:0})).status,403);
 assert.equal((await call('/api/journey',1,{method:'DELETE'})).status,405);
 const intact=await db.prepare('SELECT revision,deleted_at,purged_at FROM journey_photos WHERE id=?').bind(a.id).first();
 assert.equal(intact.revision,1);assert.equal(intact.deleted_at,null);assert.equal(intact.purged_at,null);
 // Seed an already retired historical row only in the synthetic database.
 // Continue exercising legacy cleanup, cover and retry protections.
 await db.prepare('UPDATE journey_photos SET deleted_at=?,revision=revision+1 WHERE id=?').bind(now,a.id).run();
 for(const who of [1,2]){
  assert.equal((await call('/api/journey/photo/'+a.id,who)).status,404);
  assert.ok(!(await (await call('/api/journey',who)).json()).photos.some(p=>p.id===a.id));
 }
 assert.equal((await upload(1,10)).status,409); // no resurrection
 const removed=await db.prepare('SELECT * FROM journey_photos WHERE id=?').bind(a.id).first();
 assert.equal(removed.deleted_at,now);assert.equal(removed.purged_at,null);assert.ok(await bucket.head(removed.object_key));
 await assert.rejects(sweepJourney({db,bucket,now}));
 const active=await beginMutation(db,now);assert.ok(active);
 assert.equal(await acquireMaintenance(db),null);
 await assert.rejects(sweepJourney({db,bucket,now,quiescent:true}),/in progress/);
 await endMutation(db,active);
 const lock=await acquireMaintenance(db);assert.ok(lock);
 assert.equal(await beginMutation(db,now),null);
 assert.equal(await acquireMaintenance(db),null);
 assert.equal((await upload(1,99)).status,503);
 assert.equal((await patch(1,{action:'caption',id:b.id,caption:'blocked',expectedRevision:1})).status,503);
 assert.equal((await call('/api/journey')).status,200);
 await assert.rejects(releaseMaintenance(db,key(999)));
 await releaseMaintenance(db,lock);
 const race=await Promise.all([beginMutation(db,now),acquireMaintenance(db)]);
 assert.equal(race.filter(Boolean).length,1);
 if(race[0])await endMutation(db,race[0]);else await releaseMaintenance(db,race[1]);
 const pendingId=key(777),pendingKey='journey/v1/'+pendingId+'.jpg';
 await db.prepare("INSERT INTO journey_photos(id,workspace_id,author_id,request_key,memory_date,object_key,sha256,byte_size,width,height,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,'pending',?)").bind(pendingId,'space','owner',key(778),'2026-12-12',pendingKey,removed.sha256,removed.byte_size,removed.width,removed.height,now-90000).run();
 await bucket.put(pendingKey,sanitizeJpeg(sample).bytes);
 const broken=await sweepJourney({db,bucket:{delete:async()=>{throw Error('failure')},head:async()=>null},now,quiescent:true});
 assert.deepEqual(broken,{selected:2,purged:0,failed:2});
 const swept=await sweepJourney({db,bucket,now,quiescent:true});assert.deepEqual(swept,{selected:2,purged:2,failed:0});
 assert.equal(await bucket.head(removed.object_key),null);assert.equal(await bucket.head(pendingKey),null);
 assert.equal((await bucket.list()).objects.length,3);
 assert.equal((await db.prepare('SELECT purged_at FROM journey_photos WHERE id=?').bind(pendingId).first()).purged_at,now);
 assert.deepEqual(await sweepJourney({db,bucket,now,quiescent:true}),{selected:0,purged:0,failed:0});
 await db.prepare("UPDATE auth_sessions SET revoked_at=1 WHERE subject='partner'").run();
 assert.equal((await patch(2,{...day,expectedRevision:2})).status,403);
 assert.equal((await call('/api/journey',2)).status,403);assert.equal((await call('/api/journey/photo/'+a.id,2)).status,403);
 assert.equal((await upload(2,14)).status,403);
 // A byte limit (independent of the record count) counts a pending reservation
 // and allows idempotent completion without reserving more bytes.
 const capStore=createJourneyStore(db,{quota:sanitizeJpeg(sample).bytes.length,maxPhotos:100});
 const limited=b=>createJourneyHandler({enabled:true,origin,sessions,store:capStore,bucket:b,now:()=>now});
 assert.equal((await limited(failingBucket)(uploadReq(3,900))).status,503);
 assert.equal((await limited(bucket)(uploadReq(3,901))).status,409);
 assert.equal((await limited(bucket)(uploadReq(3,900))).status,201);
 assert.equal((await limited(bucket)(uploadReq(3,900))).status,200);
 assert.equal((await limited(bucket)(uploadReq(3,902))).status,409);
 assert.equal((await db.prepare('PRAGMA foreign_key_check').all()).results.length,0);
 }finally{await mf.dispose()}
});
