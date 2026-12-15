// A dedicated 256-bit archive key, independent of session/push keys.
// Read from an already-open secret descriptor; never from argv or stdout.
import {readSync,fstatSync} from 'node:fs';
export function readArchiveKey(fd){
 if(!Number.isInteger(fd)||fd<3)throw Error('Use a private secret descriptor');
 const stat=fstatSync(fd);if(stat.isFile()&&(stat.mode&0o077)!==0)throw Error('Secret file permissions too broad');
 const input=Buffer.alloc(66);let count=0;
 try{
  while(count<input.length){const n=readSync(fd,input,count,input.length-count,null);if(!n)break;count+=n}
  // Exactly 64 lowercase hexadecimal digits with optional final newline.
  const raw=input.subarray(0,count),length=count===65&&raw[64]===10?64:count;
  if(length!==64||!raw.subarray(0,64).every(c=>c>=48&&c<=57||c>=97&&c<=102))throw Error('Invalid archive key');
  const key=Buffer.alloc(32);
  for(let i=0;i<32;i++){const n=c=>c<=57?c-48:c-87;key[i]=n(raw[i*2])*16+n(raw[i*2+1])}
  return key;
 }finally{input.fill(0)}
}
export async function withArchiveKey(fd,action){const key=readArchiveKey(fd);try{return await action(key)}finally{key.fill(0)}}
