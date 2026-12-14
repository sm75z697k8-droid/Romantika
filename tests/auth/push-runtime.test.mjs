import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import test from 'node:test';

// Run the real transport in the Worker runtime pinned by Wrangler. Node's
// Request constructor alone cannot detect compatibility-date differences.
const {Miniflare,convertV4MiniflareOptions}=createRequire(import.meta.resolve('wrangler'))('miniflare');
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
const config=JSON.parse(read('../../wrangler.jsonc'));

test('the main Worker can send encrypted push with no redirect or live provider access',async()=>{
 const options={modules:true,compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags??[]};
 const script=read('../../server/notifications/web-push.mjs')+`
 export default {async fetch(){
  const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const signing=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const transport=await createPushTransport({
   privateJwk:await crypto.subtle.exportKey('jwk',signing.privateKey),contact:'https://example.test/'
  });
  const keys={p256dh:b64(await crypto.subtle.exportKey('raw',pair.publicKey)),auth:b64(crypto.getRandomValues(new Uint8Array(16)))};
  const results=[];
  for(const status of [201,307,429,410]){
   const sub={keys,expirationTime:null,endpoint:'https://web.push.apple.com/fixture-'+status};
   results.push(await transport.send(sub,'a'.repeat(32),1900000000,300,true));
  }
  return Response.json(results);
 }}`;
 // All outbound fetches, including any attempted redirect, terminate here.
 const provider=`export default {async fetch(request){
  const url=new URL(request.url);
  if(url.hostname!=='web.push.apple.com'||request.method!=='POST'||
     !request.headers.get('authorization')?.startsWith('vapid t=')||
     request.headers.get('content-encoding')!=='aes128gcm'||
     (await request.arrayBuffer()).byteLength<80)return new Response(null,{status:403});
  const status=Number(url.pathname.split('-').pop());
  const headers=status===307?{Location:'https://refused.example.test/','Retry-After':'6'}:
    status===429?{'Retry-After':'90'}:{};
  return new Response(null,{status,headers});
 }}`;
 const mf=new Miniflare(convertV4MiniflareOptions({workers:[
  {...options,name:'transport',script,outboundService:'provider'},
  {...options,name:'provider',script:provider}
 ]}));
 try{
  const response=await mf.dispatchFetch('https://local.test/');
  assert.equal(response.status,200);
  assert.deepEqual(await response.json(),[
   {status:201,retryAfter:null},{status:307,retryAfter:null},
   {status:429,retryAfter:'90'},{status:410,retryAfter:null}
  ]);
 }finally{await mf.dispose();}
});

test('Worker and Node preserve existing vault records and canonical base64url bytes',async()=>{
 const {createVault,digest}=await import('../../server/auth/session.mjs');
 const {b64,unb64}=await import('../../server/notifications/web-push.mjs');
 const {createCipheriv,randomBytes}=await import('node:crypto');
 // Construct a v1 record independently using the original hex wire format.
 const key=randomBytes(32),iv=randomBytes(12),context='push:synthetic:member';
 const value={test:'unchanged 💌',sample:'a'.repeat(256)};
 const cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from(context));
 const sealed=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final(),cipher.getAuthTag()]);
 const record='v1.'+iv.toString('hex')+'.'+sealed.toString('hex');
 const vectors=[1,2,3,16,32,64,65,256].map(n=>Buffer.from(Array.from({length:n},(_,i)=>255-i)));
 const encoded=vectors.map(v=>v.toString('base64url'));
 const invalid=['','A','AB','AAB','AA==','AA ','A\nA','a+b/','_x','@@'];
 for(const [i,bytes] of vectors.entries()){
  assert.equal(b64(bytes),encoded[i]);
  assert.deepEqual(Buffer.from(unb64(encoded[i])),bytes);
 }
 for(const bad of invalid)assert.throws(()=>unb64(bad));
 const script=`import {createVault,digest} from './session.mjs';
 import {b64,unb64} from './web-push.mjs';
 export default {async fetch(request){
  const {key,context,record,encoded,invalid}=await request.json();
  const vault=await createVault(key),value=await vault.open(record,context);
  let rejects=0;
  for(const s of invalid){try{unb64(s);}catch{rejects++;}}
  try{await vault.open(record,context+'!');}catch{rejects++;}
  return Response.json({value,record:await vault.seal(value,context),hash:await digest(context),
   encoded:encoded.map(s=>b64(unb64(s))),rejects});
 }}`;
 const mf=new Miniflare(convertV4MiniflareOptions({
  compatibilityDate:config.compatibility_date,compatibilityFlags:config.compatibility_flags??[],
  modules:[
   {type:'ESModule',path:'check.mjs',contents:script},
   {type:'ESModule',path:'session.mjs',contents:read('../../server/auth/session.mjs')},
   {type:'ESModule',path:'web-push.mjs',contents:read('../../server/notifications/web-push.mjs')}
  ]
 }));
 try{
  const response=await mf.dispatchFetch('https://local.test/',{method:'POST',body:JSON.stringify({
   key:key.toString('hex'),context,record,encoded,invalid
  })});
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.rejects,invalid.length+1);
  assert.deepEqual(data.encoded,encoded);
  assert.deepEqual(data.value,value);
  assert.equal(data.hash,await digest(context));
  const vault=await createVault(key.toString('hex'));
  assert.deepEqual(await vault.open(data.record,context),value);
  assert.notEqual(data.record,record);
 }finally{await mf.dispose();}
});
