import {AuthFailure} from './provider.mjs';
export function createIdentityProvider({projectUrl,publishableKey,fetchImpl=(...args)=>globalThis.fetch(...args)}){
  const base=new URL(projectUrl);
  if(base.protocol!=='https:'||!/^([a-z0-9]+)\.supabase\.co$/.test(base.hostname)||base.username||base.password||base.port||base.pathname!=='/'||base.search||base.hash||!publishableKey)throw Error('Invalid provider configuration');
  async function call(path,token,method='GET'){
    try{const r=await fetchImpl(new URL(path,base),{method,headers:{apikey:publishableKey,authorization:'Bearer '+token,accept:'application/json'},redirect:'manual',signal:AbortSignal.timeout(10000)});if(r.status>=300&&r.status<400)throw new AuthFailure('unavailable','AUTH-REDIRECT');return r;}
    catch{throw new AuthFailure('unavailable');}
  }
  return {
    async verifyIdentity(token){
      if(typeof token!=='string'||!token)return null;
      const r=await call('/auth/v1/user',token);
      if([401,403].includes(r.status))return null;
      if(!r.ok)throw new AuthFailure('unavailable');
      const user=await r.json();
      if(typeof user?.id!=='string'||!user.id||user.is_anonymous===true||typeof user.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(user.email_confirmed_at)))return null;
      return {subject:user.id,...(typeof user.email==='string'&&user.email?{email:user.email}:{} )};
    },
    async revokeProvider(token){
      const r=await call('/auth/v1/logout?scope=local',token,'POST');
      if(!r.ok&&![401,403].includes(r.status))throw new AuthFailure('unavailable');
    }
  };
}
