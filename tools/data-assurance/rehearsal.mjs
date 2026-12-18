// Offline, synthetic-only rehearsal. Never imported by the Worker or browser.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,constants as fsFlags} from 'node:fs';
import {mkdir,open,readdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createCipheriv,createDecipheriv,randomBytes,createHash} from 'node:crypto';
import {sanitizeJpeg} from '../../server/journey/image.mjs';
const JOURNEY_CORE_VERSION='romantika-durable-v7',JOURNEY_VERSION='romantika-durable-v6',JOURNEY_LIMIT=32*1024*1024,JOURNEY_METADATA_LIMIT=128*1024*1024,ARCHIVE_MEDIA_LIMIT=5000000000;
const STAGED=new URL('../../server/journey/staged-migrations/',import.meta.url),JOURNEY_MIGRATIONS=['013_journey_photos.sql','014_journey_editing.sql','015_journey_lifecycle.sql','016_journey_maintenance.sql'];
const VERSION='romantika-durable-v1',FINANCE_VERSION='romantika-durable-v2',MANAGEMENT_VERSION='romantika-durable-v3',CONTRIBUTION_VERSION='romantika-durable-v4',NOTIFICATION_VERSION='romantika-durable-v5',LIMIT=1024*1024;
const DIR=new URL('../../server/migrations/',import.meta.url);
const MIGRATIONS=['001_auth_sessions.sql','002_profiles.sql','003_workspaces.sql','004_invitations.sql','005_password_recovery.sql','006_account_activation.sql','007_invitation_progress.sql','008_finance.sql','009_finance_management.sql','010_finance_contributions.sql','011_notifications.sql','012_push.sql'];
const COLUMNS={
 auth_allowed_users:['subject','enabled'],
 profiles:['user_id','display_name','locale','onboarding_step','created_at','updated_at'],
 workspaces:['id','owner_id','anniversary','wedding_date','created_at','updated_at'],
 workspace_members:['user_id','workspace_id','role','joined_at'],
 auth_sessions:['session_hash','subject','encrypted_credentials','created_at','expires_at','idle_expires_at','revoked_at'],
 auth_rate_limits:['bucket','attempts','expires_at'],
 workspace_invitations:['workspace_id','invitation_id','token_hash','recipient_email','created_at','expires_at','revoked_at','accepted_at','accepted_by'],
 auth_password_resets:['subject','claim','started_at','cutoff','pending'],
 auth_activations:['handle_hash','subject','invitation_id','recipient_email','encrypted_credentials','created_at','expires_at','state'],
 invitation_email_progress:['invitation_id','attempt_id','attempted_at','state']
};
const FINANCE_COLUMNS={finance_accounts:['id','workspace_id','created_by','label','purpose','visibility','created_at'],finance_events:['event_seq','id','workspace_id','actor_id','request_key','kind','amount_sen','source_id','destination_id','related_id','created_at'],finance_goals:['workspace_id','revision','actor_id','target_sen','created_at']};
const MANAGEMENT_COLUMNS={finance_account_changes:['change_seq','request_key','workspace_id','account_id','actor_id','revision','action','label','archived','before_sen','after_sen','keep_target','goal_revision','event_watermark','reverse_id','opening_id','created_at']};
const CONTRIBUTION_COLUMNS={finance_contribution_attributions:['event_id','workspace_id','contributor_id']};
const NOTIFICATION_COLUMNS={notification_preferences:['workspace_id','recipient_id','joined_at','revision','contributions','corrections','show_amounts','badge','contribution_after','correction_after'],notification_inbox:['workspace_id','recipient_id','joined_at','event_id','read_at']};
const PUSH_COLUMNS={push_devices:['id','endpoint_hash','workspace_id','recipient_id','joined_at','session_hash','browser_hash','sealed_subscription','created_at','expires_at','after_seq','revoked_at'],push_deliveries:['workspace_id','recipient_id','joined_at','event_id','device_id','state','attempts','next_at','lease','lease_until']};
const JOURNEY_COLUMNS={journey_photos:['id','workspace_id','author_id','request_key','memory_date','object_key','sha256','byte_size','width','height','state','created_at','caption','revision','deleted_at','purged_at'],journey_days:['workspace_id','memory_date','title','note','cover_id','revision']};
const JOURNEY_EPHEMERAL={journey_maintenance:['singleton','lock_id'],journey_mutations:['id','created_at']};
const journeyDatabases=new WeakSet();
const DURABLE=['auth_allowed_users','profiles','workspaces','workspace_members'];
const EPHEMERAL=Object.keys(COLUMNS).filter(t=>!DURABLE.includes(t));
const financeDatabases=new WeakSet(),managementDatabases=new WeakSet(),contributionDatabases=new WeakSet(),notificationDatabases=new WeakSet();
const isJourneyFormat=f=>f===JOURNEY_VERSION||f===JOURNEY_CORE_VERSION;
const formatOf=db=>journeyDatabases.has(db)?(notificationDatabases.has(db)?JOURNEY_VERSION:JOURNEY_CORE_VERSION):notificationDatabases.has(db)?NOTIFICATION_VERSION:contributionDatabases.has(db)?CONTRIBUTION_VERSION:managementDatabases.has(db)?MANAGEMENT_VERSION:financeDatabases.has(db)?FINANCE_VERSION:VERSION;
const columnsOf=format=>format===JOURNEY_CORE_VERSION?{...columnsOf(CONTRIBUTION_VERSION),...JOURNEY_COLUMNS,...JOURNEY_EPHEMERAL}:format===JOURNEY_VERSION?{...columnsOf(NOTIFICATION_VERSION),...JOURNEY_COLUMNS,...JOURNEY_EPHEMERAL}:format===NOTIFICATION_VERSION?{...COLUMNS,...FINANCE_COLUMNS,...MANAGEMENT_COLUMNS,...CONTRIBUTION_COLUMNS,...NOTIFICATION_COLUMNS,...PUSH_COLUMNS}:format===CONTRIBUTION_VERSION?{...COLUMNS,...FINANCE_COLUMNS,...MANAGEMENT_COLUMNS,...CONTRIBUTION_COLUMNS}:format===MANAGEMENT_VERSION?{...COLUMNS,...FINANCE_COLUMNS,...MANAGEMENT_COLUMNS}:format===FINANCE_VERSION?{...COLUMNS,...FINANCE_COLUMNS}:COLUMNS;
const durableOf=format=>format===JOURNEY_CORE_VERSION?[...durableOf(CONTRIBUTION_VERSION),...Object.keys(JOURNEY_COLUMNS)]:format===JOURNEY_VERSION?[...durableOf(NOTIFICATION_VERSION),...Object.keys(JOURNEY_COLUMNS)]:format===NOTIFICATION_VERSION?[...DURABLE,...Object.keys(FINANCE_COLUMNS),...Object.keys(MANAGEMENT_COLUMNS),...Object.keys(CONTRIBUTION_COLUMNS),...Object.keys(NOTIFICATION_COLUMNS)]:format===CONTRIBUTION_VERSION?[...DURABLE,...Object.keys(FINANCE_COLUMNS),...Object.keys(MANAGEMENT_COLUMNS),...Object.keys(CONTRIBUTION_COLUMNS)]:format===MANAGEMENT_VERSION?[...DURABLE,...Object.keys(FINANCE_COLUMNS),...Object.keys(MANAGEMENT_COLUMNS)]:format===FINANCE_VERSION?[...DURABLE,...Object.keys(FINANCE_COLUMNS)]:DURABLE;
const ORDER={journey_photos:'id',journey_days:'workspace_id,memory_date',notification_preferences:'workspace_id,recipient_id,joined_at',notification_inbox:'workspace_id,recipient_id,joined_at,event_id',finance_contribution_attributions:'event_id',finance_account_changes:'change_seq',finance_accounts:'id',finance_events:'event_seq',finance_goals:'workspace_id,revision',auth_allowed_users:'subject',profiles:'user_id',workspaces:'id',workspace_members:'user_id'};
const identical=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=()=>{throw new Error('Backup or restore validation failed');};
const rehearsalDatabases=new WeakSet();
const schemas=new WeakMap();
const schemaSignature=db=>JSON.stringify(db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name").all());
function memoryOnly(db){
 const list=db.prepare('PRAGMA database_list').all();
 if(!rehearsalDatabases.has(db)||!list.some(r=>r.name==='main'&&r.file==='')||list.some(r=>!['main','temp'].includes(r.name)||r.file!==''))fail();
 if(db.prepare('SELECT count(*) AS n FROM sqlite_temp_schema').get().n!==0)fail();
}
function schema(db){
 memoryOnly(db);
 if(schemas.get(db)!==schemaSignature(db))fail();
 const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);
 const columns=columnsOf(formatOf(db));
 if(!identical(tables,Object.keys(columns).sort()))fail();
 for(const [t,cols] of Object.entries(columns)){
  if(!identical(db.prepare('PRAGMA table_info('+t+')').all().map(r=>r.name),cols))fail();
 }
 if(db.prepare('PRAGMA foreign_keys').get().foreign_keys!==1)fail();
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)fail();
}
export function createRehearsalDatabase({finance=false,management=finance,contributions=false,notifications=false,journey=false}={}){
 if(contributions&&(!finance||!management)||notifications&&!contributions||journey&&!contributions)fail();
 const files=readdirSync(DIR).filter(x=>x.endsWith('.sql')).sort();
 if(!identical(files,MIGRATIONS))fail(); // new migrations must receive an explicit backup review
 const db=new DatabaseSync(':memory:');
 rehearsalDatabases.add(db);
 try{db.exec('PRAGMA foreign_keys=ON');for(const f of files){if((f==='008_finance.sql'&&!finance)||(f==='009_finance_management.sql'&&!management)||(f==='010_finance_contributions.sql'&&!contributions)||(['011_notifications.sql','012_push.sql'].includes(f)&&!notifications))continue;db.exec(readFileSync(new URL(f,DIR),'utf8'));}if(finance)financeDatabases.add(db);if(management)managementDatabases.add(db);if(contributions)contributionDatabases.add(db);if(notifications)notificationDatabases.add(db);if(journey){if(!identical(readdirSync(STAGED).filter(f=>f.endsWith('.sql')).sort(),JOURNEY_MIGRATIONS))fail();for(const f of JOURNEY_MIGRATIONS)db.exec(readFileSync(new URL(f,STAGED),'utf8'));journeyDatabases.add(db);}schemas.set(db,schemaSignature(db));schema(db);return db;}catch(e){db.close();throw e;}
}
function validateRelationships(db){
 // Onboarding is server-derived from membership; reject a partially omitted couple.
 if(db.prepare("SELECT count(*) AS n FROM profiles p LEFT JOIN workspace_members m ON m.user_id=p.user_id WHERE p.onboarding_step<>CASE WHEN m.user_id IS NULL THEN 1 WHEN EXISTS (SELECT 1 FROM workspace_members x WHERE x.workspace_id=m.workspace_id AND x.role='partner') THEN 3 ELSE 2 END").get().n)fail();
 if(db.prepare('SELECT count(*) AS n FROM workspaces').get().n>1)fail();
 if(db.prepare("SELECT count(*) AS n FROM workspaces w WHERE NOT EXISTS (SELECT 1 FROM workspace_members m WHERE m.workspace_id=w.id AND m.user_id=w.owner_id AND m.role='owner')").get().n)fail();
 if(db.prepare("SELECT count(*) AS n FROM workspace_members m JOIN workspaces w ON w.id=m.workspace_id WHERE (m.role='owner' AND m.user_id<>w.owner_id) OR (m.role='partner' AND m.user_id=w.owner_id)").get().n)fail();
}
export function snapshot(db){if(journeyDatabases.has(db))fail();return durableSnapshot(db);}
function durableSnapshot(db){
 schema(db);validateRelationships(db);if(journeyDatabases.has(db))validateJourney(db);
 const format=formatOf(db),columns=columnsOf(format),data={};
 for(const t of durableOf(format)){
  // Retain subject references only. Never restore an approval decision from a backup.
  const cols=t==='auth_allowed_users'?['subject']:columns[t];
  data[t]=db.prepare('SELECT '+cols.join(',')+' FROM '+t+' ORDER BY '+ORDER[t]).all().map(r=>({...r}));
 }
 return {format,data};
}
function keyCheck(key){if(!Buffer.isBuffer(key)||key.length!==32)fail();}
export function sealSnapshot(payload,key){
 keyCheck(key);
 if(![VERSION,FINANCE_VERSION,MANAGEMENT_VERSION,CONTRIBUTION_VERSION,NOTIFICATION_VERSION,JOURNEY_VERSION,JOURNEY_CORE_VERSION].includes(payload?.format))fail();
 const plain=Buffer.from(JSON.stringify(payload),'utf8');if(plain.length>(isJourneyFormat(payload.format)?JOURNEY_METADATA_LIMIT:LIMIT))fail();
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from(payload.format));
 const encrypted=Buffer.concat([cipher.update(plain),cipher.final()]);
 return {format:payload.format,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:encrypted.toString('base64')};
}
function decode(s,max){
 if(typeof s!=='string'||s.length>Math.ceil(max/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))fail();
 const b=Buffer.from(s,'base64');if(b.length>max||b.toString('base64')!==s)fail();return b;
}
export function openSnapshot(envelope,key){
 try{
  keyCheck(key);
  if(!envelope||!identical(Object.keys(envelope).sort(),['ciphertext','format','iv','tag'])||![VERSION,FINANCE_VERSION,MANAGEMENT_VERSION,CONTRIBUTION_VERSION,NOTIFICATION_VERSION,JOURNEY_VERSION,JOURNEY_CORE_VERSION].includes(envelope.format))fail();
  const iv=decode(envelope.iv,12),tag=decode(envelope.tag,16),ciphertext=decode(envelope.ciphertext,isJourneyFormat(envelope.format)?JOURNEY_METADATA_LIMIT:LIMIT);
  if(iv.length!==12||tag.length!==16)fail();
  const d=createDecipheriv('aes-256-gcm',key,iv);d.setAAD(Buffer.from(envelope.format));d.setAuthTag(tag);
  const plain=Buffer.concat([d.update(ciphertext),d.final()]);
  const payload=JSON.parse(plain.toString('utf8'));
  const format=envelope.format,columns=columnsOf(format),durable=durableOf(format);
  if(!payload||payload.format!==format||!identical(Object.keys(payload).sort(),['data','format'])||!payload.data||!identical(Object.keys(payload.data).sort(),[...durable].sort()))fail();
  for(const t of durable){
   const rows=payload.data[t],cols=t==='auth_allowed_users'?['subject']:columns[t];
   if(!Array.isArray(rows)||rows.length>(isJourneyFormat(format)&&['journey_photos','journey_days'].includes(t)?20000:10000))fail();
   for(const row of rows){
    if(!row||!identical(Object.keys(row).sort(),[...cols].sort()))fail();
    for(const col of cols){
     const v=row[col];
     if(['byte_size','width','height'].includes(col)){if(!Number.isSafeInteger(v)||v<1)fail();}
     else if(['deleted_at','purged_at'].includes(col)){if(v!==null&&(!Number.isSafeInteger(v)||v<0))fail();}
     else if(col==='cover_id'){if(v!==null&&(typeof v!=='string'||!/^[a-f0-9]{64}$/.test(v)))fail();}
     else if(['caption','title','note'].includes(col)){if(typeof v!=='string'||v.includes('\u0000')||Array.from(v).length>({caption:500,title:100,note:2000}[col]))fail();}
     else if(['created_at','updated_at','joined_at','onboarding_step','event_seq','revision','amount_sen','change_seq','archived','before_sen','after_sen','keep_target','goal_revision','event_watermark','contributions','corrections','show_amounts','badge','contribution_after','correction_after'].includes(col)){if(!Number.isSafeInteger(v)||v<0)fail();}
     else if(col==='read_at'){if(v!==null&&(!Number.isSafeInteger(v)||v<0))fail();}
     else if(col==='target_sen'){if(v!==null&&(!Number.isSafeInteger(v)||v<1||v>1000000000000))fail();}
     else if(v===null&&['anniversary','wedding_date','source_id','destination_id','related_id'].includes(col))continue;
     else if(typeof v!=='string'||!v.length||v.length>1024)fail();
    }
   }
  }
  return payload;
 }catch{fail();}
}
export function restoreSnapshot(envelope,key){return restoreDurable(envelope,key,false);}
function restoreDurable(envelope,key,withJourney){
 // No target path, D1 binding, network transport or production credential can be supplied.
 const payload=openSnapshot(envelope,key),journey=isJourneyFormat(payload.format);if(journey!==withJourney)fail();const finance=payload.format!==VERSION,notifications=payload.format===NOTIFICATION_VERSION||payload.format===JOURNEY_VERSION,contributions=payload.format===CONTRIBUTION_VERSION||notifications||journey,management=payload.format===MANAGEMENT_VERSION||contributions,db=createRehearsalDatabase({finance,management,contributions,notifications,journey}),data=payload.data,columns=columnsOf(payload.format),durable=durableOf(payload.format);
 try{
  db.exec('BEGIN IMMEDIATE');
  for(const r of data.auth_allowed_users)db.prepare('INSERT INTO auth_allowed_users(subject,enabled) VALUES(?,0)').run(r.subject);
  const insert=(t,r)=>db.prepare('INSERT INTO '+t+'('+columns[t].join(',')+') VALUES('+columns[t].map(()=>'?').join(',')+')').run(...columns[t].map(c=>r[c]));
  for(const r of data.profiles)insert('profiles',r);
  for(const r of data.workspaces)insert('workspaces',r);
  for(const r of data.workspace_members){
   // Owner rows already exist from the production trigger. Check identity before preserving joined_at.
   if(r.role==='owner'){
    const result=db.prepare("UPDATE workspace_members SET joined_at=? WHERE user_id=? AND workspace_id=? AND role='owner'").run(r.joined_at,r.user_id,r.workspace_id);
    if(Number(result.changes)!==1)fail();
   }else insert('workspace_members',r);
  }
  for(const r of data.profiles)db.prepare('UPDATE profiles SET onboarding_step=?,updated_at=? WHERE user_id=?').run(r.onboarding_step,r.updated_at,r.user_id);
  if(finance){
   // Only this isolated in-memory transaction temporarily authorizes historical
   // members to replay the original constraints. No session is created.
   db.exec("UPDATE auth_allowed_users SET enabled=1 WHERE subject IN (SELECT user_id FROM workspace_members)");
   for(const r of data.finance_accounts)insert('finance_accounts',r);
   const events=[...data.finance_events].sort((a,b)=>a.event_seq-b.event_seq);
   if(management){
    let i=0;const generated=new Set();
    const until=watermark=>{while(i<events.length&&events[i].event_seq<=watermark){const e=events[i++];if(!generated.has(e.id))insert('finance_events',e);}};
    for(const c of [...data.finance_account_changes].sort((a,b)=>a.change_seq-b.change_seq)){until(c.event_watermark);insert('finance_account_changes',c);generated.add(c.reverse_id);generated.add(c.opening_id);}
    until(Number.MAX_SAFE_INTEGER);
   }else for(const r of events)insert('finance_events',r);
   for(const r of [...data.finance_goals].sort((a,b)=>a.revision-b.revision))insert('finance_goals',r);
   if(contributions)for(const r of data.finance_contribution_attributions)insert('finance_contribution_attributions',r);
   if(notifications){
    for(const r of data.notification_preferences)insert('notification_preferences',r);
    // Historical inbox items may predate the current preference watermark or
    // already be read. Restore only in memory after independent relationship
    // validation; reinstate the exact live insert trigger before snapshot.
    const guard=db.prepare("SELECT sql FROM sqlite_schema WHERE type='trigger' AND name='notification_inbox_guard'").get().sql;
    db.exec('DROP TRIGGER notification_inbox_guard');
    for(const r of data.notification_inbox){
     if(!db.prepare("SELECT 1 FROM notification_eligible_events e JOIN workspace_members m ON m.workspace_id=e.workspace_id AND m.user_id=? AND m.joined_at=? JOIN workspace_members sender ON sender.workspace_id=e.workspace_id AND sender.user_id=e.sender_id AND sender.joined_at<=e.created_at WHERE e.workspace_id=? AND e.event_id=? AND e.sender_id<>m.user_id AND e.created_at>=m.joined_at AND (? IS NULL OR ?>=e.created_at)").get(r.recipient_id,r.joined_at,r.workspace_id,r.event_id,r.read_at,r.read_at))fail();
     insert('notification_inbox',r);
    }
    db.exec(guard);
   }
   db.exec('UPDATE auth_allowed_users SET enabled=0');
  }
  if(journey){for(const r of data.journey_photos)insert('journey_photos',r);for(const r of data.journey_days)insert('journey_days',r);}
  const restored=durableSnapshot(db);
  // Round-trip checks ensure missing/duplicate rows or trigger side effects cannot be overlooked.
  for(const t of durable){
   const cols=t==='auth_allowed_users'?['subject']:columns[t];
   const normalized=data[t].map(r=>Object.fromEntries(cols.map(c=>[c,r[c]]))).sort((a,b)=>{for(const k of ORDER[t].split(',')){if(a[k]<b[k])return -1;if(a[k]>b[k])return 1;}return 0;});
   if(!identical(restored.data[t],normalized))fail();
  }
  if(db.prepare('SELECT count(*) AS n FROM auth_allowed_users WHERE enabled<>0').get().n)fail();
  for(const t of [...EPHEMERAL,...(notifications?Object.keys(PUSH_COLUMNS):[])])if(db.prepare('SELECT count(*) AS n FROM '+t).get().n)fail();
  db.exec('COMMIT');return db;
 }catch{try{db.exec('ROLLBACK');}catch{}db.close();fail();}
}

