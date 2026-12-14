// RFC 8291 single-record aes128gcm and RFC 8292 VAPID. Worker Web Crypto only.
const encoder=new TextEncoder();
const utf=s=>encoder.encode(s);
// Workers support byte codecs. Keep the same unpadded canonical form in Node.
const urlEncoding={alphabet:'base64url',omitPadding:true};
export const b64=b=>{
 const bytes=b instanceof Uint8Array?b:new Uint8Array(b);
 if(bytes.toBase64)return bytes.toBase64(urlEncoding);
 return btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '');
};
export function unb64(s){
 if(typeof s!=='string'||!s.length||!/^[A-Za-z0-9_-]+$/.test(s)||s.length%4===1)throw Error('encoding');
 const a=Uint8Array.fromBase64?Uint8Array.fromBase64(s,urlEncoding):Uint8Array.from(atob(s.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
 if(b64(a)!==s)throw Error('encoding');
 return a;
}
const concat=(...parts)=>{const a=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let n=0;for(const p of parts){a.set(p,n);n+=p.length;}return a;};
const keyMaterial=bytes=>crypto.subtle.importKey('raw',bytes,'HKDF',false,['deriveBits']);
const hkdf=async(key,salt,info,len)=>new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt,info},key,len*8));
function parseSubscription(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==3||typeof v.endpoint!=='string'||v.endpoint.length>1024||!v.keys||Object.keys(v.keys).length!==2||!(v.expirationTime===null||Number.isSafeInteger(v.expirationTime)&&v.expirationTime>0))return null;
 try{
  const u=new URL(v.endpoint);
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||u.search||!['web.push.apple.com','fcm.googleapis.com','updates.push.services.mozilla.com'].includes(u.hostname)||u.pathname==='/'||u.href!==v.endpoint)return null;
  const p=unb64(v.keys.p256dh),a=unb64(v.keys.auth);
  if(p.length!==65||p[0]!==4||a.length!==16)return null;
  return {endpoint:u.href,origin:u.origin,ua:p,auth:a};
 }catch{return null;}
}
export function validateSubscription(v){
 const parsed=parseSubscription(v);
 return parsed?{endpoint:parsed.endpoint,expirationTime:v.expirationTime,keys:{p256dh:v.keys.p256dh,auth:v.keys.auth}}:null;
}
export async function encryptPush(subscription,message){
 const parsed=parseSubscription(subscription);
 if(!parsed)throw Error('subscription');
 return encryptParsed(parsed,message);
}
// Keep decoded keys local to this send. Each message still gets a new salt and ECDH pair.
async function encryptParsed({ua,auth},message){
 const body=utf(JSON.stringify(message));if(body.length>1024)throw Error('payload too large');
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const peer=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const pub=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
 const secret=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:peer},pair.privateKey,256));
 const ikm=await keyMaterial(await hkdf(await keyMaterial(secret),auth,concat(utf('WebPush: info\0'),ua,pub),32));
 const cek=await hkdf(ikm,salt,utf('Content-Encoding: aes128gcm\0'),16),nonce=await hkdf(ikm,salt,utf('Content-Encoding: nonce\0'),12);
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']),concat(body,Uint8Array.of(2))));
 return concat(salt,Uint8Array.of(0,0,16,0,65),pub,encrypted);
}
function validContact(value){if(typeof value!=='string'||value.length>512)return false;if(/^mailto:[^\s@]+@[^\s@]+$/.test(value))return true;try{const u=new URL(value);return u.protocol==='https:'&&!!u.hostname&&!u.username&&!u.password&&!u.hash&&!u.search&&u.href===value;}catch{return false;}}
export async function createPushTransport({privateJwk,contact,fetcher=fetch}){
 const jwk=typeof privateJwk==='string'?JSON.parse(privateJwk):privateJwk;
 if(jwk?.kty!=='EC'||jwk.crv!=='P-256'||!validContact(contact))throw Error('invalid VAPID configuration');
 const x=unb64(jwk.x),y=unb64(jwk.y);
 if(x.length!==32||y.length!==32)throw Error('invalid key');
 const publicKey=b64(concat(Uint8Array.of(4),x,y));
 const signing=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x:jwk.x,y:jwk.y,d:jwk.d},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 return {publicKey,async send(subscription,tag,now,ttl=3600,badge=false){
  const s=parseSubscription(subscription);if(!s||!/^[a-f0-9]{32}$/.test(tag)||!Number.isInteger(ttl)||ttl<1||ttl>3600)throw Error('invalid request');
  const jwt=b64(utf(JSON.stringify({typ:'JWT',alg:'ES256'})))+'.'+b64(utf(JSON.stringify({aud:s.origin,exp:now+3600,sub:contact})));
  const sig=b64(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},signing,utf(jwt)));
  // Always generic lock-screen payload. No names, IDs, amounts or financial type.
  const body=await encryptParsed(s,{v:1,tag,badge:badge===true});
  // The app's pinned Worker runtime supports manual redirects. Never follow
  // Location or forward the signed request to another endpoint.
  const r=await fetcher(s.endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Authorization:'vapid t='+jwt+'.'+sig+', k='+publicKey,'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream',TTL:String(ttl),Urgency:'normal',Topic:tag},body});
  if(r.body)await r.body.cancel().catch(()=>{});
  // The delivery runner discards 3xx responses without retrying or revoking.
  if(r.status>=300&&r.status<400)return {status:r.status,retryAfter:null};
  return {status:r.status,retryAfter:r.headers.get('retry-after')};
 }};
}
