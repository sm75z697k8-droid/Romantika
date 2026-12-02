import {digest,clearCookie,randomId} from './session.mjs';
import {readBody} from '../profile/handler.mjs';
const json=(body,status=200,extra={})=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','referrer-policy':'no-referrer','x-content-type-options':'nosniff',...extra}});
const validEmail=v=>typeof v==='string'&&v.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());
export const validPassword=v=>typeof v==='string'&&Array.from(v).length>=12&&new TextEncoder().encode(v).length<=72;
export function createRecoveryHandler({enabled,origin,store,provider,verifyIdentity,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{
  try{
   const u=new URL(request.url);
   if(u.origin!==origin)return json({error:'forbidden'},403);
   if(u.pathname==='/api/recovery/status'&&request.method==='GET')return json({ready:enabled===true});
   if(!enabled)return json({error:'unavailable'},503);
   if(request.method!=='POST')return json({error:'method_not_allowed'},405);
   if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
   const ip=request.headers.get('cf-connecting-ip');if(!ip)return json({error:'unavailable'},503);
   const t=now();
   if(u.pathname==='/api/recovery/request'){
    const body=await readBody(request);
    if(!body||Object.keys(body).length!==1||!validEmail(body.email))return json({error:'invalid_request'},400);
    const email=body.email.trim().toLowerCase();
    // IP cooldown is independent of the existence of an email address.
    if(await store.rate(await digest('recovery-ip-minute:'+ip),t,60)>1)return json({error:'rate_limited',retryAfter:60},429,{'retry-after':'60'});
    if(await store.rate(await digest('recovery-ip-hour:'+ip),t,3600)>5)return json({error:'rate_limited',retryAfter:3600},429,{'retry-after':'3600'});
    const permitted=await store.rate(await digest('recovery-email:'+email),t,3600)<=3;
    // Do not expose provider delivery results, existence, or provider rate limits.
    if(permitted){try{await provider.request(email,origin);}catch{/* same generic outcome; delivery is not asserted */}}
    return json({accepted:true,retryAfter:60});
   }
   if(u.pathname==='/api/recovery/complete'){
    if(await store.rate(await digest('recovery-complete:'+ip),t,300)>8)return json({error:'rate_limited',retryAfter:300},429,{'retry-after':'300'});
    const body=await readBody(request);
    if(!body||Object.keys(body).length!==2||typeof body.token!=='string'||!/^[A-Za-z0-9_-]{32,256}$/.test(body.token)||!validPassword(body.password))return json({error:'invalid_request'},400);
    const recovered=await provider.verify(body.token);
    if(!recovered)return json({error:'invalid_link'},400);
    const identity=await verifyIdentity(recovered.accessToken);
    if(!identity||identity.subject!==recovered.subject||!(await store.allowed(identity.subject))){try{await provider.revoke(recovered.accessToken);}catch{}return json({error:'invalid_link'},400);}
    const claim=randomId();
    if(!(await store.beginReset(identity.subject,claim,now()))){try{await provider.revoke(recovered.accessToken);}catch{}return json({error:'unavailable'},503);}
    // Fence and local revocation are committed before sending the new password.
    // A failed/ambiguous update leaves the fence locked until another verified recovery completes.
    try{
     const changed=await provider.update(recovered.accessToken,body.password);
     if(!changed)return json({error:'reset_not_confirmed'},409);
     try{await provider.revoke(recovered.accessToken);}catch{/* app sessions remain revoked */}
     if(!(await store.finishReset(identity.subject,claim,now())))return json({error:'reset_not_confirmed'},409);
     return json({ok:true},200,{'set-cookie':clearCookie()});
    }finally{try{await provider.revoke(recovered.accessToken);}catch{}}
   }
   return json({error:'not_found'},404);
  }catch{return json({error:'unavailable'},503);}
 };
}
