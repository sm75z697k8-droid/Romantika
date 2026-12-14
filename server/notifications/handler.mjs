import {readCookie,digest,clearCookie} from '../auth/session.mjs';
import {readBody} from '../profile/handler.mjs';

const scope="SELECT m.workspace_id,m.user_id,m.joined_at FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 JOIN auth_sessions s ON s.subject=m.user_id WHERE m.user_id=? AND s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?";
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const flags=['contributions','corrections','showAmounts','badge'];
export function validatePreferences(v){
 if(!exact(v,[...flags,'expectedRevision'])||!flags.every(k=>typeof v[k]==='boolean')||!Number.isSafeInteger(v.expectedRevision)||v.expectedRevision<0||v.expectedRevision>=Number.MAX_SAFE_INTEGER)return null;
 return {...v};
}
export function validateReadAction(v){
 if(!exact(v,['action','eventId'])||!['read','read_through'].includes(v.action)||!token(v.eventId))return null;
 return {...v};
}
const defaults=()=>({revision:0,contributions:false,corrections:false,showAmounts:false,badge:true});
const prefProjection="p.revision,p.contributions,p.corrections,p.show_amounts AS showAmounts,p.badge";
const asPreferences=p=>p?{revision:p.revision,...Object.fromEntries(flags.map(k=>[k,p[k]===1]))}:defaults();
const recipientJoin=" JOIN workspace_members m ON m.workspace_id=p.workspace_id AND m.user_id=p.recipient_id AND m.joined_at=p.joined_at JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1";
const senderJoin=" JOIN workspace_members sender ON sender.workspace_id=e.workspace_id AND sender.user_id=e.sender_id AND sender.joined_at<=e.created_at JOIN auth_allowed_users su ON su.subject=sender.user_id AND su.enabled=1";
const eligible="e.sender_id<>p.recipient_id AND e.created_at>=p.joined_at AND ((e.kind='contribution' AND p.contributions=1 AND e.event_seq>p.contribution_after) OR (e.kind='reversal' AND p.corrections=1 AND e.event_seq>p.correction_after))";
const captureBase="INSERT INTO notification_inbox(workspace_id,recipient_id,joined_at,event_id) SELECT p.workspace_id,p.recipient_id,p.joined_at,e.event_id FROM notification_preferences p"+recipientJoin+" JOIN notification_eligible_events e ON e.workspace_id=p.workspace_id"+senderJoin;
const currentInbox=" FROM ("+scope+") s JOIN notification_preferences p ON p.workspace_id=s.workspace_id AND p.recipient_id=s.user_id AND p.joined_at=s.joined_at JOIN notification_inbox n ON n.workspace_id=p.workspace_id AND n.recipient_id=p.recipient_id AND n.joined_at=p.joined_at JOIN notification_eligible_events e ON e.workspace_id=n.workspace_id AND e.event_id=n.event_id"+senderJoin+" WHERE e.sender_id<>s.user_id AND e.created_at>=s.joined_at";

// The scheduler executes this before queue maintenance in the same D1 batch.
export function reconcileRecentStatement(db,now){
 return db.prepare(captureBase+" WHERE "+eligible+" AND e.created_at>? AND e.created_at<=? ON CONFLICT(workspace_id,recipient_id,joined_at,event_id) DO NOTHING").bind(now-86400,now);
}

