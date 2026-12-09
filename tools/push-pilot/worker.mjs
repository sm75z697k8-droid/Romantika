// Temporary, isolated synthetic pilot. Never bind AUTH_DB or any production resource.
import {digest,randomId,readCookie,sessionCookie,clearCookie,createVault} from '../../server/auth/session.mjs';
import {readBody} from '../../server/profile/handler.mjs';
import {createNotificationHandler,createNotificationStore} from '../../server/notifications/handler.mjs';
import {createDeviceHandler,createDeviceStore,createDeliveryRunner,revokeBrowserPush,revokeSubscriptionProof} from '../../server/notifications/devices.mjs';
import {createPushTransport} from '../../server/notifications/web-push.mjs';
import {createContributionStore} from '../../server/finance/contributions.mjs';
import {html,client,sw,manifest,svg,iconPng} from './assets.mjs';
const PARTNER='pilot-partner',OWNER='pilot-owner',ACCOUNT='a'.repeat(64),now=()=>Math.floor(Date.now()/1000);
const headers={'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const json=(v,status=200,cookie)=>new Response(JSON.stringify(v),{status,headers:{...headers,'content-type':'application/json; charset=utf-8',...(cookie?{'set-cookie':cookie}:{})}});
const asset=(body,type,extra={})=>new Response(body,{headers:{...headers,'content-type':type,...extra}});
const active=env=>env.PILOT_ONLY==='true'&&env.PILOT_DB&&Number(env.PILOT_END)>now();
async function session(db,id,t){
 if(!id)return null;const hash=await digest(id);
 return await db.prepare("SELECT subject FROM auth_sessions WHERE session_hash=? AND subject=? AND revoked_at IS NULL AND expires_at>? AND idle_expires_at>?").bind(hash,PARTNER,t,t).first();
}
async function transport(env){return createPushTransport({privateJwk:env.PUSH_VAPID_PRIVATE_JWK,contact:env.PUSH_CONTACT});}
async function status(db){const results=await db.batch([
 db.prepare("SELECT j.due_at AS dueAt,j.state,COALESCE((SELECT group_concat(q.state,',') FROM push_deliveries q WHERE q.event_id=j.event_id),'none') AS delivery FROM pilot_jobs j ORDER BY j.created_at DESC,j.id DESC LIMIT 12"),
 db.prepare("SELECT last_tick AS lastTick,status FROM pilot_health WHERE id=1"),
 db.prepare("SELECT count(*) AS n FROM push_devices WHERE revoked_at IS NULL AND expires_at>?").bind(now()),
 db.prepare("SELECT count(*) AS n FROM finance_events")]);
 return {jobs:results[0].results,health:results[1].results[0],devices:results[2].results[0].n,syntheticContributions:results[3].results[0].n};
}
export default {
 async fetch(req,env){
  try{
   const u=new URL(req.url),p=u.pathname,t=now(),db=env.PILOT_DB;
   if(u.origin!==env.PILOT_ORIGIN||u.search||req.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
   if(!active(env))return json({error:'pilot_expired'},410);
   if(req.method==='GET'){
    if(p==='/'||p==='/app')return asset(html,'text/html; charset=utf-8');
    if(p==='/pilot.js')return asset(client,'application/javascript; charset=utf-8');
    if(p==='/sw.js')return asset(sw,'application/javascript; charset=utf-8',{'service-worker-allowed':'/','cache-control':'no-cache'});
    if(p==='/manifest.webmanifest')return asset(manifest,'application/manifest+json');
    if(p==='/brand/app-icon.svg')return asset(svg,'image/svg+xml');
    if(p==='/brand/app-icon-192.png')return asset(Uint8Array.from(atob(iconPng),c=>c.charCodeAt(0)),'image/png');
    if(p==='/health')return json({pilot:true,active:true,expiresAt:Number(env.PILOT_END)});
   }
   if(!p.startsWith('/api/'))return json({error:'not_found'},404);
   if(req.method!=='GET'&&(req.headers.get('origin')!==env.PILOT_ORIGIN||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')))return json({error:'forbidden'},403);
   if(p==='/api/pilot/login'&&req.method==='POST'){
    const body=await readBody(req);if(!body||typeof body.code!=='string'||!/^[a-f0-9]{32}$/.test(body.code))return json({error:'invalid_code'},401);
    const ip=req.headers.get('cf-connecting-ip')||'unknown',bucket=await digest('pilot:'+ip);
    const rate=await db.prepare("INSERT INTO auth_rate_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END RETURNING attempts").bind(bucket,t+300,t,t).first();
    if(rate.attempts>10)return json({error:'rate_limited'},429);
    if(await digest(body.code)!==env.PILOT_ACCESS_HASH)return json({error:'invalid_code'},401);
    await revokeBrowserPush(db,req,t);if(body.subscription)await revokeSubscriptionProof(db,await createVault(env.PUSH_VAULT_KEY),body.subscription,t);
    const old=readCookie(req),id=randomId(),hash=await digest(id),end=Math.min(t+28800,Number(env.PILOT_END));
    const batch=[];if(old)batch.push(db.prepare("UPDATE auth_sessions SET revoked_at=? WHERE session_hash=? AND revoked_at IS NULL").bind(t,await digest(old)));
    batch.push(db.prepare("INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)").bind(hash,PARTNER,'synthetic-pilot-only',t,end,Math.min(t+1800,end)));await db.batch(batch);
    return json({ok:true},200,sessionCookie(id,end-t));
   }
   if(p==='/api/pilot/logout'&&req.method==='POST'){
    await revokeBrowserPush(db,req,t);const id=readCookie(req);if(id)await db.prepare("UPDATE auth_sessions SET revoked_at=? WHERE session_hash=? AND subject=? AND revoked_at IS NULL").bind(t,await digest(id),PARTNER).run();
    return json({ok:true},200,clearCookie());
   }
   const id=readCookie(req);if(!(await session(db,id,t)))return json({error:'sign_in_required'},401,clearCookie());
   const hash=await digest(id),sessions={authenticate:async id=>session(db,id,now())},store=createNotificationStore(db);
   if(p==='/api/notifications')return createNotificationHandler({enabled:true,origin:env.PILOT_ORIGIN,sessions,store})(req);
   if(p==='/api/notifications/devices'){const v=await createVault(env.PUSH_VAULT_KEY),tr=await transport(env);return createDeviceHandler({enabled:true,origin:env.PILOT_ORIGIN,sessions,store:createDeviceStore(db,v),publicKey:tr.publicKey})(req);}
   if(p==='/api/pilot/status'&&req.method==='GET')return json(await status(db));
   if(p==='/api/pilot/queue'&&req.method==='POST'){
    const body=await readBody(req);if(!body||Object.keys(body).length!==1||typeof body.expireSession!=='boolean')return json({error:'invalid_request'},400);
    const due=t+90;
    const j=await db.prepare("INSERT INTO pilot_jobs(id,due_at,state,created_at) SELECT ?,?,'queued',? WHERE (SELECT count(*) FROM pilot_jobs)<12 AND NOT EXISTS(SELECT 1 FROM pilot_jobs WHERE state='queued') ON CONFLICT DO NOTHING RETURNING id").bind(randomId(),due,t).first();
    if(!j)return json({error:'queue_busy_or_test_limit'},409);
    if(body.expireSession)await db.prepare("UPDATE auth_sessions SET idle_expires_at=? WHERE session_hash=? AND subject=?").bind(t,hash,PARTNER).run();
    return json({queued:true,dueAt:due,sessionExpired:body.expireSession});
   }
   return json({error:'not_found'},404);
  }catch{return json({error:'pilot_unavailable'},503);}
 },
 async scheduled(event,env){
  const db=env.PILOT_DB,t=now();if(env.PILOT_ONLY!=='true'||!db)return;
  if(!active(env)){await db.prepare("UPDATE push_devices SET revoked_at=?,sealed_subscription=NULL WHERE revoked_at IS NULL").bind(t).run();return;}
  try{
   await db.prepare("UPDATE pilot_health SET last_tick=?,status='running' WHERE id=1").bind(t).run();
   const jobs=(await db.prepare("SELECT id FROM pilot_jobs WHERE state='queued' AND due_at<=? LIMIT 1").bind(t).all()).results;
   const n=createNotificationStore(db);
   for(const j of jobs){
    const h=await digest('pilot-internal-owner:'+j.id);
    await db.prepare("INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(session_hash) DO UPDATE SET expires_at=excluded.expires_at,idle_expires_at=excluded.idle_expires_at WHERE subject=excluded.subject").bind(h,OWNER,'synthetic-internal-only',t,t+300,t+300).run();
    const r=await createContributionStore(db).change(OWNER,h,{action:'record',accountId:ACCOUNT,requestKey:j.id,amountSen:100},t);
    if(!['created','replayed'].includes(r.status))throw Error('ledger');
    await n.capture(r.receipt.eventId);
    await db.prepare("UPDATE pilot_jobs SET state='recorded',event_id=? WHERE id=?").bind(r.receipt.eventId,j.id).run();
   }
   // Use the release candidate's actual delivery runner and encrypted transport.
   const v=await createVault(env.PUSH_VAULT_KEY),tr=await transport(env);
   await createDeliveryRunner({db,vault:v,transport:tr,reconcile:time=>n.reconcileRecent(time)})();
   await db.prepare("UPDATE pilot_health SET last_tick=?,status='ok' WHERE id=1").bind(now()).run();
  }catch{await db.prepare("UPDATE pilot_health SET last_tick=?,status='error' WHERE id=1").bind(now()).run();throw Error('pilot scheduled delivery failed');}
 }
};
