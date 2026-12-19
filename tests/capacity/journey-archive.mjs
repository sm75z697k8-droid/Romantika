// Synthetic capacity exercise. No credentials, network, production bindings or personal media.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {mkdtemp,mkdir,writeFile,readFile,readdir,rm,statfs} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRehearsalDatabase,exportJourneyArchive,restoreJourneyArchive} from '../../tools/data-assurance/rehearsal.mjs';
import {sanitizeJpeg} from '../../server/journey/image.mjs';
const sha=b=>createHash('sha256').update(b).digest('hex');
const hex=n=>n.toString(16).padStart(64,'0');
// Baseline grayscale JPEG, 1600x1600, custom canonical Huffman tables.
// 40,000 8x8 blocks; each has a zero DC, 33 or 34 nonzero AC coefficients,
// followed by end-of-block. Adjust entropy length to exactly 2,000,000 bytes.
function largeJpeg(){
 const seg=(marker,payload)=>Buffer.from([255,marker,(payload.length+2)>>8,(payload.length+2)&255,...payload]);
 const header=Buffer.concat([Buffer.from([255,216]),seg(219,[0,...Array(64).fill(1)]),
 seg(192,[8,6,64,6,64,1,1,17,0]),
 seg(196,[0,1,...Array(15).fill(0),0]),
 seg(196,[16,0,2,...Array(14).fill(0),10,0]),
 seg(218,[1,1,0,0,63,0])]);
 const needed=2000000-header.length-2;
 const extra=Math.floor((needed*8-40000*(3+33*12))/12);
 assert.ok(extra>=0&&extra<=40000);
 const out=[];let bits=0,value=0;
 function emit(v,n){value=(value<<n)|v;bits+=n;while(bits>=8){bits-=8;const byte=(value>>bits)&255;out.push(byte);if(byte===255)out.push(0);value&=(1<<bits)-1}}
 for(let i=0;i<40000;i++){emit(0,1);for(let j=0;j<33+(i<extra?1:0);j++)emit(682,12);emit(1,2)}
 if(bits)emit((1<<(8-bits))-1,8-bits);
 const jpeg=Buffer.concat([header,Buffer.from(out),Buffer.from([255,217])]);
 assert.equal(jpeg.length,2000000,'exact two-megabyte synthetic JPEG');return jpeg;
}
const small=Buffer.from(sanitizeJpeg(Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAUDBAQEAwUEBAQFBQUGBwwIBwcHBw8LCwkMEQ8SEhEPERETFhwXExQaFRERGCEYGh0dHx8fExciJCIeJBweHx7/wAALCAAMABABAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AAP/Z','base64')).bytes);
const big=largeJpeg();
assert.ok(Buffer.from(sanitizeJpeg(big).bytes).equals(big));
const root=await mkdtemp(join(tmpdir(),'romantika-capacity-'));
try{
 const disk=await statfs(root);assert.ok(disk.bavail*disk.bsize>10500000000,'capacity test needs 10.5 GB free disk');
 for(const [name,bytes,count] of [['full-byte-cap',big,2500],['full-count-cap',small,20000]]){
  const db=createRehearsalDatabase({finance:true,management:true,contributions:true,notifications:true,journey:true}),key=randomBytes(32);
  const directory=join(root,name+'-archive'),dest=join(root,name+'-restored'),hash=sha(bytes),image=sanitizeJpeg(bytes),keys=[];
  try{
   db.exec("INSERT INTO auth_allowed_users VALUES('owner',1);INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101);INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103);BEGIN");
   const insert=db.prepare("INSERT INTO journey_photos(id,workspace_id,author_id,request_key,memory_date,object_key,sha256,byte_size,width,height,state,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,'ready',?)");
   for(let i=1;i<=count;i++){const id=hex(i),k='journey/v1/'+id+'.jpg';keys.push(k);insert.run(id,'space','owner',hex(i),'2026-12-12',k,hash,bytes.length,image.width,image.height,104)}
   db.exec('COMMIT');
   const page=(list,{cursor,limit=1000})=>{const from=cursor?Number(cursor):0;const objects=list.slice(from,from+limit).map(key=>({key}));return {objects,truncated:from+limit<list.length,cursor:String(from+limit)}};
   const source={list:async opts=>page(keys,opts),get:async k=>keys.includes(k)?{size:bytes.length,arrayBuffer:async()=>bytes}:null};
   await mkdir(dest,{mode:0o700});
   const filename=k=>{assert.match(k,/^journey\/v1\/[a-f0-9]{64}\.jpg$/);return join(dest,k.slice(11))};
   const metadata=new Map();
   const target={
    list:async opts=>page((await readdir(dest)).sort().map(n=>'journey/v1/'+n),opts),
    put:async(k,b,opts)=>{assert.equal(opts.onlyIf.etagDoesNotMatch,'*');assert.equal(opts.sha256,hash);assert.equal(opts.customMetadata.sha256,hash);metadata.set(k,{...opts.customMetadata});await writeFile(filename(k),b,{flag:'wx',mode:0o600});return {key:k}},
    get:async k=>{const b=await readFile(filename(k));return {size:b.length,customMetadata:metadata.get(k),arrayBuffer:async()=>b}}
   };
   const exported=await exportJourneyArchive({db,source,directory,key});
   assert.equal(exported.photos,count);assert.equal(exported.bytes,count*bytes.length);
   const restored=await restoreJourneyArchive({directory,target,key});
   try{
    assert.deepEqual({photos:restored.photos,bytes:restored.bytes},exported);
    assert.equal(restored.db.prepare('SELECT count(*) n FROM journey_photos').get().n,count);
    assert.equal(restored.db.prepare('SELECT sum(byte_size) n FROM journey_photos').get().n,exported.bytes);
    assert.equal(restored.db.prepare('SELECT enabled FROM auth_allowed_users').get().enabled,0);
    assert.equal(restored.db.prepare('PRAGMA foreign_key_check').all().length,0);
   }finally{restored.db.close()}
   console.log('J5.1 CAPACITY PASS',name,'photos='+count,'bytes='+exported.bytes,'peakRSSKiB='+process.resourceUsage().maxRSS);
  }finally{db.close();key.fill(0);await rm(directory,{recursive:true,force:true});await rm(dest,{recursive:true,force:true})}
 }
}finally{await rm(root,{recursive:true,force:true})}
