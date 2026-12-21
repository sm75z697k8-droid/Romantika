import {readCookie,digest,randomId} from '../auth/session.mjs';
import {isDate,localToday} from '../workspace/handler.mjs';
import {readBounded,sanitizeJpeg} from './image.mjs';
import {beginMutation,endMutation} from './gate.mjs';
const HEX=/^[a-f0-9]{64}$/;
const headers={'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','cross-origin-resource-policy':'same-origin'};
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
const guard="EXISTS (SELECT 1 FROM auth_sessions s JOIN auth_allowed_users u ON u.subject=s.subject AND u.enabled=1 WHERE s.session_hash=? AND s.subject=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?)";
// Conservative launch cap (decimal bytes); archive support remains 5 GB.
export const JOURNEY_LAUNCH_BYTES=1000000000;
export function createJourneyStore(db,{quota=JOURNEY_LAUNCH_BYTES,maxPhotos=20000,maxHourlyUploads=120}={}){
 const args=(subject,hash,now)=>[hash,subject,now,now];
 return {
  beginMutation:now=>beginMutation(db,now),
  endMutation:id=>endMutation(db,id),
  async membership(subject,hash,now){return db.prepare('SELECT workspace_id FROM workspace_members WHERE user_id=? AND '+guard).bind(subject,...args(subject,hash,now)).first()},
  async reserve(subject,hash,entry,now){
   const id=randomId(),key='journey/v1/'+id+'.jpg';
   // Single guarded statement counts pending and ready reservations alike.
   await db.prepare(`INSERT INTO journey_photos(id,workspace_id,author_id,request_key,memory_date,object_key,sha256,byte_size,width,height,state,created_at)
    SELECT ?,m.workspace_id,m.user_id,?,?,?,?,?,?,?,'pending',? FROM workspace_members m
    WHERE m.user_id=? AND ${guard}
    AND (SELECT COALESCE(SUM(byte_size),0) FROM journey_photos WHERE workspace_id=m.workspace_id AND purged_at IS NULL)+?<=?
    AND (SELECT count(*) FROM journey_photos WHERE workspace_id=m.workspace_id)<?
    AND (SELECT count(*) FROM journey_photos WHERE workspace_id=m.workspace_id AND author_id=m.user_id AND created_at>?)<?
    ON CONFLICT(workspace_id,author_id,request_key) DO NOTHING`).bind(id,entry.requestKey,entry.date,key,entry.sha256,entry.bytes,entry.width,entry.height,now,subject,...args(subject,hash,now),entry.bytes,quota,maxPhotos,now-3600,maxHourlyUploads).run();
   return db.prepare('SELECT p.* FROM journey_photos p JOIN workspace_members m ON m.workspace_id=p.workspace_id AND m.user_id=? WHERE p.author_id=? AND p.request_key=? AND '+guard).bind(subject,subject,entry.requestKey,...args(subject,hash,now)).first();
  },
  async ready(subject,hash,id,now){
   return db.prepare(`UPDATE journey_photos SET state='ready' WHERE id=? AND author_id=? AND deleted_at IS NULL AND ${guard} AND EXISTS(SELECT 1 FROM workspace_members m WHERE m.workspace_id=journey_photos.workspace_id AND m.user_id=?) RETURNING id`).bind(id,subject,...args(subject,hash,now),subject).first();
  },
  async editDay(subject,hash,entry,now){
   return db.prepare(`INSERT INTO journey_days(workspace_id,memory_date,title,note,cover_id,revision)
    SELECT m.workspace_id,?,?,?,?,1 FROM workspace_members m WHERE m.user_id=? AND ${guard}
    AND EXISTS(SELECT 1 FROM journey_photos p WHERE p.workspace_id=m.workspace_id AND p.memory_date=? AND p.state='ready' AND p.deleted_at IS NULL)
    AND (? IS NULL OR EXISTS(SELECT 1 FROM journey_photos p WHERE p.workspace_id=m.workspace_id AND p.memory_date=? AND p.id=? AND p.state='ready' AND p.deleted_at IS NULL))
    AND COALESCE((SELECT revision FROM journey_days d WHERE d.workspace_id=m.workspace_id AND d.memory_date=?),0)=?
    ON CONFLICT(workspace_id,memory_date) DO UPDATE SET title=excluded.title,note=excluded.note,cover_id=excluded.cover_id,revision=journey_days.revision+1
    WHERE journey_days.revision=? RETURNING memory_date AS date,title,note,cover_id AS coverId,revision`).bind(entry.date,entry.title,entry.note,entry.coverId,subject,...args(subject,hash,now),entry.date,entry.coverId,entry.date,entry.coverId,entry.date,entry.expectedRevision,entry.expectedRevision).first();
  },
  async editCaption(subject,hash,entry,now){
   return db.prepare(`UPDATE journey_photos SET caption=?,revision=revision+1 WHERE id=? AND author_id=? AND revision=? AND state='ready' AND deleted_at IS NULL AND ${guard} AND EXISTS(SELECT 1 FROM workspace_members m WHERE m.workspace_id=journey_photos.workspace_id AND m.user_id=?) RETURNING id,caption,revision`).bind(entry.caption,entry.id,subject,entry.expectedRevision,...args(subject,hash,now),subject).first();
  },
  async movePhoto(subject,hash,entry,now){
   if(entry.action!=='move')return null;
   return db.prepare(`UPDATE journey_photos SET memory_date=?,revision=revision+1
    WHERE id=? AND author_id=? AND revision=? AND state='ready' AND deleted_at IS NULL AND ${guard}
    AND EXISTS(SELECT 1 FROM workspace_members m WHERE m.workspace_id=journey_photos.workspace_id AND m.user_id=?)
    RETURNING id,memory_date AS date,revision`).bind(entry.date,entry.id,subject,entry.expectedRevision,...args(subject,hash,now),subject).first();
  },
  async list(subject,hash,now,after){
   const r=await db.prepare(`SELECT p.id,p.memory_date AS date,p.width,p.height,p.caption,p.revision,(p.author_id=m.user_id) AS canEdit,profiles.display_name AS author,COALESCE(d.title,'') AS title,COALESCE(d.note,'') AS note,d.cover_id AS coverId,COALESCE(d.revision,0) AS dayRevision FROM journey_photos p JOIN workspace_members m ON m.workspace_id=p.workspace_id AND m.user_id=? JOIN profiles ON profiles.user_id=p.author_id LEFT JOIN journey_days d ON d.workspace_id=p.workspace_id AND d.memory_date=p.memory_date WHERE p.state='ready' AND p.deleted_at IS NULL AND ${guard} AND (p.memory_date>? OR (p.memory_date=? AND p.id>?)) ORDER BY p.memory_date,p.id LIMIT 101`).bind(subject,...args(subject,hash,now),after.date,after.date,after.id).all();
   return r.results;
  },
  async photo(subject,hash,id,now){return db.prepare('SELECT p.* FROM journey_photos p JOIN workspace_members m ON m.workspace_id=p.workspace_id AND m.user_id=? WHERE p.id=? AND p.state=\'ready\' AND p.deleted_at IS NULL AND '+guard).bind(subject,id,...args(subject,hash,now)).first()}
 };
}
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
export function createJourneyHandler({enabled,origin,sessions,store,bucket,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{
  let lease=null;
  try{
   if(!enabled||!bucket||!store)return json({error:'journey_not_enabled'},503);
   const url=new URL(request.url);if(url.origin!==origin)return json({error:'forbidden'},403);
   const match=/^\/api\/journey\/photo\/([a-f0-9]{64})$/.exec(url.pathname);
   if(url.pathname!=='/api/journey'&&!match)return json({error:'not_found'},404);
   if(request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
   if(!['GET','POST','PATCH'].includes(request.method)||match&&request.method!=='GET')return json({error:'method_not_allowed'},405);
   if(request.method!=='GET'&&request.headers.get('origin')!==origin)return json({error:'forbidden'},403);
   const cookie=readCookie(request),identity=cookie&&await sessions.authenticate(cookie);
   if(!identity?.subject)return json({error:'unauthorized'},401);
   const subject=identity.subject,hash=await digest(cookie);
   if(!await store.membership(subject,hash,now()))return json({error:'not_permitted'},403);
   if(match){
    const row=await store.photo(subject,hash,match[1],now());if(!row)return json({error:'not_found'},404);
    const object=await bucket.get(row.object_key);
    if(!object||object.size!==row.byte_size||object.customMetadata?.sha256!==row.sha256)return json({error:'photo_unavailable'},503);
    // Recheck after object retrieval; revocation must not expose a buffered photo.
    if(!await store.photo(subject,hash,match[1],now()))return json({error:'not_found'},404);
    return new Response(object.body,{headers:{...headers,'content-type':'image/jpeg','content-length':String(row.byte_size),'content-security-policy':"default-src 'none'; sandbox"}});
   }
   if(request.method==='GET'){
    const cursor=url.searchParams.get('after'),after=cursor?{date:cursor.slice(0,10),id:cursor.slice(11)}:{date:'',id:''};
    if(cursor&&(!isDate(after.date)||cursor[10]!==':'||!HEX.test(after.id)))return json({error:'invalid_cursor'},400);
    const rows=await store.list(subject,hash,now(),after);if(!await store.membership(subject,hash,now()))return json({error:'not_permitted'},403);
    const items=rows.slice(0,100),last=items.at(-1);return json({photos:items.map(p=>({...p,src:'/api/journey/photo/'+p.id})),next:rows.length>100?last.date+':'+last.id:null});
   }
   let body;
   if(request.method==='PATCH'){
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
    const raw=await readBounded(request,16384);if(!raw)return json({error:'invalid_request'},413);
    try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(raw))}catch{return json({error:'invalid_request'},400)}
    if(!body||typeof body!=='object'||Array.isArray(body)||!Number.isSafeInteger(body.expectedRevision)||body.expectedRevision<0||body.expectedRevision>=Number.MAX_SAFE_INTEGER)return json({error:'invalid_request'},400);
    // J5.5 launch has no photo deletion path, even for an older client.
    if(body.action==='delete')return json({error:'photo_deletion_disabled'},403);
   }
   // Acquire a durable lease before any metadata or object mutation.
   lease=await store.beginMutation(now());if(!lease)return json({error:'journey_maintenance'},503);
   if(!await store.membership(subject,hash,now()))return json({error:'not_permitted'},403);
   if(request.method==='PATCH'){
    const validText=(v,max)=>typeof v==='string'&&Array.from(v).length<=max&&!v.includes('\u0000');
    let saved;
    if(body.action==='day'&&Object.keys(body).length===6&&isDate(body.date)&&body.date<=localToday(now())&&validText(body.title,100)&&validText(body.note,2000)&&(body.coverId===null||typeof body.coverId==='string'&&HEX.test(body.coverId))){
     saved=await store.editDay(subject,hash,body,now());
    }else if(body.action==='caption'&&Object.keys(body).length===4&&typeof body.id==='string'&&HEX.test(body.id)&&validText(body.caption,500)){
     saved=await store.editCaption(subject,hash,body,now());
    }else if(body.action==='move'&&Object.keys(body).length===4&&typeof body.id==='string'&&HEX.test(body.id)&&isDate(body.date)&&body.date<=localToday(now())){
     saved=await store.movePhoto(subject,hash,body,now());
    }else return json({error:'invalid_request'},400);
    return saved?json({saved}):json({error:'memory_changed_or_not_permitted'},409);
   }
   const date=url.searchParams.get('date'),requestKey=request.headers.get('x-journey-request');
   if(!isDate(date)||date>localToday(now())||!HEX.test(requestKey??''))return json({error:'invalid_request'},400);
   if(request.headers.get('content-type')!=='image/jpeg')return json({error:'unsupported_image'},415);
   const raw=await readBounded(request);if(!raw)return json({error:'image_too_large'},413);
   const image=sanitizeJpeg(raw);if(!image)return json({error:'invalid_image'},422);
   const checksum=hex(await crypto.subtle.digest('SHA-256',image.bytes));
   const row=await store.reserve(subject,hash,{date,requestKey,sha256:checksum,bytes:image.bytes.length,width:image.width,height:image.height},now());
   if(!row)return json({error:'quota_or_access_denied'},409);
   if(row.deleted_at!==null)return json({error:'request_retired'},409);
   if(row.memory_date!==date||row.sha256!==checksum||row.byte_size!==image.bytes.length)return json({error:'request_conflict'},409);
   // Same request key + sanitized bytes is idempotent. Never overwrite an object.
   let object=await bucket.head(row.object_key);
   if(!object){object=await bucket.put(row.object_key,image.bytes,{onlyIf:{etagDoesNotMatch:'*'},sha256:checksum,httpMetadata:{contentType:'image/jpeg',cacheControl:'no-store, private'},customMetadata:{sha256:checksum}});if(!object)object=await bucket.head(row.object_key)}
   if(!object||object.size!==row.byte_size||object.customMetadata?.sha256!==checksum)return json({error:'upload_unconfirmed'},503);
   if(!await store.ready(subject,hash,row.id,now()))return json({error:'upload_unconfirmed'},503);
   return json({id:row.id,date:row.memory_date},row.state==='ready'?200:201);
  }catch{return json({error:'journey_unavailable'},503)}finally{if(lease)try{await store.endMutation(lease)}catch{/* uncertain lease blocks maintenance until reviewed */}}
 };
}
