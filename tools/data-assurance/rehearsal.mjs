// Offline, synthetic-only rehearsal. Never imported by the Worker or browser.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
const VERSION='romantika-durable-v1',LIMIT=1024*1024;
const DIR=new URL('../../server/migrations/',import.meta.url);
const MIGRATIONS=['001_auth_sessions.sql','002_profiles.sql','003_workspaces.sql','004_invitations.sql','005_password_recovery.sql','006_account_activation.sql','007_invitation_progress.sql'];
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
const DURABLE=['auth_allowed_users','profiles','workspaces','workspace_members'];
const EPHEMERAL=Object.keys(COLUMNS).filter(t=>!DURABLE.includes(t));
const ORDER={auth_allowed_users:'subject',profiles:'user_id',workspaces:'id',workspace_members:'user_id'};
const identical=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const fail=()=>{throw new Error('Backup or restore validation failed');};
const rehearsalDatabases=new WeakSet();
function memoryOnly(db){
 const list=db.prepare('PRAGMA database_list').all();
 if(!rehearsalDatabases.has(db)||!list.some(r=>r.name==='main'&&r.file==='')||list.some(r=>!['main','temp'].includes(r.name)||r.file!==''))fail();
 if(db.prepare('SELECT count(*) AS n FROM sqlite_temp_schema').get().n!==0)fail();
}
function schema(db){
 memoryOnly(db);
 const tables=db.prepare("SELECT name FROM sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r=>r.name);
 if(!identical(tables,Object.keys(COLUMNS).sort()))fail();
 for(const [t,cols] of Object.entries(COLUMNS)){
  if(!identical(db.prepare('PRAGMA table_info('+t+')').all().map(r=>r.name),cols))fail();
 }
 if(db.prepare('PRAGMA foreign_keys').get().foreign_keys!==1)fail();
 if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)fail();
}
export function createRehearsalDatabase(){
 const files=readdirSync(DIR).filter(x=>x.endsWith('.sql')).sort();
 if(!identical(files,MIGRATIONS))fail(); // new migrations must receive an explicit backup review
 const db=new DatabaseSync(':memory:');
 rehearsalDatabases.add(db);
 try{db.exec('PRAGMA foreign_keys=ON');for(const f of files)db.exec(readFileSync(new URL(f,DIR),'utf8'));schema(db);return db;}catch(e){db.close();throw e;}
}
function validateRelationships(db){
 // Onboarding is server-derived from membership; reject a partially omitted couple.
 if(db.prepare("SELECT count(*) AS n FROM profiles p LEFT JOIN workspace_members m ON m.user_id=p.user_id WHERE p.onboarding_step<>CASE WHEN m.user_id IS NULL THEN 1 WHEN EXISTS (SELECT 1 FROM workspace_members x WHERE x.workspace_id=m.workspace_id AND x.role='partner') THEN 3 ELSE 2 END").get().n)fail();
 if(db.prepare('SELECT count(*) AS n FROM workspaces').get().n>1)fail();
 if(db.prepare("SELECT count(*) AS n FROM workspaces w WHERE NOT EXISTS (SELECT 1 FROM workspace_members m WHERE m.workspace_id=w.id AND m.user_id=w.owner_id AND m.role='owner')").get().n)fail();
 if(db.prepare("SELECT count(*) AS n FROM workspace_members m JOIN workspaces w ON w.id=m.workspace_id WHERE (m.role='owner' AND m.user_id<>w.owner_id) OR (m.role='partner' AND m.user_id=w.owner_id)").get().n)fail();
}
export function snapshot(db){
 schema(db);validateRelationships(db);
 const data={};
 for(const t of DURABLE){
  // Retain subject references only. Never restore an approval decision from a backup.
  const cols=t==='auth_allowed_users'?['subject']:COLUMNS[t];
  data[t]=db.prepare('SELECT '+cols.join(',')+' FROM '+t+' ORDER BY '+ORDER[t]).all().map(r=>({...r}));
 }
 return {format:VERSION,data};
}
function keyCheck(key){if(!Buffer.isBuffer(key)||key.length!==32)fail();}
export function sealSnapshot(payload,key){
 keyCheck(key);
 const plain=Buffer.from(JSON.stringify(payload),'utf8');if(plain.length>LIMIT)fail();
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from(VERSION));
 const encrypted=Buffer.concat([cipher.update(plain),cipher.final()]);
 return {format:VERSION,iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:encrypted.toString('base64')};
}
function decode(s,max){
 if(typeof s!=='string'||s.length>Math.ceil(max/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))fail();
 const b=Buffer.from(s,'base64');if(b.length>max||b.toString('base64')!==s)fail();return b;
}
export function openSnapshot(envelope,key){
 try{
  keyCheck(key);
  if(!envelope||!identical(Object.keys(envelope).sort(),['ciphertext','format','iv','tag'])||envelope.format!==VERSION)fail();
  const iv=decode(envelope.iv,12),tag=decode(envelope.tag,16),ciphertext=decode(envelope.ciphertext,LIMIT);
  if(iv.length!==12||tag.length!==16)fail();
  const d=createDecipheriv('aes-256-gcm',key,iv);d.setAAD(Buffer.from(VERSION));d.setAuthTag(tag);
  const plain=Buffer.concat([d.update(ciphertext),d.final()]);
  const payload=JSON.parse(plain.toString('utf8'));
  if(!payload||payload.format!==VERSION||!identical(Object.keys(payload).sort(),['data','format'])||!payload.data||!identical(Object.keys(payload.data).sort(),[...DURABLE].sort()))fail();
  for(const t of DURABLE){
   const rows=payload.data[t],cols=t==='auth_allowed_users'?['subject']:COLUMNS[t];
   if(!Array.isArray(rows)||rows.length>10000)fail();
   for(const row of rows){
    if(!row||!identical(Object.keys(row).sort(),[...cols].sort()))fail();
    for(const col of cols){
     const v=row[col];
     if(['created_at','updated_at','joined_at','onboarding_step'].includes(col)){if(!Number.isSafeInteger(v)||v<0)fail();}
     else if(v===null&&['anniversary','wedding_date'].includes(col))continue;
     else if(typeof v!=='string'||!v.length||v.length>1024)fail();
    }
   }
  }
  return payload;
 }catch{fail();}
}
export function restoreSnapshot(envelope,key){
 // No target path, D1 binding, network transport or production credential can be supplied.
 const payload=openSnapshot(envelope,key),db=createRehearsalDatabase(),data=payload.data;
 try{
  db.exec('BEGIN IMMEDIATE');
  for(const r of data.auth_allowed_users)db.prepare('INSERT INTO auth_allowed_users(subject,enabled) VALUES(?,0)').run(r.subject);
  const insert=(t,r)=>db.prepare('INSERT INTO '+t+'('+COLUMNS[t].join(',')+') VALUES('+COLUMNS[t].map(()=>'?').join(',')+')').run(...COLUMNS[t].map(c=>r[c]));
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
  const restored=snapshot(db);
  // Round-trip checks ensure missing/duplicate rows or trigger side effects cannot be overlooked.
  for(const t of DURABLE){
   const cols=t==='auth_allowed_users'?['subject']:COLUMNS[t];
   const normalized=data[t].map(r=>Object.fromEntries(cols.map(c=>[c,r[c]]))).sort((a,b)=>a[ORDER[t]]<b[ORDER[t]]?-1:a[ORDER[t]]>b[ORDER[t]]?1:0);
   if(!identical(restored.data[t],normalized))fail();
  }
  if(db.prepare('SELECT count(*) AS n FROM auth_allowed_users WHERE enabled<>0').get().n)fail();
  for(const t of EPHEMERAL)if(db.prepare('SELECT count(*) AS n FROM '+t).get().n)fail();
  db.exec('COMMIT');return db;
 }catch{try{db.exec('ROLLBACK');}catch{}db.close();fail();}
}
