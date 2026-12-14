// Server-only session primitive. No browser imports.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
export const COOKIE_NAME = '__Host-romantika_session';
const hex = bytes => bytes.toHex ? bytes.toHex() : Array.from(bytes, x => x.toString(16).padStart(2,'0')).join('');
const unhex = value => {
  if (typeof value !== 'string' || !/^(?:[0-9a-f]{2})+$/.test(value)) throw Error('Invalid encoding');
  return Uint8Array.fromHex ? Uint8Array.fromHex(value) : Uint8Array.from(value.match(/../g), x=>parseInt(x,16));
};
export const randomId = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export async function digest(value) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))); }
export async function createVault(keyHex) {
  if (!/^[0-9a-f]{64}$/.test(keyHex ?? '')) throw Error('Invalid session encryption key');
  const key = await crypto.subtle.importKey('raw',unhex(keyHex),'AES-GCM',false,['encrypt','decrypt']);
  return {
    async seal(value, context) {
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(context)},key,encoder.encode(JSON.stringify(value)));
      return 'v1.'+hex(iv)+'.'+hex(new Uint8Array(data));
    },
    async open(value,context) {
      const [v,iv,data,...rest]=value.split('.');
      if(v!=='v1'||rest.length||iv?.length!==24)throw Error('Invalid ciphertext');
      return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unhex(iv),additionalData:encoder.encode(context)},key,unhex(data))));
    }
  };
}
export function readCookie(request) {
  const matches=(request.headers.get('cookie')||'').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE_NAME+'='));
  const value=matches.length===1?matches[0].slice(COOKIE_NAME.length+1):'';
  return /^[0-9a-f]{64}$/.test(value)?value:null;
}
export function sessionCookie(id,seconds) {
  if(!/^[0-9a-f]{64}$/.test(id)||!Number.isSafeInteger(seconds)||seconds<=0)throw Error('Invalid cookie');
  return COOKIE_NAME+'='+id+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds;
}
export const clearCookie = () => COOKIE_NAME+'=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0';
// Local limits apply even when provider-side session limits are not configured.
export const SESSION_ABSOLUTE_SECONDS=8*60*60, SESSION_IDLE_SECONDS=30*60;
const REFRESH_MARGIN=90, REFRESH_LOCK_SECONDS=35;
const markerPattern=/^refreshing\.(\d+)\.[0-9a-f]{64}$/;
export function createSessions({store,vault,verifyIdentity,refreshIdentity,now=()=>Math.floor(Date.now()/1000),wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}) {
  const live=(row,t)=>!!row&&row.revoked_at===null&&row.expires_at>t&&row.idle_expires_at>t;
  return {
    async start(identity,oldId=null,authStartedAt=now(),moveDevice=null) {
      if(!identity?.subject||!identity.accessToken||!Number.isFinite(identity.expiresIn)||!(await store.allowed(identity.subject)))return null;
      const created=now(), accessExpiresAt=created+Math.min(3600,Math.floor(identity.expiresIn)-30);
      if(accessExpiresAt<=created)return null;
      const renewable=typeof refreshIdentity==='function'&&typeof identity.refreshToken==='string'&&!!identity.refreshToken;
      const expires=renewable?created+SESSION_ABSOLUTE_SECONDS:accessExpiresAt;
      const id=randomId(),hash=await digest(id);
      const encrypted=await vault.seal({accessToken:identity.accessToken,...(renewable?{refreshToken:identity.refreshToken,accessExpiresAt}:{})},hash+':'+identity.subject);
      const replaced=await store.replace(oldId?await digest(oldId):null,{session_hash:hash,subject:identity.subject,encrypted_credentials:encrypted,created_at:created,expires_at:expires,idle_expires_at:Math.min(expires,created+SESSION_IDLE_SECONDS)},authStartedAt,moveDevice);
      if(replaced===false)return null;
      return {id,maxAge:expires-created,...(replaced?.pushRetained?{pushRetained:true}:{})};
    },
    async authenticate(id) {
      if(!id||!/^[0-9a-f]{64}$/.test(id))return null;
      const hash=await digest(id);
      // One durable compare-and-swap claim per rotation, across Worker isolates.
      // The lock replaces ciphertext temporarily. A crash cannot replay a possibly consumed token.
      for(let attempt=0;attempt<5;attempt++){
        const row=await store.find(hash),t=now();
        if(!live(row,t)||!(await store.allowed(row.subject)))return null;
        const current=row.encrypted_credentials,marker=markerPattern.exec(current);
        if(marker){
          if(t-Number(marker[1])>=REFRESH_LOCK_SECONDS){
            // Revoke only the unchanged stale claim, never a newer completed rotation.
            if(await store.revokeIfCredentials(hash,current,t))return null;
            continue;
          }
          if(attempt===4)throw Error('AUTH-REFRESH-BUSY');
          await wait(250*(attempt+1));continue;
        }
        const context=hash+':'+row.subject,creds=await vault.open(current,context);
        if(typeof creds.accessToken!=='string'||!creds.accessToken)return null;
        let access=creds.accessToken;
        if(typeof creds.refreshToken==='string'&&Number.isSafeInteger(creds.accessExpiresAt)&&t>=creds.accessExpiresAt-REFRESH_MARGIN){
          if(typeof refreshIdentity!=='function')return null;
          const lock='refreshing.'+t+'.'+randomId();
          if(!(await store.compareCredentials(hash,current,lock,t)))continue;
          let next;
          try{next=await refreshIdentity(creds.refreshToken);}catch{
            // Unknown transport outcome: never release a potentially consumed refresh token.
            // Subsequent requests fail closed until the stale claim is retired.
            throw Error('AUTH-REFRESH-UNCERTAIN');
          }
          if(!next||next.subject!==row.subject||typeof next.accessToken!=='string'||!next.accessToken||typeof next.refreshToken!=='string'||!next.refreshToken||!Number.isFinite(next.expiresIn)||next.expiresIn<=30){
            await store.revokeIfCredentials(hash,lock,now());return null;
          }
          const refreshedAt=now(), encrypted=await vault.seal({accessToken:next.accessToken,refreshToken:next.refreshToken,accessExpiresAt:refreshedAt+Math.min(3600,Math.floor(next.expiresIn)-30)},context);
          if(!(await store.compareCredentials(hash,lock,encrypted,refreshedAt)))return null;
          access=next.accessToken;
        }
        const identity=await verifyIdentity(access);
        if(!identity||identity.subject!==row.subject)return null;
        const checkedAt=now();
        if(!live(row,checkedAt))return null;
        if(!(await store.touch(hash,checkedAt,Math.min(row.expires_at,checkedAt+SESSION_IDLE_SECONDS))))return null;
        return {subject:row.subject,...(typeof identity.email==='string'&&identity.email?{email:identity.email}:{})};
      }
      throw Error('AUTH-REFRESH-BUSY');
    },
    async logout(id) { if(id&&/^[0-9a-f]{64}$/.test(id))await store.revoke(await digest(id),now()); }
  };
}
