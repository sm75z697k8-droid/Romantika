// Only for the isolated, time-limited inbox check. Never bind a live database.
import {createWorker} from '../../server/worker.mjs';
import {createD1Store} from '../../server/auth/d1-store.mjs';
import {createSessions,createVault,digest,randomId,readCookie} from '../../server/auth/session.mjs';
import {createContributionStore} from '../../server/finance/contributions.mjs';
import {createNotificationStore} from '../../server/notifications/handler.mjs';
import {createDeliveryRunner,readPushCookie} from '../../server/notifications/devices.mjs';
import {createPushTransport} from '../../server/notifications/web-push.mjs';
import {readBody} from '../../server/profile/handler.mjs';
import {files} from './embedded.mjs';

const origin='https://romantika-inbox-check-0fa8012.4b9fgkmtpy.workers.dev';
const member='pilot-partner',owner='pilot-owner',mail='duet@example.test',now=()=>Math.floor(Date.now()/1000);
const safe={'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','x-robots-tag':'noindex, nofollow'};
const json=(body,status=200)=>Response.json(body,{status,headers:safe});
const blocked=(status=403)=>json({error:'unavailable'},status);
const isolated=e=>e.CHECK_ONLY==='inbox-0fa8012'&&e.CHECK_DB&&!e.AUTH_DB&&!e.PILOT_DB&&!e.SESSION_KEY&&!e.SUPABASE_URL&&
 e.CHECK_END==='1797391225'&&e.CHECK_SESSION&&e.CHECK_VAULT&&e.CHECK_SIGNING&&e.CHECK_HASH;
const valid=async db=>!!(await db.prepare("SELECT 1 FROM check_health WHERE id=1 AND marker='inbox-0fa8012'").first());
const assets={async fetch(req){
 const file=files[new URL(req.url).pathname];
 if(!file)return blocked(404);
 const [type,text]=file;
 return new Response(req.method==='HEAD'?null:type==='image/png'?Uint8Array.from(atob(text),c=>c.charCodeAt(0)):text,{headers:{...safe,'content-type':type}});
}};
function local(e){
 return {ASSETS:assets,AUTH_DB:e.CHECK_DB,APP_ORIGIN:origin,AUTH_ENABLED:'true',FINANCE_ENABLED:'true',CONTRIBUTIONS_ENABLED:'true',
  NOTIFICATIONS_ENABLED:'true',PUSH_ENABLED:'true',PUSH_SCHEMA_READY:'true',SESSION_KEY:e.CHECK_SESSION,
  PUSH_CONTACT:origin+'/',PUSH_VAULT_KEY:e.CHECK_VAULT,PUSH_VAPID_PRIVATE_JWK:e.CHECK_SIGNING,accessHash:e.CHECK_HASH};
}
async function resolveServices(env){
 const store=createD1Store(env.AUTH_DB,{recoveryEnabled:true}),vault=await createVault(env.SESSION_KEY);
 const verifyIdentity=async token=>token==='test-partner-only'?{subject:member,email:mail}:null;
 const sessions=createSessions({store,vault,verifyIdentity});
 const verifyPassword=async({email,password})=>{
  if(email!==mail||typeof password!=='string'||await digest(password.trim())!==env.accessHash)return null;
  return {subject:member,email:mail,accessToken:'test-partner-only',expiresIn:3600};
 };
 return {store,vault,sessions,verifyPassword,verifyIdentity};
}
const app=createWorker({resolveServices});
const reads=new Set(['/app','/login','/sw.js','/manifest.webmanifest','/api/auth/status','/api/auth/session','/api/profile','/api/workspace','/api/finance/summary','/api/finance/contributions','/api/finance/manage','/api/notifications','/api/notifications/devices']);
const writes=new Map([['/api/auth/login',['POST']],['/api/auth/logout',['POST']],['/api/notifications',['PATCH','POST']],['/api/notifications/devices',['POST','DELETE']]]);
async function schedule(req,env){
 if(req.method!=='POST'||req.headers.get('origin')!==origin||req.headers.get('content-type')!=='application/json')return blocked();
 const body=await readBody(req);
 if(!body||Array.isArray(body)||typeof body!=='object'||Object.keys(body).length)return blocked(400);
 const id=readCookie(req),install=readPushCookie(req),db=env.AUTH_DB;
 if(!id||!install)return json({error:'setup'},409);
 const {sessions}=await resolveServices(env);
 if((await sessions.authenticate(id))?.subject!==member)return blocked(401);
 const t=now(),hash=await digest(id);
 // Fixed sample. No caller-controlled recipient, amount, destination or copy.
 const j=await db.prepare(`INSERT INTO check_samples (id,device_id,session_hash,due_at,created_at,state)
 SELECT ?,d.id,d.session_hash,?,?,'queued' FROM push_devices d
 JOIN notification_preferences p ON p.recipient_id=d.recipient_id AND p.workspace_id=d.workspace_id AND p.joined_at=d.joined_at
 JOIN auth_sessions s ON s.session_hash=d.session_hash AND s.subject=d.recipient_id
 WHERE d.recipient_id=? AND d.browser_hash=? AND d.session_hash=? AND d.revoked_at IS NULL AND d.expires_at>?
 AND s.revoked_at IS NULL AND s.idle_expires_at>? AND s.expires_at>? AND p.contributions=1
 AND (SELECT count(*) FROM push_devices WHERE revoked_at IS NULL)=1
 AND (SELECT count(*) FROM check_samples)<6 AND NOT EXISTS(SELECT 1 FROM check_samples WHERE created_at>?)
 AND EXISTS(SELECT 1 FROM check_health WHERE phase='ready' AND last_tick>?)
 ON CONFLICT DO NOTHING RETURNING due_at`).bind(randomId(),t+25,t,member,await digest(install),hash,t+180,t,t,t-180,t-150).first();
 return j?json({scheduled:true}):json({error:'check_setup_or_busy'},409);
}

