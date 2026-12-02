import {createPasswordVerifier} from './provider.mjs';
export function createRecoveryProvider({projectUrl,publishableKey,fetchImpl=(...args)=>globalThis.fetch(...args)}){
 createPasswordVerifier({projectUrl,publishableKey,fetchImpl});
 async function call(path,body,token,method='POST'){
  return fetchImpl(new URL(path,projectUrl),{method,redirect:'manual',signal:AbortSignal.timeout(10000),headers:{apikey:publishableKey,'content-type':'application/json',accept:'application/json',...(token?{authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 }
 return {
  async request(email,origin){const r=await call('/auth/v1/recover?redirect_to='+encodeURIComponent(origin+'/recover'),{email});return r.ok;},
  async verifyInvite(hash){
   const r=await call('/auth/v1/verify',{type:'invite',token_hash:hash});
   if([400,401,403,422].includes(r.status))return null;if(!r.ok)throw Error('Activation unavailable');
   const data=await r.json();
   if(typeof data.access_token!=='string'||!data.access_token||typeof data.user?.id!=='string'||!data.user.id||data.user.is_anonymous===true||!Number.isFinite(Date.parse(data.user.email_confirmed_at)))return null;
   return {subject:data.user.id,accessToken:data.access_token};
  },
  async verify(hash){
   const r=await call('/auth/v1/verify',{type:'recovery',token_hash:hash});
   if([400,401,403,422].includes(r.status))return null;if(!r.ok)throw Error('Recovery unavailable');
   const data=await r.json();
   if(typeof data.access_token!=='string'||!data.access_token||typeof data.user?.id!=='string'||!data.user.id||data.user.is_anonymous===true||!Number.isFinite(Date.parse(data.user.email_confirmed_at)))return null;
   return {subject:data.user.id,accessToken:data.access_token};
  },
  async update(token,password){const r=await call('/auth/v1/user',{password},token,'PUT');if(!r.ok){if([400,422].includes(r.status))return false;throw Error('Recovery unavailable');}return true;},
  async revoke(token){await call('/auth/v1/logout?scope=global',undefined,token);},
  async revokeActivation(token){await call('/auth/v1/logout?scope=local',undefined,token);}
 };
}
