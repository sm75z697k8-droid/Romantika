// Synthetic exercise only. No network, live configuration, arbitrary data input,
// Worker bindings, stdout secrets, or saved raw archive key. Run from a private TTY.
import {createCipheriv,createDecipheriv,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {constants,closeSync,fstatSync,lstatSync,mkdirSync,openSync,readFileSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {sanitizeJpeg} from '../../server/journey/image.mjs';
import {createRehearsalDatabase,sealJourneyBundle,restoreJourneyBundle} from './rehearsal.mjs';

const header=Buffer.from('romantika-practice-key-v1\n');
const archiveName='practice-v7.json',keyName='practice-v7.wrapped';
const id='9'.repeat(64),objectKey='journey/v1/'+id+'.jpg';
const jpeg=Buffer.from(sanitizeJpeg(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/wAALCAAMABABAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAP/Z','base64')).bytes);
const digest='31e7729eb0f9e9fa454717e95c7ba2465d6977be8ff5c9193297011a5a4bc8fd';
function requireValid(ok){if(!ok)throw Error('Practice check failed')}

function syntheticBundle(key){
 const db=createRehearsalDatabase({finance:true,contributions:true,journey:true,notifications:false});
 try{
  db.exec(`
   INSERT INTO auth_allowed_users VALUES('owner',0),('partner',0);
   INSERT INTO profiles VALUES('owner','Practice Owner','en',1,100,101),('partner','Practice Partner','ms',1,100,101);
   INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103);
   INSERT INTO workspace_invitations VALUES('space','example','test-only','partner@example.test',104,86504,NULL,NULL,NULL);
   UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner' WHERE invitation_id='example';
  `);
  db.prepare("INSERT INTO journey_photos VALUES(?,'space','owner',?,'2026-12-12',?,?,?,16,12,'ready',111,'Practice image',1,NULL,NULL)").run(id,'3'.repeat(64),objectKey,digest,jpeg.length);
  db.prepare("INSERT INTO journey_days VALUES('space','2026-12-12','Example','Rehearsal',?,1)").run(id);
  return sealJourneyBundle(db,new Map([[objectKey,jpeg]]),key);
 }finally{db.close()}
}

// Fixed parameters and layout. No KDF parameters are accepted from an input file.
// header || salt[32] || GCM nonce[12] || wrapped key[32] || tag[16]
function derive(password,salt){
 requireValid(Buffer.isBuffer(password)&&password.length>=20&&password.length<=128&&password.every(x=>x>=33&&x<=126));
 return scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024});
}
function wrap(key,password){
 const salt=randomBytes(32),nonce=randomBytes(12),kek=derive(password,salt);
 try{
  const c=createCipheriv('aes-256-gcm',kek,nonce);
  c.setAAD(header);
  return Buffer.concat([header,salt,nonce,c.update(key),c.final(),c.getAuthTag()]);
 }finally{kek.fill(0)}
}
function unwrap(blob,password){
 const n=header.length;
 requireValid(blob.length===n+92&&blob.subarray(0,n).equals(header));
 const kek=derive(password,blob.subarray(n,n+32));
 let key;
 try{
  const d=createDecipheriv('aes-256-gcm',kek,blob.subarray(n+32,n+44));
  d.setAAD(header);d.setAuthTag(blob.subarray(n+76));
  key=d.update(blob.subarray(n+44,n+76));
  requireValid(d.final().length===0&&key.length===32);
  return key;
 }catch{key?.fill(0);throw Error('Cannot unlock practice key')}
 finally{kek.fill(0)}
}
function assertPrivate(info){
 requireValid(info.uid===process.getuid()&&(info.mode&0o077)===0);
}
function privateFile(path){
 const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const info=fstatSync(fd);assertPrivate(info);
  requireValid(info.isFile()&&info.nlink===1&&info.size>0&&info.size<65536);
  return readFileSync(fd);
 }finally{closeSync(fd)}
}
export function createPractice(directory,password){
 // Refuse an existing destination, including symlinks and partial previous attempts.
 const key=randomBytes(32);
 try{
  const encrypted=wrap(key,password);
  const bundle=syntheticBundle(key);
  mkdirSync(directory,{mode:0o700});
  const opts={mode:0o600,flag:'wx'};
  writeFileSync(join(directory,keyName),encrypted,opts);
  writeFileSync(join(directory,archiveName),JSON.stringify(bundle),opts);
 }finally{key.fill(0)}
}
export function verifyPractice(directory,password){
 const info=lstatSync(directory);assertPrivate(info);requireValid(info.isDirectory());
 const key=unwrap(privateFile(join(directory,keyName)),password);
 let recovered;
 try{
  const bundle=JSON.parse(privateFile(join(directory,archiveName)).toString('utf8'));
  requireValid(bundle.format==='romantika-durable-v7');
  recovered=restoreJourneyBundle(bundle,key);
  const {objects,db}=recovered;
  requireValid(objects.size===1&&objects.get(objectKey)?.equals(jpeg));
  requireValid(db.prepare("SELECT count(*) n FROM journey_days WHERE cover_id=? AND title='Example'").get(id).n===1);
  requireValid(db.prepare("SELECT count(*) n FROM profiles WHERE onboarding_step=3").get().n===2);
  requireValid(db.prepare("SELECT count(*) n FROM auth_allowed_users WHERE enabled<>0").get().n===0);
  for(const table of ['auth_sessions','workspace_invitations','auth_activations','auth_password_resets']){
   requireValid(db.prepare('SELECT count(*) n FROM '+table).get().n===0);
  }
  requireValid(db.prepare("SELECT count(*) n FROM sqlite_schema WHERE name LIKE 'notification_%' OR name LIKE 'push_%'").get().n===0);
 }finally{key.fill(0);recovered?.db.close()}
}

// Read a single line without echo or history. Never accept a password as an
// argument, environment variable or redirected stream. Clear buffers on exit.
async function promptHidden(label){
 const input=process.stdin;
 const raw=Buffer.alloc(128);let length=0;
 input.setRawMode(true);
 try{
  process.stdout.write(label+' (hidden) ');
  return await new Promise((resolve,reject)=>{
   function done(error){
    input.removeListener('data',onData);input.removeListener('end',ended);
    if(error)reject(error);else resolve(Buffer.from(raw.subarray(0,length)));
   }
   function ended(){done(Error('Input ended'))}
   function onData(chunk){
    try{
     for(const x of chunk){
      if(x===10||x===13)return done();
      if(x===127||x===8){if(length)raw[--length]=0;continue}
      if(x<33||x>126||length>=raw.length)return done(Error('Invalid input'));
      raw[length++]=x;
     }
    }finally{chunk.fill(0)}
   }
   input.on('data',onData);input.once('end',ended);input.resume();
  });
 }finally{input.pause();input.setRawMode(false);raw.fill(0);process.stdout.write('\n')}
}
async function main(){
 const mode=process.argv[2];
 requireValid(process.argv.length===3&&['create','verify'].includes(mode)&&process.stdin.isTTY&&process.stdout.isTTY);
 const dir=join(homedir(),'romantika-practice');
 console.log('Synthetic rehearsal only. Use a unique, generated practice password of 20–128 printable ASCII characters without spaces. Never enter a live key or token.');
 let password,confirmation;
 try{
  password=await promptHidden('Practice password');
  if(mode==='create'){
   confirmation=await promptHidden('Confirm practice password');
   requireValid(password.length===confirmation.length&&timingSafeEqual(password,confirmation));
   createPractice(dir,password);
   console.log('Practice files created in ~/romantika-practice. Save the archive and wrapped key separately. Test them in a fresh session.');
  }else{
   verifyPractice(dir,password);
   console.log('Practice recovery passed. Two synthetic profiles, one photo, zero active logins.');
  }
 }finally{password?.fill(0);confirmation?.fill(0)}
}
if(import.meta.main)main().catch(()=>{
 console.error('Practice stopped. Check the private terminal, password, folder and files. No production action was run.');
 process.exitCode=1;
});
