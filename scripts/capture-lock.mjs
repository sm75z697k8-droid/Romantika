// One-time CI bootstrap: only emit the public dependency manifest, never environment or credentials.
import {readFileSync} from 'node:fs';
const lock=readFileSync('bun.lock','utf8');
if (!lock.includes('"lockfileVersion"') || /https?:\/\/[^\s"\/]*@|(?:_authToken|_authPassword|password=|token=)/i.test(lock)) throw Error('Unexpected lock metadata');
const encoded=Buffer.from(lock,'utf8').toString('base64');
for(let i=0;i<encoded.length;i+=1800) console.log('ROMANTIKA_LOCK '+(i/1800)+' '+encoded.slice(i,i+1800));
console.log('ROMANTIKA_LOCK_END '+Math.ceil(encoded.length/1800));
