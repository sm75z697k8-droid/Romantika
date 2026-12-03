// Privileged provider client. Never import into browser code or log upstream response bodies.
export function createInviteEmailProvider({projectUrl,secretKey,origin,fetchImpl=(...a)=>globalThis.fetch(...a)}){
 if(typeof secretKey!=='string'||!/^sb_secret_[A-Za-z0-9_-]{16,}$/.test(secretKey))return null;
 let url,app;try{url=new URL(projectUrl);app=new URL(origin);}catch{return null;}
 if(url.protocol!=='https:'||! /^[a-z0-9]+\.supabase\.co$/.test(url.hostname)||url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash||app.protocol!=='https:'||app.origin!==origin)return null;
 return async email=>{
  try{
   const endpoint=new URL('/auth/v1/invite',url);
   endpoint.searchParams.set('redirect_to',app.origin+'/activate');
   const r=await fetchImpl(endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(10000),headers:{apikey:secretKey,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({email})});
   if(r.ok)return 'submitted';
   if(r.status===429)return 'rate_limited';
   if(r.status===422||r.status===400){
    let data;try{data=await r.json();}catch{return 'failed';}
    if(['email_exists','user_already_exists'].includes(data?.error_code)||/already been registered/i.test(data?.msg??data?.message??''))return 'account_exists';
   }
   if(r.status>=500)return 'unknown';
   return 'failed';
  }catch{return 'unknown';}
 };
}
