// Server-only session primitive. No browser imports.
const encoder = new TextEncoder();
const decoder = new TextDecoder();
export const COOKIE_NAME = '__Host-romantika_session';
const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2,'0')).join('');
const unhex = value => {
  if (typeof value !== 'string' || !/^(?:[0-9a-f]{2})+$/.test(value)) throw Error('Invalid encoding');
  return Uint8Array.from(value.match(/../g), x=>parseInt(x,16));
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
export function createSessions({store,vault,verifyIdentity,now=()=>Math.floor(Date.now()/1000)}) {
  return {
    async start(identity,oldId=null) {
      if(!identity?.subject||!identity.accessToken||!Number.isFinite(identity.expiresIn)||!(await store.allowed(identity.subject)))return null;
      const created=now(), expires=created+Math.min(3600,Math.floor(identity.expiresIn)-30);
      if(expires<=created)return null;
      const id=randomId(),hash=await digest(id);
      // Stage A: access-token-bounded session. No refresh token retained until refresh rotation is tested.
      const encrypted=await vault.seal({accessToken:identity.accessToken},hash+':'+identity.subject);
      await store.replace(oldId?await digest(oldId):null,{session_hash:hash,subject:identity.subject,encrypted_credentials:encrypted,created_at:created,expires_at:expires,idle_expires_at:Math.min(expires,created+1800)});
      return {id,maxAge:expires-created};
    },
    async authenticate(id) {
      if(!id||!/^[0-9a-f]{64}$/.test(id))return null;
      const hash=await digest(id),row=await store.find(hash),t=now();
      if(!row||row.revoked_at!==null||row.expires_at<=t||row.idle_expires_at<=t||!(await store.allowed(row.subject)))return null;
      const creds=await vault.open(row.encrypted_credentials,hash+':'+row.subject);
      const identity=await verifyIdentity(creds.accessToken);
      if(!identity||identity.subject!==row.subject)return null;
      const checkedAt=now();
      if(checkedAt>=row.expires_at||checkedAt>=row.idle_expires_at)return null;
      // Conditional touch rechecks revocation and allowlist after the provider call.
      if(!(await store.touch(hash,checkedAt,Math.min(row.expires_at,checkedAt+1800))))return null;
      return {subject:row.subject,...(typeof identity.email==='string'&&identity.email?{email:identity.email}:{})};
    },
    async logout(id) { if(id&&/^[0-9a-f]{64}$/.test(id))await store.revoke(await digest(id),now()); }
  };
}
