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
