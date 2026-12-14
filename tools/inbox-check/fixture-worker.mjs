// No public handler, app credential, subscription key or outbound provider.
import {digest} from '../../server/auth/session.mjs';
import {createContributionStore} from '../../server/finance/contributions.mjs';
import {createNotificationStore} from '../../server/notifications/handler.mjs';
const owner='pilot-owner',member='pilot-partner',now=()=>Math.floor(Date.now()/1000);
const isolated=e=>e.CHECK_ONLY==='inbox-0fa8012'&&e.CHECK_END==='1797391225'&&
 e.FIXTURE_DB&&!e.CHECK_DB&&!e.AUTH_DB&&!e.PILOT_DB&&!e.CHECK_SIGNING&&!e.CHECK_VAULT&&!e.CHECK_SESSION;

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
export default {
 async scheduled(_event,e){
  if(!isolated(e))return;
  const db=e.FIXTURE_DB,t=now();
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
   if(j)await record(db,j,t);
   await db.prepare("UPDATE check_health SET last_tick=?,phase='ready' WHERE id=1").bind(now()).run();
  }catch{
   await db.prepare("UPDATE check_health SET last_tick=?,phase='error' WHERE id=1").bind(now()).run();
   throw Error('Synthetic check failed');
  }
 }
};