async function record(db,j,t){
 const device=await db.prepare('SELECT 1 FROM push_devices WHERE id=? AND session_hash=? AND recipient_id=? AND revoked_at IS NULL AND expires_at>?').bind(j.device_id,j.session_hash,member,t).first();
 if(!device||t-j.due_at>240){
  await db.prepare("UPDATE check_samples SET state='cancelled' WHERE id=? AND state='queued'").bind(j.id).run();return;
 }
 const h=await digest('sample:'+j.id);
 await db.prepare("INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(session_hash) DO UPDATE SET expires_at=excluded.expires_at,idle_expires_at=excluded.idle_expires_at WHERE subject=excluded.subject").bind(h,owner,'synthetic-internal',t,t+300,t+300).run();
 const r=await createContributionStore(db).change(owner,h,{action:'record',accountId:'a'.repeat(64),requestKey:j.id,amountSen:100},t);
 if(!['created','replayed'].includes(r.status))throw Error('sample failed');
 await createNotificationStore(db).capture(r.receipt.eventId);
 await db.batch([
  db.prepare('UPDATE auth_sessions SET idle_expires_at=created_at WHERE session_hash=? AND subject=? AND revoked_at IS NULL').bind(j.session_hash,member),
  db.prepare("UPDATE check_samples SET state='recorded',event_id=? WHERE id=? AND state='queued'").bind(r.receipt.eventId,j.id)
 ]);
}
async function deliver(e){
 const db=e.CHECK_DB;
 await createDeliveryRunner({db,maxJobs:1,openSender:async()=>{
  const vault=await createVault(e.CHECK_VAULT),tr=await createPushTransport({privateJwk:e.CHECK_SIGNING,contact:origin+'/'});
  return {vault,transport:{async send(sub,tag,time,ttl,badge){
   const match=await db.prepare(`SELECT 1 FROM check_samples j JOIN push_devices d ON d.id=j.device_id
    JOIN push_deliveries p ON p.device_id=d.id AND p.event_id=j.event_id
    WHERE j.state='recorded' AND p.state='sending' AND d.endpoint_hash=? AND d.revoked_at IS NULL
    AND d.recipient_id=? AND j.created_at>? AND j.session_hash=d.session_hash`).bind(await digest(sub.endpoint),member,now()-360).first();
   const remaining=Number(e.CHECK_END)-now();
   if(!match||remaining<1)return {status:400};
   return tr.send(sub,tag,time,Math.min(ttl,remaining,180),badge);
  }}};
 }})();
}
export default {
 async fetch(req,e){
  try{
   const u=new URL(req.url),p=u.pathname;
   if(!isolated(e)||u.origin!==origin||req.headers.get('sec-fetch-site')==='cross-site'&&p.startsWith('/api/'))return blocked();
   if(now()>=Number(e.CHECK_END))return blocked(410);
   if(req.method==='GET'&&p==='/health')return json({build:'inbox-0fa8012',test:true,end:Number(e.CHECK_END)});
   const get=req.method==='GET'||req.method==='HEAD';
   if(get&&files[p]&&p!=='/index.html'&&p!=='/sw.js'&&p!=='/manifest.webmanifest')return assets.fetch(req);
   if(p==='/api/check'&&!u.search){
    if(now()+240>=Number(e.CHECK_END)||!await valid(e.CHECK_DB))return blocked(410);
    return await schedule(req,local(e));
   }
   if(!(get?reads.has(p):writes.get(p)?.includes(req.method)))return blocked(404);
   if(p.startsWith('/api/')&&!await valid(e.CHECK_DB))return blocked(503);
   return await app.fetch(req,local(e));
  }catch{return blocked(503);}
 },
 async scheduled(_event,e){
  if(!isolated(e))return;
  const db=e.CHECK_DB,t=now();
  const health=await db.prepare("SELECT phase FROM check_health WHERE id=1 AND marker='inbox-0fa8012'").first();
  if(!health||health.phase==='expired')return;
  if(t>=Number(e.CHECK_END)){
   await db.batch([
    db.prepare('UPDATE push_devices SET revoked_at=?,sealed_subscription=NULL WHERE revoked_at IS NULL').bind(t),
    db.prepare("UPDATE auth_sessions SET revoked_at=?,encrypted_credentials='' WHERE revoked_at IS NULL").bind(t),
    db.prepare("UPDATE check_samples SET state='cancelled' WHERE state='queued'"),
    db.prepare("UPDATE check_health SET last_tick=?,phase='expired' WHERE id=1").bind(t)
   ]);return;
  }
  try{
   const j=await db.prepare("SELECT * FROM check_samples WHERE state='queued' AND due_at<=? LIMIT 1").bind(t).first();
   if(j)await record(db,j,t);else await deliver(e);
   await db.prepare("UPDATE check_health SET last_tick=?,phase='ready' WHERE id=1").bind(now()).run();
  }catch{
   await db.prepare("UPDATE check_health SET last_tick=?,phase='error' WHERE id=1").bind(now()).run();
   throw Error('Synthetic check failed');
  }
 }
};
