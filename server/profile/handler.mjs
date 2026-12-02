import {readCookie,digest,clearCookie} from '../auth/session.mjs';
const json=(data,status=200,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export function validateProfile(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['displayName','locale'].includes(k)))return null;
  if(typeof body.displayName!=='string'||!['en','ms'].includes(body.locale))return null;
  const displayName=body.displayName.normalize('NFC').trim().replace(/\s+/gu,' ');
  if(!displayName||Array.from(displayName).length>60||/[\p{Cc}\p{Cf}]/u.test(displayName)||!/[\p{L}\p{N}]/u.test(displayName))return null;
  return {displayName,locale:body.locale};
}
export async function readBody(request){
  const reader=request.body?.getReader();if(!reader)return null;
  const chunks=[];let size=0;
  while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return null;}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{return null;}
}
export function createProfileStore(db){
  const projection='display_name AS displayName, locale, onboarding_step AS completedChapters';
  return {
    async read(subject,hash,now){
      return await db.prepare('SELECT '+projection+' FROM profiles p WHERE p.user_id=? AND EXISTS (SELECT 1 FROM auth_sessions s JOIN auth_allowed_users u ON u.subject=s.subject AND u.enabled=1 WHERE s.session_hash=? AND s.subject=p.user_id AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?)').bind(subject,hash,now,now).first();
    },
    async save(subject,hash,profile,now){
      // Check session and allowlist again atomically with the write. No client-supplied identity or progress.
      return await db.prepare('INSERT INTO profiles(user_id,display_name,locale,onboarding_step,created_at,updated_at) SELECT ?,?,?,1,?,? WHERE EXISTS (SELECT 1 FROM auth_sessions s JOIN auth_allowed_users u ON u.subject=s.subject AND u.enabled=1 WHERE s.session_hash=? AND s.subject=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,locale=excluded.locale,updated_at=excluded.updated_at RETURNING '+projection).bind(subject,profile.displayName,profile.locale,now,now,hash,subject,now,now).first();
    }
  };
}
export function createProfileHandler({origin,sessions,store,workspaceStore,now=()=>Math.floor(Date.now()/1000)}){
  return async request=>{
    try{
      if(new URL(request.url).origin!==origin||new URL(request.url).pathname!=='/api/profile')return json({error:'forbidden'},403);
      if(!['GET','PUT'].includes(request.method))return json({error:'method_not_allowed'},405);
      if(request.method==='PUT'&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site'))return json({error:'forbidden'},403);
      const id=readCookie(request),identity=await sessions.authenticate(id);
      if(!id||!identity?.subject)return json({error:'unauthorized'},401,true);
      const hash=await digest(id);
      if(request.method==='GET'){const t=now();const profile=await store.read(identity.subject,hash,t)??null;return json({authenticated:true,profile,...(workspaceStore?{workspace:profile?await workspaceStore.read(identity.subject,hash,t)??null:null,canCreateWorkspace:await workspaceStore.canCreate(identity.subject,hash,t)}:{})});}
      if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
      const profile=validateProfile(await readBody(request));
      if(!profile)return json({error:'invalid_profile'},400);
      const saved=await store.save(identity.subject,hash,profile,now());
      if(!saved)return json({error:'unauthorized'},401,true);
      return json({profile:saved});
    }catch{return json({error:'unavailable'},503);}
  };
}
