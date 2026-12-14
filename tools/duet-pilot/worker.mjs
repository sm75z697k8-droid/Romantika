// Temporary, isolated synthetic pilot. Never bind AUTH_DB or any production resource.
import {digest,randomId,readCookie,sessionCookie,clearCookie,createVault} from '../../server/auth/session.mjs';
import {readBody} from '../../server/profile/handler.mjs';
import {createNotificationHandler,createNotificationStore} from '../../server/notifications/handler.mjs';
import {preparePushLogin} from '../../server/notifications/continuity.mjs';
import {createDeviceHandler,createDeviceStore,createDeliveryRunner,revokeBrowserPush} from '../../server/notifications/devices.mjs';
import {createPushTransport} from '../../server/notifications/web-push.mjs';
import {createContributionStore} from '../../server/finance/contributions.mjs';
import {html,client,sw,manifest,css,iconPng} from './assets.mjs';
const PARTNER='pilot-partner',OWNER='pilot-owner',ACCOUNT='a'.repeat(64),now=()=>Math.floor(Date.now()/1000);
const headers={'cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer','x-frame-options':'DENY','content-security-policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"};
const json=(v,status=200,cookie)=>new Response(JSON.stringify(v),{status,headers:{...headers,'content-type':'application/json; charset=utf-8',...(cookie?{'set-cookie':cookie}:{})}});
const asset=(body,type,extra={})=>new Response(body,{headers:{...headers,'content-type':type,...extra}});
const isolated=env=>env.PILOT_ONLY==='true'&&env.PILOT_DB&&!env.AUTH_DB&&!env.SESSION_KEY&&
 env.PILOT_ORIGIN==='https://romantika-push-pilot.4b9fgkmtpy.workers.dev'&&/^[0-9]{10}$/.test(env.PILOT_END);
const active=env=>isolated(env)&&Number(env.PILOT_END)>now();
const marked=async db=>!!(await db.prepare("SELECT id FROM pilot_health WHERE id=1 AND marker='duet-2af4698'").first());
async function session(db,id,t){
 if(!id)return null;const hash=await digest(id);
 return await db.prepare("SELECT subject FROM auth_sessions WHERE session_hash=? AND subject=? AND revoked_at IS NULL AND expires_at>? AND idle_expires_at>?").bind(hash,PARTNER,t,t).first();
}
async function transport(env){return createPushTransport({privateJwk:env.PUSH_VAPID_PRIVATE_JWK,contact:env.PUSH_CONTACT});}
async function status(db){const results=await db.batch([
 db.prepare("SELECT j.due_at AS dueAt,j.state,j.related_id IS NOT NULL AS correction,COALESCE((SELECT group_concat(q.state,',') FROM push_deliveries q WHERE q.event_id=j.event_id),'none') AS delivery FROM pilot_jobs j ORDER BY j.created_at DESC,j.id DESC LIMIT 12"),
 db.prepare("SELECT last_tick AS lastTick,status FROM pilot_health WHERE id=1"),
 db.prepare("SELECT count(*) AS n FROM push_devices WHERE revoked_at IS NULL AND expires_at>?").bind(now()),
 db.prepare("SELECT count(*) AS n FROM pilot_jobs j WHERE j.related_id IS NULL AND j.state='recorded' AND NOT EXISTS(SELECT 1 FROM pilot_jobs r WHERE r.related_id=j.event_id)"),
 db.prepare("SELECT contributions,corrections FROM notification_preferences WHERE recipient_id='pilot-partner'")]);
 return {jobs:results[0].results,health:results[1].results[0],devices:results[2].results[0].n,canReverse:!!results[3].results[0].n,alerts:results[4].results[0]??{}};
}
export default {
 async fetch(req,env){
  try{
   const u=new URL(req.url),p=u.pathname,t=now(),db=env.PILOT_DB;
   if(u.origin!==env.PILOT_ORIGIN||u.search||(p.startsWith('/api/')&&req.headers.get('sec-fetch-site')==='cross-site'))return json({error:'forbidden'},403);
   if(!active(env))return json({error:'pilot_expired'},410);
   if(req.method==='GET'){
    if(p==='/'||p==='/app')return asset(html,'text/html; charset=utf-8');
    if(p==='/pilot.js')return asset(client,'application/javascript; charset=utf-8');
    if(p==='/sw.js')return asset(sw,'application/javascript; charset=utf-8',{'service-worker-allowed':'/','cache-control':'no-cache'});
    if(p==='/manifest.webmanifest')return asset(manifest,'application/manifest+json');
    if(p==='/pilot.css')return asset(css,'text/css; charset=utf-8');
    if(p==='/brand/app-icon-192.png')return asset(Uint8Array.from(atob(iconPng),c=>c.charCodeAt(0)),'image/png');
    if(p==='/health')return json({pilot:true,build:'duet-c61f541',expiresAt:Number(env.PILOT_END)});
   }
   if(!p.startsWith('/api/'))return json({error:'not_found'},404);
   if(req.method!=='GET'&&(req.headers.get('origin')!==env.PILOT_ORIGIN||!/^application\/json(?:\s*;|$)/i.test(req.headers.get('content-type')||'')))return json({error:'forbidden'},403);
   if(!await marked(db))return json({error:'pilot_unavailable'},503);
   if(p==='/api/pilot/login'&&req.method==='POST'){
    const body=await readBody(req);if(!body||typeof body.code!=='string'||!/^[a-f0-9]{32}$/.test(body.code)||Object.keys(body).some(k=>!['code','subscription','keepDevice'].includes(k)))return json({error:'invalid_code'},401);
    const ip=req.headers.get('cf-connecting-ip')||'unknown',bucket=await digest('pilot:'+ip);
    const rate=await db.prepare("INSERT INTO auth_rate_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END RETURNING attempts").bind(bucket,t+300,t,t).first();
    if(rate.attempts>10)return json({error:'rate_limited'},429);
    if(await digest(body.code)!==env.PILOT_ACCESS_HASH)return json({error:'invalid_code'},401);
    const device=await preparePushLogin(db,await createVault(env.PUSH_VAULT_KEY),req,body.subscription,PARTNER,t,body.keepDevice);
    const old=readCookie(req),id=randomId(),hash=await digest(id),end=Math.min(t+28800,Number(env.PILOT_END));
    const batch=[db.prepare("INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)").bind(hash,PARTNER,'synthetic-pilot-only',t,end,Math.min(t+1800,end))];
    if(device)batch.push(device.move(hash,t));
    if(old)batch.push(db.prepare("UPDATE auth_sessions SET revoked_at=? WHERE session_hash=? AND revoked_at IS NULL").bind(t,await digest(old)));
    const results=await db.batch(batch);
    const retained=device&&results[1].results.length===1;
    const response=json(retained?{ok:true,pushRetained:true}:{ok:true},200,sessionCookie(id,end-t));
    if(retained)response.headers.append('set-cookie',device.cookie);
    return response;
   }
   if(p==='/api/pilot/logout'&&req.method==='POST'){
    await revokeBrowserPush(db,req,t);const id=readCookie(req);if(id)await db.prepare("UPDATE auth_sessions SET revoked_at=? WHERE session_hash=? AND subject=? AND revoked_at IS NULL").bind(t,await digest(id),PARTNER).run();
    return json({ok:true},200,clearCookie());
   }
   const id=readCookie(req);if(!(await session(db,id,t)))return json({error:'sign_in_required'},401,clearCookie());
   const hash=await digest(id),sessions={authenticate:async id=>session(db,id,now())},store=createNotificationStore(db);
   if(p==='/api/notifications')return createNotificationHandler({enabled:true,origin:env.PILOT_ORIGIN,sessions,store})(req);
   if(p==='/api/notifications/devices'){const v=await createVault(env.PUSH_VAULT_KEY),tr=await transport(env);return createDeviceHandler({enabled:true,availableUntil:Number(env.PILOT_END),origin:env.PILOT_ORIGIN,sessions,store:createDeviceStore(db,v),publicKey:tr.publicKey})(req);}
   if(p==='/api/pilot/status'&&req.method==='GET')return json({...await status(db),expiresAt:Number(env.PILOT_END)});
   if(p==='/api/pilot/queue'&&req.method==='POST'){
    const body=await readBody(req);if(!body||Object.keys(body).length!==2||!['contribution','correction'].includes(body.kind)||typeof body.expireSession!=='boolean')return json({error:'invalid_request'},400);
    const due=t+90;
    if(due+180>=Number(env.PILOT_END))return json({error:'pilot_ending'},409);
    const last=body.kind==='correction'?await db.prepare("SELECT j.event_id FROM pilot_jobs j WHERE j.related_id IS NULL AND j.state='recorded' AND NOT EXISTS(SELECT 1 FROM pilot_jobs r WHERE r.related_id=j.event_id) ORDER BY j.created_at DESC LIMIT 1").first():null;
    if(body.kind==='correction'&&!last)return json({error:'no_contribution'},409);
    const j=await db.prepare("INSERT INTO pilot_jobs(id,due_at,state,created_at,related_id) SELECT ?,?,'queued',?,? WHERE NOT EXISTS(SELECT 1 FROM pilot_jobs WHERE related_id=?) AND (SELECT count(*) FROM pilot_jobs)<12 AND NOT EXISTS(SELECT 1 FROM pilot_jobs WHERE state='queued') ON CONFLICT DO NOTHING RETURNING id").bind(randomId(),due,t,last?.event_id??null,last?.event_id??null).first();
    if(!j)return json({error:'queue_busy_or_test_limit'},409);
    if(body.expireSession)await db.prepare("UPDATE auth_sessions SET idle_expires_at=? WHERE session_hash=? AND subject=?").bind(t,hash,PARTNER).run();
    return json({queued:true,dueAt:due,sessionExpired:body.expireSession});
   }
   return json({error:'not_found'},404);
  }catch{return json({error:'pilot_unavailable'},503);}
 },
 async scheduled(event,env){
  const db=env.PILOT_DB,t=now();if(!isolated(env)||!await marked(db))return;
  if(!active(env)){
   const row=await db.prepare("SELECT status FROM pilot_health WHERE id=1").first();
   if(row.status!=='expired')await db.batch([
    db.prepare("UPDATE push_devices SET revoked_at=?,sealed_subscription=NULL WHERE revoked_at IS NULL").bind(t),
    db.prepare("UPDATE auth_sessions SET revoked_at=? WHERE revoked_at IS NULL").bind(t),
    db.prepare("UPDATE pilot_health SET status='expired',last_tick=? WHERE id=1").bind(t)
   ]);
   return;
  }
  try{
   const [,due]=await db.batch([
    db.prepare("UPDATE pilot_health SET last_tick=?,status='running' WHERE id=1").bind(t),
    db.prepare("SELECT id,related_id FROM pilot_jobs WHERE state='queued' AND due_at<=? LIMIT 1").bind(t)
   ]);
   // Generate the sample and measure Web Push on separate scheduled runs.
   const j=due.results[0];
   if(j){
    const h=await digest('pilot-internal-owner:'+j.id);
    await db.prepare("INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL) ON CONFLICT(session_hash) DO UPDATE SET expires_at=excluded.expires_at,idle_expires_at=excluded.idle_expires_at WHERE subject=excluded.subject").bind(h,OWNER,'synthetic-internal-only',t,t+300,t+300).run();
    const input=j.related_id?{action:'reverse',eventId:j.related_id,requestKey:j.id}:{action:'record',accountId:ACCOUNT,requestKey:j.id,amountSen:100};
    const r=await createContributionStore(db).change(OWNER,h,input,t);
    if(!['created','replayed'].includes(r.status))throw Error('ledger');
    await createNotificationStore(db).capture(r.receipt.eventId);
    await db.prepare("UPDATE pilot_jobs SET state='recorded',event_id=? WHERE id=?").bind(r.receipt.eventId,j.id).run();
   }else if(active(env)){
    await createDeliveryRunner({db,maxJobs:1,openSender:async()=>{
     const vault=await createVault(env.PUSH_VAULT_KEY),tr=await transport(env);
     return {vault,transport:{
      send(subscription,tag,time,ttl,badge){
       const remaining=Number(env.PILOT_END)-now();
       if(remaining<1)throw Error('pilot closed');
       return tr.send(subscription,tag,time,Math.min(ttl,remaining),badge);
      }
     }};
    }})();
   }
   await db.prepare("UPDATE pilot_health SET last_tick=?,status='ok' WHERE id=1").bind(now()).run();
  }catch{await db.prepare("UPDATE pilot_health SET last_tick=?,status='error' WHERE id=1").bind(now()).run();throw Error('pilot scheduled delivery failed');}
 }
};
