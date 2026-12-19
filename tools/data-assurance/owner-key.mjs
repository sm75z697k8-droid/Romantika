// Private, offline operator process only. The password is never the data key.
// New archives use a separate random key, wrapped for recovery with the owner's password.
import {createCipheriv,createDecipheriv,randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,mkdirSync,openSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=realpathSync(fileURLToPath(new URL('../../',import.meta.url)));
const header=Buffer.from('romantika-owner-key-v1\n');
const fileName='archive-v1.wrapped';
const expectedSize=header.length+32+12+32+16;
function check(ok){if(!ok)throw Error('Owner key verification failed')}
function checkPrivate(s){check(s.uid===process.getuid()&&(s.mode&0o077)===0)}
function directory(path){
 check(typeof path==='string'&&path===resolve(path)&&path!==root&&!path.startsWith(root+'/'));
 check(realpathSync(dirname(path))===dirname(path));
}
function fresh(path){
 directory(path);
 check(lstatSync(path,{throwIfNoEntry:false})===undefined);
}
export function checkArchiveLocations({primary,recovery},archive){
 const paths=[primary,recovery,archive];
 for(const path of paths)fresh(path);
 check(new Set(paths).size===3);
 for(const parent of paths)check(paths.every(child=>!child.startsWith(parent+'/')));
}
function derive(password,salt){
 check(Buffer.isBuffer(password)&&password.length>=20&&password.length<=128&&password.every(v=>v>=33&&v<=126));
 return scryptSync(password,salt,32,{N:131072,r:8,p:1,maxmem:192*1024*1024});
}
function protect(key,password){
 const salt=randomBytes(32),iv=randomBytes(12),wrappingKey=derive(password,salt);
 try{
  const c=createCipheriv('aes-256-gcm',wrappingKey,iv);
  c.setAAD(header);
  return Buffer.concat([header,salt,iv,c.update(key),c.final(),c.getAuthTag()]);
 }finally{wrappingKey.fill(0)}
}
function readCopy(path){
 directory(path);
 const dir=lstatSync(path);checkPrivate(dir);check(dir.isDirectory());
 const fd=openSync(join(path,fileName),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
 try{
  const stat=fstatSync(fd);checkPrivate(stat);
  check(stat.isFile()&&stat.nlink===1&&stat.size===expectedSize);
  const blob=readFileSync(fd);
  check(blob.length===expectedSize&&blob.subarray(0,header.length).equals(header));
  return blob;
 }finally{closeSync(fd)}
}
function unlock(blob,password){
 const n=header.length,wrappingKey=derive(password,blob.subarray(n,n+32));
 let key;
 try{
  const d=createDecipheriv('aes-256-gcm',wrappingKey,blob.subarray(n+32,n+44));
  d.setAAD(header);d.setAuthTag(blob.subarray(n+76));
  key=d.update(blob.subarray(n+44,n+76));
  check(d.final().length===0&&key.length===32);
  return key;
 }catch{key?.fill(0);throw Error('Owner key verification failed')}
 finally{wrappingKey.fill(0)}
}
function clear(value){if(Buffer.isBuffer(value))value.fill(0)}
// Consumes separate mutable inputs from the password manager and the recovery copy.
// Use a new path on each of two independently controlled volumes. Do not overwrite
// an old key or retry an interrupted attempt into an occupied directory.
export async function withNewOwnerKey({primary,recovery,password,confirmation},action){
 const key=randomBytes(32);let recovered;
 try{
  try{
   fresh(primary);fresh(recovery);check(primary!==recovery);
   check(Buffer.isBuffer(password)&&Buffer.isBuffer(confirmation)&&password!==confirmation);
   check(password.length===confirmation.length&&timingSafeEqual(password,confirmation));
   const encrypted=protect(key,password);
   for(const dir of [primary,recovery]){
    mkdirSync(dir,{mode:0o700});
    writeFileSync(join(dir,fileName),encrypted,{flag:'wx',mode:0o600,flush:true});
   }
   const first=readCopy(primary),second=readCopy(recovery);
   check(first.equals(encrypted)&&second.equals(encrypted));
   recovered=unlock(second,confirmation);
   check(timingSafeEqual(key,recovered));
  }finally{clear(password);clear(confirmation);key.fill(0)}
  // Only the key recovered from the second copy may start the export.
  return await action(recovered);
 }finally{clear(recovered)}
}
export async function withRecoveredOwnerKey(path,password,action){
 let key;
 try{
  try{key=unlock(readCopy(path),password)}finally{clear(password)}
  return await action(key);
 }finally{clear(key)}
}
