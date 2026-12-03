import {readCookie,digest,clearCookie,randomId} from '../auth/session.mjs';
import {readBody} from '../profile/handler.mjs';
const json=(data,status=200,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export const normalizeEmail=value=>typeof value==='string'&&value.trim().length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())?value.trim().toLowerCase():null;
const guard="EXISTS (SELECT 1 FROM auth_sessions s JOIN auth_allowed_users u ON u.subject=s.subject AND u.enabled=1 WHERE s.session_hash=? AND s.subject=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?)";
// A completed activation grants only its verified subject and exact invitation ID.
const activationProof="EXISTS (SELECT 1 FROM auth_activations a WHERE a.invitation_id=workspace_invitations.invitation_id AND a.subject=? AND a.recipient_email=workspace_invitations.recipient_email AND a.state='completed')";
const owner="SELECT workspace_id FROM workspace_members WHERE user_id=? AND role='owner'";
const projection='invitation_id AS id,recipient_email AS email,created_at AS createdAt,expires_at AS expiresAt,revoked_at AS revokedAt,accepted_at AS acceptedAt';
const status=(row,t)=>row?{id:row.id,email:row.email,createdAt:row.createdAt,expiresAt:row.expiresAt,status:row.acceptedAt!==null?'connected':row.revokedAt!==null?'revoked':row.expiresAt<=t?'expired':'pending'}:null;
export function createInvitationStore(db){
 return {
  async read(subject,hash,t){
   const row=await db.prepare("SELECT "+projection+" FROM workspace_invitations WHERE workspace_id=("+owner+") AND "+guard).bind(subject,hash,subject,t,t).first();
   return status(row,t);
  },
  async progress(subject,hash,id,t){
   const row=await db.prepare("SELECT EXISTS (SELECT 1 FROM auth_activations a JOIN auth_allowed_users u ON u.subject=a.subject AND u.enabled=1 WHERE a.invitation_id=i.invitation_id AND a.recipient_email=i.recipient_email AND a.state='completed') AS activated,e.state AS emailStatus,e.attempted_at AS attemptedAt FROM workspace_invitations i LEFT JOIN invitation_email_progress e ON e.invitation_id=i.invitation_id WHERE i.invitation_id=? AND i.workspace_id=("+owner+") AND "+guard).bind(id,subject,hash,subject,t,t).first();
   if(!row)return null;
   const cooldown=await db.prepare("SELECT MAX(expires_at) AS retryAt FROM auth_rate_limits WHERE expires_at>? AND (bucket=? OR (bucket=? AND attempts>=5))").bind(t,await digest('invite-email-cooldown:'+subject),await digest('invite-email-daily:'+subject)).first();
   return {activated:!!row.activated,emailStatus:row.emailStatus??null,attemptedAt:row.attemptedAt??null,retryAt:cooldown?.retryAt??null};
  },
  async beginEmail(subject,hash,id,attempt,t){
   const row=await db.prepare("INSERT INTO invitation_email_progress(invitation_id,attempt_id,attempted_at,state) SELECT i.invitation_id,?,?,'unknown' FROM workspace_invitations i WHERE i.invitation_id=? AND i.workspace_id=("+owner+") AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND "+guard+" ON CONFLICT(invitation_id) DO UPDATE SET attempt_id=excluded.attempt_id,attempted_at=excluded.attempted_at,state='unknown' RETURNING attempt_id").bind(attempt,t,id,subject,t,hash,subject,t,t).first();
   return !!row;
  },
  async finishEmail(id,attempt,state){
   await db.prepare("UPDATE invitation_email_progress SET state=? WHERE invitation_id=? AND attempt_id=? RETURNING invitation_id").bind(state,id,attempt).first();
  },
  async create(subject,hash,email,tokenHash,id,t){
   const row=await db.prepare("INSERT INTO workspace_invitations(workspace_id,invitation_id,token_hash,recipient_email,created_at,expires_at) SELECT m.workspace_id,?,?,?,?,? FROM workspace_members m WHERE m.user_id=? AND m.role='owner' AND "+guard+" AND NOT EXISTS (SELECT 1 FROM workspace_members p WHERE p.workspace_id=m.workspace_id AND p.role='partner') ON CONFLICT(workspace_id) DO UPDATE SET invitation_id=excluded.invitation_id,token_hash=excluded.token_hash,recipient_email=excluded.recipient_email,created_at=excluded.created_at,expires_at=excluded.expires_at,revoked_at=NULL,accepted_at=NULL,accepted_by=NULL WHERE workspace_invitations.accepted_at IS NULL RETURNING "+projection).bind(id,tokenHash,email,t,t+86400,subject,hash,subject,t,t).first();
   return status(row,t);
  },
  async emailRecipient(subject,hash,id,t){
   // Only the owner of the current live invitation may request activation; never accept a client email.
   const row=await db.prepare("SELECT i.recipient_email AS email FROM workspace_invitations i JOIN workspaces w ON w.id=i.workspace_id WHERE i.invitation_id=? AND w.owner_id=? AND i.workspace_id=("+owner+") AND i.accepted_at IS NULL AND i.revoked_at IS NULL AND i.expires_at>? AND "+guard+" AND NOT EXISTS (SELECT 1 FROM workspace_members m WHERE m.workspace_id=w.id AND m.role='partner') AND NOT EXISTS (SELECT 1 FROM auth_allowed_users u WHERE u.subject<>w.owner_id AND u.enabled=1)").bind(id,subject,subject,t,hash,subject,t,t).first();
   return row?.email??null;
  },
  async revoke(subject,hash,id,t){
   const row=await db.prepare("UPDATE workspace_invitations SET revoked_at=? WHERE invitation_id=? AND workspace_id=("+owner+") AND "+guard+" AND accepted_at IS NULL AND revoked_at IS NULL RETURNING "+projection).bind(t,id,subject,hash,subject,t,t).first();
   return status(row,t);
  },
  async finish(subject,hash,t){
   return !!await db.prepare("UPDATE profiles SET onboarding_step=3,updated_at=? WHERE user_id=? AND "+guard+" AND EXISTS (SELECT 1 FROM workspace_members WHERE user_id=profiles.user_id) RETURNING onboarding_step").bind(t,subject,hash,subject,t,t).first();
  },
  async preview(subject,hash,email,tokenHash,t,activated=false){
   // Do not disclose existence, expiry or inviter identity to an unrelated account.
   const row=await db.prepare("SELECT CASE WHEN expires_at>? AND revoked_at IS NULL AND accepted_at IS NULL THEN p.display_name ELSE NULL END AS displayName,CASE WHEN expires_at<=? AND revoked_at IS NULL AND accepted_at IS NULL THEN 'expired' WHEN expires_at>? AND revoked_at IS NULL AND accepted_at IS NULL THEN 'verified' ELSE 'unavailable' END AS status,expires_at AS expiresAt,invitation_id AS invitationId FROM workspace_invitations JOIN workspaces w ON w.id=workspace_invitations.workspace_id JOIN profiles p ON p.user_id=w.owner_id WHERE "+(activated?activationProof:"token_hash=?")+" AND recipient_email=? AND "+guard+" AND EXISTS (SELECT 1 FROM profiles WHERE user_id=?) AND NOT EXISTS (SELECT 1 FROM workspace_members WHERE user_id=?) AND NOT EXISTS (SELECT 1 FROM workspace_members WHERE workspace_id=workspace_invitations.workspace_id AND role='partner') AND EXISTS (SELECT 1 FROM workspaces w JOIN auth_allowed_users u ON u.subject=w.owner_id AND u.enabled=1 JOIN workspace_members m ON m.user_id=w.owner_id AND m.workspace_id=w.id AND m.role='owner' WHERE w.id=workspace_invitations.workspace_id AND w.owner_id<>?)").bind(t,t,t,activated?subject:tokenHash,email,hash,subject,t,t,subject,subject,subject).first();
   if(row?.status==='verified'&&typeof row.displayName==='string')return {status:'verified',displayName:row.displayName,expiresAt:row.expiresAt,...(activated?{invitationId:row.invitationId}:{})};
   return row?.status==='expired'?{status:'expired'}:{status:'unavailable'};
  },
  async accept(subject,hash,email,tokenHash,t,activated=false){
   // A single conditional statement and its trigger atomically consume the invite and create the unique partner membership.
   const row=await db.prepare("UPDATE workspace_invitations SET accepted_at=?,accepted_by=? WHERE "+(activated?"invitation_id=? AND "+activationProof:"token_hash=?")+" AND recipient_email=? AND expires_at>? AND accepted_at IS NULL AND revoked_at IS NULL AND "+guard+" AND EXISTS (SELECT 1 FROM profiles WHERE user_id=?) AND NOT EXISTS (SELECT 1 FROM workspace_members WHERE user_id=?) AND NOT EXISTS (SELECT 1 FROM workspace_members WHERE workspace_id=workspace_invitations.workspace_id AND role='partner') AND EXISTS (SELECT 1 FROM workspaces w JOIN auth_allowed_users u ON u.subject=w.owner_id AND u.enabled=1 JOIN workspace_members m ON m.user_id=w.owner_id AND m.workspace_id=w.id AND m.role='owner' WHERE w.id=workspace_invitations.workspace_id AND w.owner_id<>?) RETURNING invitation_id").bind(t,subject,tokenHash,...(activated?[subject]:[]),email,t,hash,subject,t,t,subject,subject,subject).first();
   return !!row;
  },
  async connected(subject,hash,t){
   return await db.prepare("SELECT p.display_name AS displayName FROM workspace_members self JOIN workspace_members other ON other.workspace_id=self.workspace_id AND other.user_id<>self.user_id JOIN profiles p ON p.user_id=other.user_id JOIN auth_allowed_users u ON u.subject=other.user_id AND u.enabled=1 WHERE self.user_id=? AND "+guard).bind(subject,hash,subject,t,t).first();
  }
 };
}
export function createInvitationHandler({origin,sessions,store,rateStore,emailProvider=null,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{
  try{
   const url=new URL(request.url),path=url.pathname,action=path.split('/').pop();
   if(url.origin!==origin)return json({error:'forbidden'},403);
   if(!['invitation','create','revoke','finish','accept','preview','email','activated-preview','activated-accept'].includes(action)||!/^\/api\/invitation(?:\/(?:create|revoke|finish|accept|preview|email|activated-preview|activated-accept))?$/.test(path))return json({error:'not_found'},404);
   const reading=action==='invitation';
   if(request.method!==(reading?'GET':'POST'))return json({error:'method_not_allowed'},405);
   if(!reading&&(request.headers.get('origin')!==origin||request.headers.get('sec-fetch-site')==='cross-site'))return json({error:'forbidden'},403);
   const id=readCookie(request),identity=await sessions.authenticate(id);
   if(!id||!identity?.subject)return json({error:'unauthorized'},401,true);
   const subject=identity.subject,hash=await digest(id),t=now();
   if(reading){const invitation=await store.read(subject,hash,t);return json({invitation,progress:invitation&&store.progress?await store.progress(subject,hash,invitation.id,t):null,partner:await store.connected(subject,hash,t)??null,serverTime:t,emailEnabled:!!emailProvider&&!!rateStore});}
   if(rateStore&&await rateStore.rate(await digest('invite:'+subject),t,300)>15)return json({error:'rate_limited'},429);
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
   const body=await readBody(request);
   if(!body||typeof body!=='object'||Array.isArray(body))return json({error:'invalid_request'},400);
   const keys=Object.keys(body);
   if(action==='create'){
    const email=normalizeEmail(body.email),own=normalizeEmail(identity.email);
    if(keys.length!==1||!email||!own||email===own)return json({error:'invalid_recipient'},400);
    const token=randomId(),invitation=await store.create(subject,hash,email,await digest(token),randomId(),now());
    return invitation?json({invitation,token,serverTime:now()}):json({error:'not_permitted'},403);
   }
   if(action==='email'){
    if(keys.length!==1||typeof body.id!=='string'||! /^[0-9a-f]{64}$/.test(body.id))return json({error:'invalid_request'},400);
    if(!emailProvider||!rateStore)return json({error:'email_not_configured'},503);
    const recipient=await store.emailRecipient(subject,hash,body.id,now());
    if(!recipient||recipient===normalizeEmail(identity.email))return json({error:'not_permitted'},403);
    // Durable atomic rate counters: same owner across devices, independent of invitation replacement.
    if(await rateStore.rate(await digest('invite-email-cooldown:'+subject),now(),120)>1)return json({error:'rate_limited'},429);
    if(await rateStore.rate(await digest('invite-email-daily:'+subject),now(),86400)>5)return json({error:'rate_limited'},429);
    // Recheck after reservations; no automatic retry or provider-side account deletion.
    if(await store.emailRecipient(subject,hash,body.id,now())!==recipient)return json({error:'not_permitted'},403);
    const attempt=randomId();
    if(!await store.beginEmail(subject,hash,body.id,attempt,now()))return json({error:'not_permitted'},403);
    const result=await emailProvider(recipient);
    const emailStatus=['submitted','account_exists','rate_limited','failed','unknown'].includes(result)?result:'unknown';
    await store.finishEmail(body.id,attempt,emailStatus);
    return json({emailStatus});
   }
   if(action==='revoke'){
    if(keys.length!==1||typeof body.id!=='string'||! /^[0-9a-f]{64}$/.test(body.id))return json({error:'invalid_request'},400);
    const invitation=await store.revoke(subject,hash,body.id,now());
    return invitation?json({invitation,serverTime:now()}):json({error:'not_permitted'},409);
   }
   if(action==='finish'){
    if(keys.length)return json({error:'invalid_request'},400);
    return await store.finish(subject,hash,now())?json({ok:true}):json({error:'not_permitted'},403);
   }
   if(action==='activated-preview'||action==='activated-accept'){
    const email=normalizeEmail(identity.email);
    if(!email)return json({error:'invitation_unavailable'},403);
    if(action==='activated-preview'){
     if(keys.length)return json({error:'invalid_request'},400);
     return json({preview:await store.preview(subject,hash,email,null,now(),true),serverTime:now()});
    }
    if(keys.length!==1||typeof body.id!=='string'||! /^[0-9a-f]{64}$/.test(body.id))return json({error:'invalid_request'},400);
    return await store.accept(subject,hash,email,body.id,now(),true)?json({ok:true}):json({error:'invitation_unavailable'},403);
   }
   if(keys.length!==1||typeof body.token!=='string'||! /^[0-9a-f]{64}$/.test(body.token))return json({error:'invalid_request'},400);
   const email=normalizeEmail(identity.email);
   if(!email)return json({error:'invitation_unavailable'},403);
   const tokenHash=await digest(body.token);
   if(action==='preview')return json({preview:await store.preview(subject,hash,email,tokenHash,now()),serverTime:now()});
   return await store.accept(subject,hash,email,tokenHash,now())?json({ok:true}):json({error:'invitation_unavailable'},403);
  }catch{return json({error:'unavailable'},503);}
 };
}
