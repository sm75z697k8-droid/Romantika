import {readCookie,digest,clearCookie,randomId} from '../auth/session.mjs';
import {readBody} from '../profile/handler.mjs';
const json=(data,status=200,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export function isDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.slice(0,4)<'1900'||value.slice(0,4)>'9999')return false;
 const t=Date.parse(value+'T00:00:00Z');
 return Number.isFinite(t)&&new Date(t).toISOString().slice(0,10)===value;
}
export function localToday(now){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now*1000));
 const get=type=>parts.find(p=>p.type===type).value;
 return get('year')+'-'+get('month')+'-'+get('day');
}
export function validateWorkspace(body,now){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!Object.hasOwn(body,'anniversary')||!Object.hasOwn(body,'weddingDate'))return null;
 const {anniversary,weddingDate}=body;
 if(anniversary!==null&&(!isDate(anniversary)||anniversary>localToday(now)))return null;
 if(weddingDate!==null&&!isDate(weddingDate))return null;
 if(anniversary&&weddingDate&&weddingDate<anniversary)return null;
 return {anniversary,weddingDate};
}
const guard="EXISTS (SELECT 1 FROM auth_sessions s JOIN auth_allowed_users u ON u.subject=s.subject AND u.enabled=1 WHERE s.session_hash=? AND s.subject=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?)";
export function createWorkspaceStore(db){
 return {
  async canCreate(subject,hash,now){
   // This deployment is a single private couple space. Existing owners may edit;
   // additional approved accounts must join, not create a separate workspace.
   return !!(await db.prepare("SELECT 1 AS allowed WHERE "+guard+" AND (NOT EXISTS (SELECT 1 FROM workspaces) OR EXISTS (SELECT 1 FROM workspaces WHERE owner_id=?))").bind(hash,subject,now,now,subject).first());
  },
  async read(subject,hash,now){
   return await db.prepare('SELECT w.anniversary,w.wedding_date AS weddingDate,m.role,(SELECT p.display_name FROM workspace_members other JOIN profiles p ON p.user_id=other.user_id JOIN auth_allowed_users u ON u.subject=other.user_id AND u.enabled=1 WHERE other.workspace_id=m.workspace_id AND other.user_id<>m.user_id LIMIT 1) AS partnerName FROM workspace_members m JOIN workspaces w ON w.id=m.workspace_id WHERE m.user_id=? AND '+guard).bind(subject,hash,subject,now,now).first();
  },
  async updateDates(subject,hash,dates,expected,now){
   // Check membership, session and both expected dates in the same write.
   // Each user has one membership. Never accept a role or workspace ID from the client.
   return await db.prepare(`
    UPDATE workspaces SET anniversary=?,wedding_date=?,updated_at=?
    WHERE ${guard}
      AND EXISTS (
       SELECT 1 FROM workspace_members m
       WHERE m.workspace_id=workspaces.id AND m.user_id=?
         AND ((m.role='owner' AND m.user_id=workspaces.owner_id)
           OR (m.role='partner' AND m.user_id<>workspaces.owner_id))
      )
      AND anniversary IS ? AND wedding_date IS ?
    RETURNING anniversary,wedding_date AS weddingDate,
              CASE WHEN owner_id=? THEN 'owner' ELSE 'partner' END AS role
   `).bind(dates.anniversary,dates.weddingDate,now,hash,subject,now,now,subject,
           expected.anniversary,expected.weddingDate,subject).first();
  },
  async save(subject,hash,dates,now){
   // The INSERT trigger creates owner membership and advances progress in the same transaction.
   // Partners may only edit shared dates through the conditional PATCH path.
   return await db.prepare("INSERT INTO workspaces(id,owner_id,anniversary,wedding_date,created_at,updated_at) SELECT ?,?,?,?,?,? WHERE "+guard+" AND (NOT EXISTS (SELECT 1 FROM workspaces) OR EXISTS (SELECT 1 FROM workspaces WHERE owner_id=?)) AND EXISTS (SELECT 1 FROM profiles WHERE user_id=?) AND NOT EXISTS (SELECT 1 FROM workspace_members WHERE user_id=? AND role<>'owner') ON CONFLICT(owner_id) DO UPDATE SET anniversary=excluded.anniversary,wedding_date=excluded.wedding_date,updated_at=excluded.updated_at WHERE EXISTS (SELECT 1 FROM workspace_members WHERE user_id=excluded.owner_id AND workspace_id=workspaces.id AND role='owner') RETURNING anniversary,wedding_date AS weddingDate,'owner' AS role").bind(randomId(),subject,dates.anniversary,dates.weddingDate,now,now,hash,subject,now,now,subject,subject,subject).first();
  }
 };
}
export function createWorkspaceHandler({origin,sessions,store,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{
  try{
   const url=new URL(request.url);
   if(url.origin!==origin||url.pathname!=='/api/workspace')return json({error:'forbidden'},403);
   if(!['GET','PUT','PATCH'].includes(request.method))return json({error:'method_not_allowed'},405);
   if(request.method!=='GET'&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site'))return json({error:'forbidden'},403);
   const id=readCookie(request),identity=await sessions.authenticate(id);
   if(!id||!identity?.subject)return json({error:'unauthorized'},401,true);
   const hash=await digest(id),t=now();
   if(request.method==='GET')return json({workspace:await store.read(identity.subject,hash,t)??null});
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
   const body=await readBody(request);
   if(request.method==='PATCH'){
    if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==2||!Object.hasOwn(body,'dates')||!Object.hasOwn(body,'expected'))return json({error:'invalid_request'},400);
    const dates=validateWorkspace(body.dates,t),expected=validateWorkspace(body.expected,t);
    if(!dates||!expected)return json({error:'invalid_dates'},400);
    const saved=await store.updateDates(identity.subject,hash,dates,expected,now());
    if(saved)return json({workspace:saved});
    const current=await store.read(identity.subject,hash,now());
    if(current?.role!=='owner'&&current?.role!=='partner')return json({error:'not_permitted'},403);
    return json({error:'milestones_changed',workspace:current},409);
   }
   const dates=validateWorkspace(body,t);
   if(!dates)return json({error:'invalid_dates'},400);
   const saved=await store.save(identity.subject,hash,dates,now());
   if(!saved)return json({error:'not_permitted'},403);
   return json({workspace:saved});
  }catch{return json({error:'unavailable'},503);}
 };
}
