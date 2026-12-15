import {createVault,digest,randomId,readCookie,clearCookie} from '../auth/session.mjs';
import {readBody} from '../profile/handler.mjs';
import {createPushTransport,validateSubscription,unb64} from './web-push.mjs';
import {reconcileRecentStatement} from './handler.mjs';
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const scope="SELECT m.workspace_id,m.user_id,m.joined_at FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 JOIN auth_sessions s ON s.subject=m.user_id WHERE m.user_id=? AND s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?";
const deviceJoin=" JOIN workspace_members m ON m.workspace_id=d.workspace_id AND m.user_id=d.recipient_id AND m.joined_at=d.joined_at JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 JOIN auth_sessions s ON s.session_hash=d.session_hash AND s.subject=d.recipient_id AND s.revoked_at IS NULL";
const active="d.revoked_at IS NULL AND d.expires_at>?";
const allowed=" AND EXISTS(SELECT 1 FROM notification_preferences p WHERE p.workspace_id=d.workspace_id AND p.recipient_id=d.recipient_id AND p.joined_at=d.joined_at AND (p.contributions=1 OR p.corrections=1))";
const projection="d.id,d.created_at AS createdAt,d.expires_at AS expiresAt";
// The existing non-null integer column uses a reserved upper bound for a
// subscription with no provider expiry. Never display it as a calendar date.
const UNTIL_REVOKED=253402300799;
export function createDeviceStore(db,vault){
 return {
  async read(subject,hash,now,browserHash=null){
   const args=[subject,hash,now,now];
   const r=await db.batch([db.prepare(scope).bind(...args),db.prepare("SELECT "+projection+",CASE WHEN d.browser_hash=? THEN 1 ELSE 0 END AS is_current FROM ("+scope+") a JOIN push_devices d ON d.workspace_id=a.workspace_id AND d.recipient_id=a.user_id AND d.joined_at=a.joined_at"+deviceJoin+" WHERE "+active+" ORDER BY d.created_at DESC").bind(browserHash,...args,now)]);
   return r[0].results.length===1?r[1].results.map(({id,createdAt,expiresAt,is_current})=>({id,createdAt,expiresAt,current:is_current===1})):null;
  },
  async register(subject,hash,raw,now,browserHash,keepActive=false){
   if(!token(browserHash))return {status:'invalid'};
   const sub=validateSubscription(raw);if(!sub)return {status:'invalid'};
   try{await crypto.subtle.importKey('raw',unb64(sub.keys.p256dh),{name:'ECDH',namedCurve:'P-256'},false,[]);}catch{return {status:'invalid'};}
   const providerEnd=sub.expirationTime===null?UNTIL_REVOKED:Math.floor(sub.expirationTime/1000);
   if(providerEnd<=now||providerEnd>UNTIL_REVOKED)return {status:'invalid'};
   // Legacy direct requests keep their original 30-day consent.
   const expires=keepActive===true?providerEnd:Math.min(now+30*86400,providerEnd);
   const endpointHash=await digest(sub.endpoint),id=randomId(),args=[subject,hash,now,now],sealed=await vault.seal(sub,'push:'+endpointHash+':'+subject);
   // An endpoint is never reassigned to another account, even after revocation.
   // Renewals require the current membership and a valid session. All enrollments
   // start at the current ledger watermark; they never deliver old notifications.
   const q="INSERT INTO push_devices(id,endpoint_hash,workspace_id,recipient_id,joined_at,session_hash,browser_hash,sealed_subscription,created_at,expires_at,after_seq,revoked_at) SELECT ?,?,a.workspace_id,a.user_id,a.joined_at,?,?,?,?,?,COALESCE((SELECT MAX(event_seq) FROM finance_events WHERE workspace_id=a.workspace_id),0),NULL FROM ("+scope+") a WHERE (SELECT count(*) FROM push_devices d WHERE d.workspace_id=a.workspace_id AND d.recipient_id=a.user_id AND d.joined_at=a.joined_at AND d.revoked_at IS NULL AND d.expires_at>? AND d.endpoint_hash<>?)<5 ON CONFLICT(endpoint_hash) DO UPDATE SET session_hash=excluded.session_hash,browser_hash=excluded.browser_hash,sealed_subscription=excluded.sealed_subscription,expires_at=excluded.expires_at,after_seq=excluded.after_seq,revoked_at=NULL WHERE push_devices.workspace_id=excluded.workspace_id AND push_devices.recipient_id=excluded.recipient_id AND push_devices.joined_at=excluded.joined_at AND (push_devices.browser_hash=excluded.browser_hash OR push_devices.revoked_at IS NOT NULL) RETURNING id,created_at AS createdAt,expires_at AS expiresAt";
   const r=await db.batch([db.prepare(scope).bind(...args),db.prepare(q).bind(id,endpointHash,hash,browserHash,sealed,now,expires,...args,now,endpointHash),db.prepare("UPDATE push_devices SET revoked_at=?,sealed_subscription=NULL WHERE browser_hash=? AND endpoint_hash<>? AND revoked_at IS NULL AND EXISTS(SELECT 1 FROM push_devices d WHERE d.endpoint_hash=? AND d.browser_hash=? AND d.recipient_id=? AND d.session_hash=? AND d.sealed_subscription=? AND d.revoked_at IS NULL)").bind(now,browserHash,endpointHash,endpointHash,browserHash,subject,hash,sealed)]);
   if(r[0].results.length!==1)return {status:'denied'};
   return r[1].results.length===1?{status:'saved',device:{...r[1].results[0]}}:{status:'conflict'};
  },
  async revoke(subject,hash,id,now){
   if(!token(id))return {status:'invalid'};
   const args=[subject,hash,now,now],q="UPDATE push_devices SET revoked_at=COALESCE(revoked_at,?),sealed_subscription=NULL WHERE id=? AND (workspace_id,recipient_id,joined_at) IN (SELECT workspace_id,user_id,joined_at FROM ("+scope+")) RETURNING id";
   const r=await db.batch([db.prepare(scope).bind(...args),db.prepare(q).bind(now,id,...args)]);
   return {status:r[0].results.length!==1?'denied':r[1].results.length===1?'saved':'missing'};
  }
 };
}
const json=(data,status=200,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export const PUSH_COOKIE='__Host-romantika_push';
export function readPushCookie(request){const values=(request.headers.get('cookie')||'').split(';').map(s=>s.trim()).filter(s=>s.startsWith(PUSH_COOKIE+'='));const value=values.length===1?values[0].slice(PUSH_COOKIE.length+1):null;return token(value)?value:null;}
// This random installation identifier is never a login credential. Refresh
// only on device setup or verified continuity, independently of web access.
export const pushCookie=id=>PUSH_COOKIE+'='+id+'; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=34560000';
export async function revokeBrowserPush(db,request,now){const browser=readPushCookie(request);if(browser)await db.batch([db.prepare("UPDATE push_devices SET revoked_at=?,sealed_subscription=NULL WHERE browser_hash=? AND revoked_at IS NULL").bind(now,await digest(browser))]);}
// A valid browser subscription is a revocation-only proof, never an account or enrollment credential.
export async function revokeSubscriptionProof(db,vault,raw,now){const sub=validateSubscription(raw);if(!sub)return;const hash=await digest(sub.endpoint),row=await db.prepare('SELECT id,recipient_id,sealed_subscription FROM push_devices WHERE endpoint_hash=? AND revoked_at IS NULL').bind(hash).first();if(!row)return;const stored=await vault.open(row.sealed_subscription,'push:'+hash+':'+row.recipient_id);if(stored.endpoint!==sub.endpoint||stored.keys.auth!==sub.keys.auth||stored.keys.p256dh!==sub.keys.p256dh)return;await db.batch([db.prepare('UPDATE push_devices SET revoked_at=?,sealed_subscription=NULL WHERE id=? AND sealed_subscription=? AND revoked_at IS NULL').bind(now,row.id,row.sealed_subscription)]);}
function withBrowserCookie(response,id){response.headers.append('set-cookie',pushCookie(id));return response;}
export function createDeviceHandler({enabled=false,origin,sessions,store,publicKey,availableUntil=null,now=()=>Math.floor(Date.now()/1000)}){
 const presentDevice=device=>{
  if(availableUntil!==null&&device.expiresAt>=availableUntil)return {...device,expiresAt:availableUntil,renewable:false};
  return {...device,expiresAt:device.expiresAt===UNTIL_REVOKED?null:device.expiresAt};
 };
 return async request=>{try{
  const u=new URL(request.url);
  if(u.origin!==origin||u.pathname!=='/api/notifications/devices'||u.search||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
  if(!enabled)return json({error:'push_not_enabled'},503);
  if(!['GET','POST','DELETE'].includes(request.method))return json({error:'method_not_allowed'},405);
  if(request.method!=='GET'&&request.headers.get('origin')!==origin)return json({error:'forbidden'},403);
  const id=readCookie(request);if(!id)return json({error:'unauthorized'},401,true);
  const identity=await sessions.authenticate(id);if(!identity?.subject)return json({error:'unauthorized'},401,true);
  const hash=await digest(id),t=now();
  if(request.method==='GET'){
   // Identify this installation within the authorized list only. No browser
   // credential, hash, or subscription material is sent in the response body.
   const installation=readPushCookie(request)||randomId();
   const devices=await store.read(identity.subject,hash,t,await digest(installation));
   return devices?withBrowserCookie(json({publicKey,devices:devices.map(presentDevice)}),installation):json({error:'not_permitted'},403);
  }
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
  const body=await readBody(request);
  const browser=readPushCookie(request);
  if(request.method==='POST'&&!browser)return json({error:'device_cookie_required'},409);
  const keepActive=body?.keepActive===true&&Object.keys(body).length===2&&Object.hasOwn(body,'subscription');
  const r=request.method==='POST'?await store.register(identity.subject,hash,keepActive?body.subscription:body,t,await digest(browser),keepActive):body&&Object.keys(body).length===1?await store.revoke(identity.subject,hash,body.deviceId,t):{status:'invalid'};
  return r.status==='saved'?(r.device?withBrowserCookie(json({device:presentDevice(r.device)}),browser):json({saved:true})):json({error:r.status==='denied'?'not_permitted':r.status==='missing'?'not_found':r.status==='conflict'?'device_conflict':'invalid_request'},r.status==='denied'?403:r.status==='missing'?404:r.status==='conflict'?409:400);
 }catch{return json({error:'unavailable'},503);}};
}
const deliveryJoin=" FROM push_deliveries q JOIN push_devices d ON d.id=q.device_id AND d.workspace_id=q.workspace_id AND d.recipient_id=q.recipient_id AND d.joined_at=q.joined_at"+deviceJoin+" JOIN notification_inbox n ON n.workspace_id=q.workspace_id AND n.recipient_id=q.recipient_id AND n.joined_at=q.joined_at AND n.event_id=q.event_id JOIN notification_eligible_events e ON e.workspace_id=q.workspace_id AND e.event_id=q.event_id JOIN workspace_members sender ON sender.workspace_id=e.workspace_id AND sender.user_id=e.sender_id AND sender.joined_at<=e.created_at JOIN auth_allowed_users su ON su.subject=sender.user_id AND su.enabled=1 JOIN notification_preferences p ON p.workspace_id=q.workspace_id AND p.recipient_id=q.recipient_id AND p.joined_at=q.joined_at";
const eligible="d.revoked_at IS NULL AND d.expires_at>? AND e.created_at>? AND n.read_at IS NULL AND e.sender_id<>d.recipient_id AND e.event_seq>d.after_seq AND ((e.kind='contribution' AND p.contributions=1 AND e.event_seq>p.contribution_after) OR (e.kind='reversal' AND p.corrections=1 AND e.event_seq>p.correction_after))";
const retryDelay=(attempt,header,now)=>{const parsed=header&&(/^\d+$/.test(header)?Number(header):Math.ceil(Date.parse(header)/1000-now));return Math.min(3600,Math.max(60*2**(attempt-1),Number.isFinite(parsed)?parsed:0));};
const dueJobs=" FROM push_deliveries q JOIN finance_events e ON e.workspace_id=q.workspace_id AND e.id=q.event_id WHERE q.attempts<5 AND ((q.state='pending' AND q.next_at<=?) OR (q.state='sending' AND q.lease_until<=?)) ORDER BY q.next_at,e.event_seq,q.device_id";
const claimJob="UPDATE push_deliveries SET state='sending',attempts=attempts+1,lease=?,lease_until=? WHERE ";
const verifyJob="SELECT q.device_id,q.event_id,d.sealed_subscription,d.endpoint_hash,d.recipient_id,e.created_at,p.badge"+deliveryJoin+" WHERE q.state='sending' AND q.lease=? AND q.lease_until>? AND "+eligible;
const verify=(db,lease,t)=>db.prepare(verifyJob).bind(lease,t,t,t-86400);
const emptyRun=()=>({accepted:0,retried:0,discarded:0});
function maintain(db,now){
  const cutoff=now-86400;
  return [
   reconcileRecentStatement(db,now),
   db.prepare("UPDATE push_devices SET revoked_at=?,sealed_subscription=NULL WHERE revoked_at IS NULL AND (expires_at<=? OR NOT EXISTS(SELECT 1 FROM auth_sessions s WHERE s.session_hash=push_devices.session_hash AND s.subject=push_devices.recipient_id AND s.revoked_at IS NULL) OR NOT EXISTS(SELECT 1 FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 WHERE m.workspace_id=push_devices.workspace_id AND m.user_id=push_devices.recipient_id AND m.joined_at=push_devices.joined_at))").bind(now,now),
   db.prepare("UPDATE push_deliveries SET state='discarded',lease=NULL,lease_until=NULL WHERE state IN ('pending','sending') AND (state='pending' OR lease_until<=?) AND (attempts>=5 OR NOT EXISTS(SELECT 1"+deliveryJoin+" WHERE q.device_id=push_deliveries.device_id AND q.event_id=push_deliveries.event_id AND "+eligible+"))").bind(now,now,cutoff),
   db.prepare("INSERT INTO push_deliveries(workspace_id,recipient_id,joined_at,event_id,device_id,state,next_at) SELECT n.workspace_id,n.recipient_id,n.joined_at,n.event_id,d.id,'pending',? FROM notification_inbox n JOIN push_devices d ON d.workspace_id=n.workspace_id AND d.recipient_id=n.recipient_id AND d.joined_at=n.joined_at"+deviceJoin+" JOIN notification_eligible_events e ON e.workspace_id=n.workspace_id AND e.event_id=n.event_id JOIN notification_preferences p ON p.workspace_id=n.workspace_id AND p.recipient_id=n.recipient_id AND p.joined_at=n.joined_at JOIN workspace_members sender ON sender.workspace_id=e.workspace_id AND sender.user_id=e.sender_id AND sender.joined_at<=e.created_at JOIN auth_allowed_users su ON su.subject=sender.user_id AND su.enabled=1 WHERE "+eligible+" ON CONFLICT(device_id,event_id) DO NOTHING").bind(now,now,cutoff)
  ];
}
// Recovery reconciles missed captures. Follow-ups only check existing jobs.
export async function hasDueDelivery(db,now,reconcile){
 const check=db.prepare("SELECT 1"+dueJobs+" LIMIT 1").bind(now,now);
 const batch=await db.batch(reconcile?[...maintain(db,now),check]:[check]);
 return batch.at(-1).results.length>0;
}
export function createDeliveryRunner({db,vault,transport,openSender,senderKeys,onRetryScheduled,maxJobs=10,clock=()=>Math.floor(Date.now()/1000)}){
 if(!Number.isSafeInteger(maxJobs)||maxJobs<1||maxJobs>10)throw Error('invalid delivery limit');
 return async()=>{
  const now=clock(),maintenance=maintain(db,now);
  // The scheduled path takes one job. Select it in ledger order, claim it
  // and check consent under that same lease in a single D1 transaction.
  // Concurrent runs cannot claim the same unexpired job.
  // A custom opener may perform arbitrary I/O, including revocation.
  // Keep that path's separate claim after the opener has finished.
  const single=maxJobs===1&&!openSender,firstLease=single?randomId():null;
  const batch=await db.batch([...maintenance,...(single?[
   db.prepare(claimJob+"rowid=(SELECT q.rowid"+dueJobs+" LIMIT 1) RETURNING device_id,event_id,attempts").bind(firstLease,now+60,now,now),
   verify(db,firstLease,now)
  ]:[
   db.prepare("SELECT q.device_id,q.event_id"+dueJobs+" LIMIT ?").bind(now,now,maxJobs)
  ])]);
  const candidates=batch.at(single?-2:-1).results;
  if(!candidates.length)return emptyRun();
  // Opening the sender only imports local keys. An invalid configuration
  // must not burn an attempt or disturb a newer owner's lease.
  let sender;
  try{
   if(openSender)sender=await openSender();
   else if(senderKeys)sender={
    vault:await createVault(senderKeys.vaultKey),
    transport:await createPushTransport({privateJwk:senderKeys.privateJwk,contact:senderKeys.contact})
   };
   else sender={vault,transport};
  }
  catch(error){
   if(single)await db.batch([db.prepare("UPDATE push_deliveries SET state='pending',attempts=attempts-1,lease=NULL,lease_until=NULL WHERE device_id=? AND event_id=? AND state='sending' AND lease=?").bind(candidates[0].device_id,candidates[0].event_id,firstLease)]);
   throw error;
  }
  let accepted=0,retried=0,discarded=0;
  for(const candidate of candidates){
   const t=clock(),lease=firstLease??randomId(),args=[candidate.device_id,candidate.event_id];
   let claim=candidate,row;
   if(single){
    // A slow batch or key import may cross a deadline. Never use a stale
    // snapshot after a clock change or send after losing the lease.
    if(t>=now+60)continue;
    const verified=t===now?batch.at(-1):(await db.batch([verify(db,lease,t)]))[0];
    row=verified.results[0];
   }else{
    // Only one device's credentials may be opened at a time.
    const [claimed,verified]=await db.batch([
     db.prepare(claimJob+"device_id=? AND event_id=? AND attempts<5 AND ((state='pending' AND next_at<=?) OR (state='sending' AND lease_until<=?)) RETURNING attempts").bind(lease,t+60,...args,t,t),
     verify(db,lease,t)
    ]);
    claim=claimed.results[0];
    if(!claim)continue;
    row=verified.results[0];
   }
   let state='discarded',next=t,revoked=false;
   if(row&&row.device_id===candidate.device_id&&row.event_id===candidate.event_id&&row.created_at<=t){
    try{
     const sub=await sender.vault.open(row.sealed_subscription,'push:'+row.endpoint_hash+':'+row.recipient_id);
     const tag=(await digest(candidate.event_id+':'+candidate.device_id)).slice(0,32);
     if(clock()>=(single?now:t)+60)continue;
     const result=await sender.transport.send(sub,tag,t,Math.min(3600,86400-(t-row.created_at)),row.badge===1);
     if(result.status>=200&&result.status<300)state='accepted';
     else if(result.status===404||result.status===410)revoked=true;
     else if((result.status===429||result.status===408||result.status>=500)&&claim.attempts<5){state='pending';next=t+retryDelay(claim.attempts,result.retryAfter,t);}
    }catch{if(claim.attempts<5){state='pending';next=t+retryDelay(claim.attempts,null,t);}}
   }
   // A late 410 must not revoke a renewed device or a newer lease owner's
   // registration. Check ownership in the very same transaction as completion.
   const statements=[];
   if(revoked&&row)statements.push(db.prepare("UPDATE push_devices SET revoked_at=?,sealed_subscription=NULL WHERE id=? AND sealed_subscription=? AND revoked_at IS NULL AND EXISTS(SELECT 1 FROM push_deliveries WHERE device_id=? AND event_id=? AND state='sending' AND lease=?)").bind(t,candidate.device_id,row.sealed_subscription,...args,lease));
   statements.push(db.prepare("UPDATE push_deliveries SET state=?,next_at=?,lease=NULL,lease_until=NULL WHERE device_id=? AND event_id=? AND state='sending' AND lease=? RETURNING state").bind(state,next,...args,lease));
   if(!(await db.batch(statements)).at(-1).results.length)continue;
   if(state==='accepted')accepted++;else if(state==='pending'){retried++;if(onRetryScheduled)await onRetryScheduled(next);}else discarded++;
  }
  return {accepted,retried,discarded};
 };
}
