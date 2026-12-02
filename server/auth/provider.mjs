// Server-only Supabase password grant. Never import this module into src/.
// A verified provider response is NOT an application session.
export class AuthFailure extends Error {
  constructor(code, reference = 'AUTH-PROVIDER') { super(code); this.code = code; this.reference = reference; }
}
export function createPasswordVerifier({ projectUrl, publishableKey, fetchImpl = (...args) => globalThis.fetch(...args) }) {
  const url = new URL(projectUrl);
  if (url.protocol !== 'https:' || !/^[a-z0-9]+\.supabase\.co$/.test(url.hostname) ||
      url.port || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      !publishableKey || typeof publishableKey !== 'string') {
    throw new Error('Invalid hosted Supabase configuration');
  }
  return async ({ email, password }) => {
    if (typeof email !== 'string' || typeof password !== 'string' ||
        email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
        !password.length || password.length > 1024) throw new AuthFailure('invalid_credentials');
    let response;
    try {
      response = await fetchImpl(new URL('/auth/v1/token?grant_type=password', url), {
        method: 'POST',
        headers: { apikey: publishableKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
        redirect: 'manual',
        signal: AbortSignal.timeout(10000)
      });
    } catch { throw new AuthFailure('unavailable', 'AUTH-NETWORK'); }
    // Workers with older compatibility dates reject redirect:error at request construction.
    // Manual mode never follows a redirect carrying credentials.
    if (response.status >= 300 && response.status < 400) throw new AuthFailure('unavailable', 'AUTH-REDIRECT');
    if (response.status === 429) throw new AuthFailure('rate_limited');
    if (response.status === 400 || response.status === 401 || response.status === 403) throw new AuthFailure('invalid_credentials');
    if (!response.ok) throw new AuthFailure('unavailable', 'AUTH-UPSTREAM');
    let data;
    try { data = await response.json(); } catch { throw new AuthFailure('unavailable', 'AUTH-RESPONSE'); }
    if (!data || typeof data.access_token !== 'string' || !data.access_token ||
        typeof data.refresh_token !== 'string' || !data.refresh_token ||
        !Number.isFinite(data.expires_in) || data.expires_in <= 0 ||
        typeof data.user?.id !== 'string' || !data.user.id ||
        typeof data.user?.email !== 'string' || typeof data.user?.email_confirmed_at !== 'string' ||
        !Number.isFinite(Date.parse(data.user.email_confirmed_at))) throw new AuthFailure('invalid_credentials');
    // Caller must persist encrypted refresh credentials server-side and issue an opaque
    // HttpOnly cookie. Do not return or log this object in an HTTP response.
    return { subject: data.user.id, email: data.user.email, accessToken: data.access_token,
      refreshToken: data.refresh_token, expiresIn: data.expires_in };
  };
}

export function createRefreshVerifier({projectUrl,publishableKey,fetchImpl=(...args)=>globalThis.fetch(...args)}){
  // Reuse strict hosted-origin validation without issuing a password request.
  createPasswordVerifier({projectUrl,publishableKey,fetchImpl});
  const url=new URL('/auth/v1/token?grant_type=refresh_token',projectUrl);
  return async refreshToken=>{
    if(typeof refreshToken!=='string'||!refreshToken||refreshToken.length>8192)return null;
    let response;
    try{response=await fetchImpl(url,{method:'POST',headers:{apikey:publishableKey,'content-type':'application/json',accept:'application/json'},body:JSON.stringify({refresh_token:refreshToken}),redirect:'manual',signal:AbortSignal.timeout(10000)});}
    catch{throw new AuthFailure('unavailable','AUTH-NETWORK');}
    if([400,401,403].includes(response.status))return null;
    if(!response.ok)throw new AuthFailure('unavailable','AUTH-UPSTREAM');
    let data;try{data=await response.json();}catch{throw new AuthFailure('unavailable','AUTH-RESPONSE');}
    if(typeof data?.access_token!=='string'||!data.access_token||typeof data.refresh_token!=='string'||!data.refresh_token||!Number.isFinite(data.expires_in)||data.expires_in<=30||typeof data.user?.id!=='string'||!data.user.id||data.user.is_anonymous===true||typeof data.user.email_confirmed_at!=='string'||!Number.isFinite(Date.parse(data.user.email_confirmed_at)))return null;
    return {subject:data.user.id,accessToken:data.access_token,refreshToken:data.refresh_token,expiresIn:data.expires_in};
  };
}
