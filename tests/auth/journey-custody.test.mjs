import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,statSync,chmodSync,renameSync,rmSync,symlinkSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createPractice,verifyPractice} from '../../tools/data-assurance/custody-drill.mjs';

test('J5.2 practice can be recovered from separate files and refuses wrong credentials or unsafe files',()=>{
 const root=mkdtempSync(join(tmpdir(),'romantika-drill-')),folder=join(root,'first'),second=join(root,'returned');
 const password=Buffer.from(randomBytes(24).toString('hex'));
 try{
  assert.throws(()=>createPractice(folder,Buffer.from('short')));
  createPractice(folder,password);
  assert.throws(()=>createPractice(folder,password),{code:'EEXIST'});
  renameSync(folder,second);
  assert.equal(statSync(second).mode&0o077,0);
  const key=join(second,'practice-v7.wrapped'),archive=join(second,'practice-v7.json');
  const wrapped=readFileSync(key),bundle=readFileSync(archive);
  for(const path of [key,archive]){
   const data=readFileSync(path);
   assert.equal(statSync(path).mode&0o077,0);
   assert.ok(!data.includes(password)&&!data.includes('Practice Owner')&&!data.includes('Practice image'));
  }
  assert.equal(JSON.parse(bundle).format,'romantika-durable-v7');
  assert.throws(()=>verifyPractice(second,Buffer.from(randomBytes(24).toString('hex'))));
  const damaged=Buffer.from(wrapped);damaged[damaged.length-1]^=1;
  writeFileSync(key,damaged);assert.throws(()=>verifyPractice(second,password));writeFileSync(key,wrapped);
  const corrupt=JSON.parse(bundle);corrupt.media[0].tag=Buffer.alloc(16).toString('base64');
  writeFileSync(archive,JSON.stringify(corrupt));assert.throws(()=>verifyPractice(second,password));
  writeFileSync(archive,bundle);chmodSync(key,0o644);assert.throws(()=>verifyPractice(second,password));
  chmodSync(key,0o600);
  renameSync(key,key+'.bak');symlinkSync(key+'.bak',key);
  assert.throws(()=>verifyPractice(second,password));unlinkSync(key);renameSync(key+'.bak',key);
  verifyPractice(second,password);
 }finally{password.fill(0);rmSync(root,{recursive:true,force:true})}
});
test('J5.2 practice terminal rejects piped credentials and does not echo them',()=>{
 const file=fileURLToPath(new URL('../../tools/data-assurance/custody-drill.mjs',import.meta.url));
 const input=randomBytes(24).toString('hex');
 const r=spawnSync(process.execPath,[file,'create'],{input,encoding:'utf8'});
 assert.equal(r.status,1);assert.match(r.stderr,/Practice stopped/);
 assert.ok(!r.stdout.includes(input)&&!r.stderr.includes(input));
});