export function createNotificationStore(db){
 return {
  // Internal, after the ledger transaction commits. A replay is harmless.
  // No sender or recipient identity is accepted from a browser.
  async capture(eventId){
   if(!token(eventId))throw Error('invalid event');
   await db.batch([db.prepare(captureBase+" WHERE "+eligible+" AND e.event_id=? ON CONFLICT(workspace_id,recipient_id,joined_at,event_id) DO NOTHING").bind(eventId)]);
  },
  async reconcileRecent(now){
   await db.batch([reconcileRecentStatement(db,now)]);
  },
  async read(subject,hash,now){
   const args=[subject,hash,now,now];
   // Reconcile missing inbox records from the immutable ledger, including
   // recovery from a failed post-commit capture. Never backfill before opt-in.
   const reconcile=captureBase+" JOIN ("+scope+") s ON s.workspace_id=p.workspace_id AND s.user_id=p.recipient_id AND s.joined_at=p.joined_at WHERE "+eligible+" ON CONFLICT(workspace_id,recipient_id,joined_at,event_id) DO NOTHING";
   const result=await db.batch([
    db.prepare(scope).bind(...args),
    db.prepare(reconcile).bind(...args),
    db.prepare("SELECT "+prefProjection+" FROM ("+scope+") s JOIN notification_preferences p ON p.workspace_id=s.workspace_id AND p.recipient_id=s.user_id AND p.joined_at=s.joined_at").bind(...args),
    db.prepare("SELECT n.event_id AS eventId,CASE WHEN e.kind='contribution' THEN 'contribution' ELSE 'correction' END AS kind,e.created_at AS createdAt,n.read_at AS readAt,CASE WHEN p.show_amounts=1 THEN e.amount_sen ELSE NULL END AS amountSen"+currentInbox+" ORDER BY e.event_seq DESC LIMIT 100").bind(...args),
    db.prepare("SELECT count(*) AS unread"+currentInbox+" AND n.read_at IS NULL").bind(...args)
   ]);
   if(result[0].results.length!==1)return null;
   return {preferences:asPreferences(result[2].results[0]),items:result[3].results.map(({eventId,kind,createdAt,readAt,amountSen})=>({eventId,kind,createdAt,readAt,amountSen})),unread:result[4].results[0].unread};
  },
  async updatePreferences(subject,hash,input,now){
   const v=validatePreferences(input);if(!v)return {status:'invalid'};
   const args=[subject,hash,now,now];
   const max="COALESCE((SELECT MAX(e.event_seq) FROM finance_events e WHERE e.workspace_id=s.workspace_id),0)";
   const q="INSERT INTO notification_preferences(workspace_id,recipient_id,joined_at,revision,contributions,corrections,show_amounts,badge,contribution_after,correction_after) SELECT s.workspace_id,s.user_id,s.joined_at,COALESCE(p.revision,0)+1,?,?,?, ?,CASE WHEN p.contributions=1 AND ?=1 THEN p.contribution_after ELSE "+max+" END,CASE WHEN p.corrections=1 AND ?=1 THEN p.correction_after ELSE "+max+" END FROM ("+scope+") s LEFT JOIN notification_preferences p ON p.workspace_id=s.workspace_id AND p.recipient_id=s.user_id AND p.joined_at=s.joined_at WHERE COALESCE(p.revision,0)=? ON CONFLICT(workspace_id,recipient_id,joined_at) DO UPDATE SET revision=excluded.revision,contributions=excluded.contributions,corrections=excluded.corrections,show_amounts=excluded.show_amounts,badge=excluded.badge,contribution_after=excluded.contribution_after,correction_after=excluded.correction_after RETURNING revision,contributions,corrections,show_amounts AS showAmounts,badge";
   // Reconcile the old preference interval before closing it. The write
   // and comparison are serialized in one D1 batch.
   const reconcile=captureBase+" JOIN ("+scope+") s ON s.workspace_id=p.workspace_id AND s.user_id=p.recipient_id AND s.joined_at=p.joined_at WHERE "+eligible+" ON CONFLICT(workspace_id,recipient_id,joined_at,event_id) DO NOTHING";
   const r=await db.batch([db.prepare(scope).bind(...args),db.prepare(reconcile).bind(...args),db.prepare(q).bind(...flags.map(k=>Number(v[k])),Number(v.contributions),Number(v.corrections),...args,v.expectedRevision)]);
   if(r[0].results.length!==1)return {status:'denied'};
   return r[2].results.length===1?{status:'saved',preferences:asPreferences(r[2].results[0])}:{status:'conflict'};
  },
  async markRead(subject,hash,input,now){
   const v=validateReadAction(input);if(!v)return {status:'invalid'};
   const args=[subject,hash,now,now];
   // Anchor to a visible notification. Mark-through never marks a newer event.
   const anchor="SELECT e.event_seq"+currentInbox+" AND n.event_id=?";
   const eligibleIds="SELECT n.event_id"+currentInbox+(v.action==='read'?" AND n.event_id=?":" AND e.event_seq<=("+anchor+")");
   const q="UPDATE notification_inbox SET read_at=COALESCE(read_at,?) WHERE (workspace_id,recipient_id,joined_at) IN (SELECT workspace_id,user_id,joined_at FROM ("+scope+")) AND event_id IN ("+eligibleIds+")";
   const r=await db.batch([db.prepare(scope).bind(...args),db.prepare(anchor).bind(...args,v.eventId),db.prepare(q).bind(now,...args,...args,...(v.action==='read'?[v.eventId]:[...args,v.eventId]))]);
   if(r[0].results.length!==1)return {status:'denied'};
   return {status:r[1].results.length===1?'saved':'missing'};
  }
 };
}
const json=(data,status=200,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export function createNotificationHandler({enabled=false,origin,sessions,store,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{try{
  const url=new URL(request.url);
  if(url.origin!==origin||url.pathname!=='/api/notifications'||url.search||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
  if(!enabled)return json({error:'notifications_not_enabled'},503);
  if(!['GET','PATCH','POST'].includes(request.method))return json({error:'method_not_allowed'},405);
  if(request.method!=='GET'&&request.headers.get('origin')!==origin)return json({error:'forbidden'},403);
  const id=readCookie(request);if(!id)return json({error:'unauthorized'},401,true);
  const identity=await sessions.authenticate(id);if(!identity?.subject)return json({error:'unauthorized'},401,true);
  const hash=await digest(id),time=now();
  if(request.method==='GET'){const result=await store.read(identity.subject,hash,time);return result?json(result):json({error:'not_permitted'},403);}
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
  const body=await readBody(request),v=request.method==='PATCH'?validatePreferences(body):validateReadAction(body);
  if(!v)return json({error:'invalid_request'},400);
  const r=request.method==='PATCH'?await store.updatePreferences(identity.subject,hash,v,time):await store.markRead(identity.subject,hash,v,time);
  if(r.status==='saved')return json(r.preferences?{preferences:r.preferences}:{saved:true});
  return r.status==='denied'?json({error:'not_permitted'},403):r.status==='conflict'?json({error:'preference_conflict'},409):r.status==='missing'?json({error:'not_found'},404):json({error:'invalid_request'},400);
 }catch{return json({error:'unavailable'},503);}};
}
