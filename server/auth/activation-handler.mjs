import {digest,randomId} from './session.mjs';
import {readBody} from '../profile/handler.mjs';
import {normalizeEmail} from '../invitation/handler.mjs';
import {validPassword} from './recovery-handler.mjs';
const COOKIE='__Host-romantika_activation',TTL=600;
const cookie=(value,maxAge)=>COOKIE+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age='+maxAge;
function readHandle(r){const values=(r.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));const value=values.length===1?values[0].slice(COOKIE.length+1):'';return /^[0-9a-f]{64}$/.test(value)?value:null;}
const json=(body,status=200,setCookie)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','referrer-policy':'no-referrer','x-content-type-options':'nosniff',...(setCookie?{'set-cookie':setCookie}:{})}});
const unavailable=()=>json({error:'invitation_unavailable'},400,cookie('',0));
const mask=email=>{const [name,domain]=email.split('@');return Array.from(name)[0]+'••••@'+domain;};
export function createActivationHandler({enabled,origin,store,rateStore,vault,provider,verifyIdentity,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{
  try{
   const url=new URL(request.url),path=url.pathname;
   if(url.origin!==origin)return json({error:'forbidden'},403);
   if(path==='/api/activation/status'&&request.method==='GET')return json({ready:enabled===true});
   if(!enabled)return json({error:'unavailable'},503);
   if(request.method!=='POST')return json({error:'method_not_allowed'},405);
   if(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
   const ip=request.headers.get('cf-connecting-ip');if(!ip)return json({error:'unavailable'},503);
   if(await rateStore.rate(await digest('activation:'+ip),now(),300)>8)return json({error:'rate_limited'},429);
   const body=await readBody(request);
   if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'invalid_request'},400);
   if(path==='/api/activation/verify'){
    if(Object.keys(body).length!==1||typeof body.token!=='string'||!/^[-A-Za-z0-9_]{32,256}$/.test(body.token))return json({error:'invalid_request'},400);
    const verified=await provider.verifyInvite(body.token);
    if(!verified)return unavailable();
    let retained=false;
    try{
     const identity=await verifyIdentity(verified.accessToken),email=normalizeEmail(identity?.email);
     if(!identity||identity.subject!==verified.subject||!email)return unavailable();
     const t=now(),invitation=await store.invitation(email,identity.subject,t);
     if(!invitation)return unavailable();
     const handle=randomId(),hash=await digest(handle),encrypted=await vault.seal({accessToken:verified.accessToken},'activation:'+hash+':'+identity.subject);
     if(!await store.create({handle_hash:hash,subject:identity.subject,invitation_id:invitation.id,recipient_email:email,encrypted_credentials:encrypted,created_at:t,expires_at:t+TTL},t))return unavailable();
     if(!await store.read(hash,now())){await store.fail(hash);return unavailable();}
     retained=true;
     return json({verified:true,maskedEmail:mask(email),expiresAt:t+TTL,serverTime:t},200,cookie(handle,TTL));
    }finally{if(!retained)try{await provider.revokeActivation(verified.accessToken);}catch{}}
   }
   if(path==='/api/activation/complete'){
    if(Object.keys(body).length!==1||!validPassword(body.password))return json({error:'invalid_request'},400);
    const handle=readHandle(request);if(!handle)return unavailable();
    const hash=await digest(handle),row=await store.read(hash,now());
    if(!row)return unavailable();
    const creds=await vault.open(row.encrypted_credentials,'activation:'+hash+':'+row.subject);
    if(!await store.claim(hash,now()))return unavailable();
    let completed=false;
    try{
     const identity=await verifyIdentity(creds.accessToken);
     if(!identity||identity.subject!==row.subject||normalizeEmail(identity.email)!==row.recipient_email)return unavailable();
     if(!await provider.update(creds.accessToken,body.password))return json({error:'activation_not_confirmed'},409,cookie('',0));
     try{await provider.revokeActivation(creds.accessToken);}catch{/* no app session was issued */}
     if(!await store.finish(hash,now()))return json({error:'activation_not_confirmed'},409,cookie('',0));
     completed=true;
     return json({activated:true},200,cookie('',0));
    }finally{
     if(!completed)await store.fail(hash);
     try{await provider.revokeActivation(creds.accessToken);}catch{}
    }
   }
   return json({error:'not_found'},404);
  }catch{return json({error:'unavailable'},503,cookie('',0));}
 };
}
