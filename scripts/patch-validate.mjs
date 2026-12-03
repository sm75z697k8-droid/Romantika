import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync} from 'node:fs';
function run(cmd,args){const r=spawnSync(cmd,args,{stdio:'inherit'});if(r.status!==0)throw Error(cmd+' failed: '+r.status);}
try {
 // The branch omits the lock only for Cloudflare's automatic install. Reuse the original lock to minimize resolution churn.
 const old=spawnSync('git',['show','e2844ae2fef47649f7b24aeed0db82080a84e34a:bun.lock'],{encoding:'utf8',maxBuffer:2*1024*1024});
 if(old.status!==0||!old.stdout.includes('"lockfileVersion"'))throw Error('Baseline lock not available');
 writeFileSync('bun.lock',old.stdout);
 run('bun',['install','--no-frozen-lockfile']);
 run('bun',['install','--frozen-lockfile']);
 const lock=readFileSync('bun.lock','utf8');
 if(!lock.includes('"@babel/core@7.29.6"')||!lock.includes('"ws@8.23.0"')||/https?:\/\/[^\s"\/]*@|(?:_authToken|_authPassword|password=|token=)/i.test(lock))throw Error('Patched lock validation failed');
 run('bun',['audit']);
 console.log('ROMANTIKA_PATCH_AUDIT_PASS');
 run('npm',['run','test']);run('bun',['x','--no-install','tsc','--noEmit']);run('bun',['x','--no-install','vite','build']);
 const encoded=Buffer.from(lock,'utf8').toString('base64');
 for(let i=0;i<encoded.length;i+=1800)console.log('ROMANTIKA_LOCK '+(i/1800)+' '+encoded.slice(i,i+1800));
 console.log('ROMANTIKA_LOCK_END '+Math.ceil(encoded.length/1800));
 console.log('ROMANTIKA_PATCH_VALIDATED');
}catch(e){console.error('PATCH_VALIDATION_FAILED',e.message);}
console.log('AUDIT_ONLY: intentionally stopping before deployment');process.exit(1);