function validateJourney(db){
 if(db.prepare('SELECT count(*) n FROM journey_mutations').get().n||db.prepare('SELECT count(*) n FROM journey_maintenance WHERE singleton=1 AND lock_id IS NULL').get().n!==1)fail();
 // No partial or in-flight media in a recovery checkpoint. Tombstone records
 // remain to protect request-key idempotency but must have been physically purged.
 if(db.prepare("SELECT count(*) n FROM journey_photos p WHERE (p.deleted_at IS NULL AND p.state<>'ready') OR (p.deleted_at IS NOT NULL AND p.purged_at IS NULL) OR p.object_key<>'journey/v1/'||p.id||'.jpg' OR NOT EXISTS(SELECT 1 FROM workspace_members m WHERE m.workspace_id=p.workspace_id AND m.user_id=p.author_id)").get().n)fail();
 if(db.prepare("SELECT count(*) n FROM journey_days d WHERE d.cover_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM journey_photos p WHERE p.id=d.cover_id AND p.workspace_id=d.workspace_id AND p.memory_date=d.memory_date AND p.state='ready' AND p.deleted_at IS NULL)").get().n)fail();
 for(const p of db.prepare('SELECT id,request_key,sha256,memory_date FROM journey_photos').all()){
  if(![p.id,p.request_key,p.sha256].every(v=>/^[a-f0-9]{64}$/.test(v))||!civilDate(p.memory_date))fail();
 }
 for(const d of db.prepare('SELECT memory_date FROM journey_days').all())if(!civilDate(d.memory_date))fail();
}
function civilDate(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01')return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v}
function mediaCheck(row,bytes){
 if(!Buffer.isBuffer(bytes)||bytes.length!==row.byte_size||bytes.length>2000000||createHash('sha256').update(bytes).digest('hex')!==row.sha256)fail();
 const parsed=sanitizeJpeg(bytes);if(!parsed||parsed.width!==row.width||parsed.height!==row.height||!Buffer.from(parsed.bytes).equals(bytes))fail();
}
const activeMedia=payload=>payload.data.journey_photos.filter(p=>p.deleted_at===null);
const mediaAAD=(row,checkpoint,format)=>Buffer.from(format+':'+checkpoint+':'+row.id+':'+row.sha256);
// Offline bounded rehearsal, not a production-scale export/import tool.
// Require all object bytes and complete durable metadata in one authenticated bundle.
export function sealJourneyBundle(db,objects,key){
 keyCheck(key);if(!journeyDatabases.has(db)||!(objects instanceof Map))fail();
 const payload=durableSnapshot(db),rows=activeMedia(payload);
 if(rows.length!==objects.size||rows.reduce((n,r)=>n+r.byte_size,0)>JOURNEY_LIMIT)fail();
 const metadata=sealSnapshot(payload,key),checkpoint=metadata.iv,media=[];
 for(const row of rows){
  const bytes=objects.get(row.object_key);mediaCheck(row,bytes);
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(mediaAAD(row,checkpoint,payload.format));
  const ciphertext=Buffer.concat([cipher.update(bytes),cipher.final()]);
  media.push({id:row.id,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')});
 }
 return {format:payload.format,metadata,media};
}
export function restoreJourneyBundle(bundle,key){
 let db;try{
  keyCheck(key);if(!bundle||!identical(Object.keys(bundle).sort(),['format','media','metadata'])||!isJourneyFormat(bundle.format)||bundle.metadata?.format!==bundle.format||!Array.isArray(bundle.media))fail();
  const payload=openSnapshot(bundle.metadata,key),rows=activeMedia(payload);
  if(rows.length!==bundle.media.length||rows.reduce((n,r)=>n+r.byte_size,0)>JOURNEY_LIMIT)fail();
  const objects=new Map();
  for(let i=0;i<rows.length;i++){
   const row=rows[i],entry=bundle.media[i];if(!entry||!identical(Object.keys(entry).sort(),['ciphertext','id','iv','tag'])||entry.id!==row.id)fail();
   const iv=decode(entry.iv,12),tag=decode(entry.tag,16),encrypted=decode(entry.ciphertext,2000000);
   if(iv.length!==12||tag.length!==16)fail();
   const decipher=createDecipheriv('aes-256-gcm',key,iv);decipher.setAAD(mediaAAD(row,bundle.metadata.iv,bundle.format));decipher.setAuthTag(tag);
   const bytes=Buffer.concat([decipher.update(encrypted),decipher.final()]);mediaCheck(row,bytes);
   if(objects.has(row.object_key))fail();objects.set(row.object_key,bytes);
  }
  db=restoreDurable(bundle.metadata,key,true);return {db,objects};
 }catch{db?.close();fail()}
}

// J4.1: bounded-per-object archive. The caller supplies a QUIESCENT, validated
// in-memory metadata snapshot and isolated R2-compatible bindings; never live app credentials.
// One encrypted file per photo, plus the encrypted v6 metadata written LAST.
const archiveName=row=>row.id+'.bin';
const metadataName='metadata.json';
function archiveRows(payload){
 const rows=activeMedia(payload);
 if(rows.length>20000||rows.reduce((n,r)=>n+r.byte_size,0)>ARCHIVE_MEDIA_LIMIT)fail();
 for(const row of rows)if(!/^[a-f0-9]{64}$/.test(row.id)||row.object_key!=='journey/v1/'+row.id+'.jpg'||!Number.isSafeInteger(row.byte_size)||row.byte_size<1||row.byte_size>2000000)fail();
 return rows;
}
async function inventory(bucket){
 const keys=[],seen=new Set();let cursor;
 do{
  const page=await bucket.list({limit:1000,...(cursor?{cursor}:{})});
  if(!Array.isArray(page.objects)||typeof page.truncated!=='boolean'||page.objects.length>1000)fail();
  for(const object of page.objects){if(typeof object.key!=='string'||keys.length>=20000)fail();keys.push(object.key)}
  if(!page.truncated)break;
  if(!page.objects.length||typeof page.cursor!=='string'||!page.cursor||seen.has(page.cursor))fail();
  seen.add(page.cursor);
  cursor=page.cursor;
 }while(true);
 if(new Set(keys).size!==keys.length)fail();return keys.sort();
}
async function readMedia(bucket,row,{restored=false}={}){
 const object=await bucket.get(row.object_key);
 if(!object||object.size!==row.byte_size)fail();
 // The Journey handler denies reads when the R2 metadata was lost in transit.
 if(restored&&object.customMetadata?.sha256!==row.sha256)fail();
 const bytes=Buffer.from(await object.arrayBuffer());mediaCheck(row,bytes);return bytes;
}
function assertInventory(keys,rows){if(!identical(keys,rows.map(r=>r.object_key).sort()))fail()}
async function safeRead(directory,name,max){
 const handle=await open(join(directory,name),fsFlags.O_RDONLY|fsFlags.O_NOFOLLOW);
 try{const stat=await handle.stat();if(!stat.isFile()||stat.size<1||stat.size>max)fail();const data=await handle.readFile();if(data.length!==stat.size)fail();return data}finally{await handle.close()}
}
function encodeMediaFile(row,bytes,key,checkpoint,format){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);cipher.setAAD(mediaAAD(row,checkpoint,format));
 const ciphertext=Buffer.concat([cipher.update(bytes),cipher.final()]);
 return Buffer.concat([iv,cipher.getAuthTag(),ciphertext]);
}
async function readMediaFile(directory,row,key,checkpoint,format){
 const encrypted=await safeRead(directory,archiveName(row),row.byte_size+28);
 if(encrypted.length!==row.byte_size+28)fail();
 const d=createDecipheriv('aes-256-gcm',key,encrypted.subarray(0,12));d.setAAD(mediaAAD(row,checkpoint,format));d.setAuthTag(encrypted.subarray(12,28));
 const bytes=Buffer.concat([d.update(encrypted.subarray(28)),d.final()]);mediaCheck(row,bytes);return bytes;
}
async function archiveInventory(directory,rows){
 const names=(await readdir(directory,{withFileTypes:true}));
 if(names.some(e=>!e.isFile())||!identical(names.map(e=>e.name).sort(),[metadataName,...rows.map(archiveName)].sort()))fail();
}
export async function exportJourneyArchive({db,source,directory,key}){
 keyCheck(key);if(!journeyDatabases.has(db))fail();
 const payload=durableSnapshot(db),rows=archiveRows(payload);
 assertInventory(await inventory(source),rows);
 const metadata=sealSnapshot(payload,key);
 // No overwrite; an interrupted export has no complete metadata marker.
 await mkdir(directory,{mode:0o700});
 for(const row of rows){
  const bytes=await readMedia(source,row);
  await writeFile(join(directory,archiveName(row)),encodeMediaFile(row,bytes,key,metadata.iv,metadata.format),{flag:'wx',mode:0o600});
 }
 assertInventory(await inventory(source),rows);
 if(!identical(durableSnapshot(db),payload))fail();
 await writeFile(join(directory,metadataName),JSON.stringify(metadata),{flag:'wx',mode:0o600});
 return {photos:rows.length,bytes:rows.reduce((n,r)=>n+r.byte_size,0)};
}
export async function restoreJourneyArchive({directory,target,key}){
 let db;
 try{
  keyCheck(key);
  const metadata=JSON.parse((await safeRead(directory,metadataName,Math.ceil(JOURNEY_METADATA_LIMIT/3)*4+4096)).toString('utf8'));
  if(!isJourneyFormat(metadata?.format))fail();
  const payload=openSnapshot(metadata,key),rows=archiveRows(payload);
  await archiveInventory(directory,rows);
  // Validate metadata, foreign keys and every image before the first target write.
  db=restoreDurable(metadata,key,true);
  for(const row of rows)await readMediaFile(directory,row,key,metadata.iv,metadata.format);
  if((await inventory(target)).length!==0)fail();
  for(const row of rows){
   const bytes=await readMediaFile(directory,row,key,metadata.iv,metadata.format);
   const saved=await target.put(row.object_key,bytes,{onlyIf:{etagDoesNotMatch:'*'},sha256:row.sha256,httpMetadata:{contentType:'image/jpeg',cacheControl:'no-store, private'},customMetadata:{sha256:row.sha256}});
   if(!saved)fail();
   await readMedia(target,row,{restored:true});
  }
  assertInventory(await inventory(target),rows);
  await archiveInventory(directory,rows);
  return {db,photos:rows.length,bytes:rows.reduce((n,r)=>n+r.byte_size,0)};
 }catch{db?.close();fail()} // Partial isolated target must not be activated; never delete unknown objects automatically.
}

// J5.1: capture from a frozen, read-only D1 snapshot. No user-supplied SQL,
// no session secrets, no writes to the source. Caller must ensure ALL app
// mutations are stopped for the entire capture (not just Journey).
export async function captureDurableSnapshot({query,journey=false,notifications=true,quiescent=false}){
 if(quiescent!==true||typeof query!=='function')fail();
 const format=journey?(notifications?JOURNEY_VERSION:JOURNEY_CORE_VERSION):(notifications?NOTIFICATION_VERSION:CONTRIBUTION_VERSION);
 const reference=createRehearsalDatabase({finance:true,management:true,contributions:true,notifications,journey});
 const schemaQuery="SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT IN ('_cf_KV','d1_migrations') AND tbl_name NOT IN ('_cf_KV','d1_migrations') ORDER BY type,name";
 const normalize=rows=>rows.map(r=>({type:r.type,name:r.name,tbl_name:r.tbl_name,sql:r.sql}));
 try{
  const expected=normalize(reference.prepare(schemaQuery).all());
  // D1 migration tooling drops this exact standalone explanatory comment.
  // Compare full reviewed variants. Never normalize SQL from the source.
  const reviewedComment=' -- Shared/private boundaries are deliberately not crossed by transfers in this first scope.\n';
  const withoutComment=expected.map(row=>row.type==='trigger'&&row.name==='finance_event_rules'&&row.tbl_name==='finance_events'?{...row,sql:row.sql.replace(reviewedComment,'')}:row);
  // Actual production has four explicitly reviewed formatting-only variants.
  const compactNames=new Set(['auth_activations','auth_password_resets','workspace_invitation_accepted','workspace_owner_created']);
  const compactReviewed=rows=>rows.map(row=>{
   if(!compactNames.has(row.name))return row;
   // Historical activation DDL has no separator spaces after column commas.
   // Transform only the four reviewed local definitions, never incoming rows.
   const ddl=row.name==='auth_activations'?row.sql.replace(/,\n +/g,','):row.sql;
   let sql=ddl.replace(/\n +/g,' ').replace(/\n/g,' ');
   if(row.type==='table')sql=sql.replace('( ','(').replace(' )',')');
   return {...row,sql};
  });
  const accepted=[expected,withoutComment,compactReviewed(expected),compactReviewed(withoutComment)];
  async function read(){
   const observed=normalize(await query(schemaQuery));
   if(!accepted.some(reviewed=>identical(observed,reviewed)))fail();
   if(journey){
    const locks=await query('SELECT singleton,lock_id FROM journey_maintenance ORDER BY singleton');
    const leases=await query('SELECT count(*) AS n FROM journey_mutations');
    if(!identical(locks,[{singleton:1,lock_id:null}])||leases[0]?.n!==0)fail();
   }
   const data={};let total=0;
   for(const table of durableOf(format)){
    const cols=table==='auth_allowed_users'?['subject']:columnsOf(format)[table],rows=[];
    const cap=journey&&['journey_photos','journey_days'].includes(table)?20000:10000;
    const count=(await query('SELECT count(*) AS n FROM '+table))[0]?.n;
    if(!Number.isSafeInteger(count)||count<0||count>cap)fail();
    for(let offset=0;offset<count;offset+=250){
     const page=await query('SELECT '+cols.join(',')+' FROM '+table+' ORDER BY '+ORDER[table]+' LIMIT 250 OFFSET '+offset);
     if(!Array.isArray(page)||page.length!==Math.min(250,count-offset))fail();
     for(const row of page){
      if(!row||!identical(Object.keys(row).sort(),[...cols].sort()))fail();
      const normalized=Object.fromEntries(cols.map(c=>[c,row[c]]));
      total+=Buffer.byteLength(JSON.stringify(normalized));if(total>JOURNEY_METADATA_LIMIT-65536)fail();
      rows.push(normalized);
     }
    }
    data[table]=rows;
   }
   return {format,data};
  }
  const first=await read(),second=await read();if(!identical(first,second))fail();
  // Replay through the existing constraints, including all exact financial events.
  // A random ephemeral key is used only inside this process for validation.
  const temp=randomBytes(32);
  try{return restoreDurable(sealSnapshot(first,temp),temp,journey)}finally{temp.fill(0)}
 }finally{reference.close()}
}
