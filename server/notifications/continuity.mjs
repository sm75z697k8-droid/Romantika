// Restoring the same installation never creates an enrollment or authenticates
// a session. The caller must first verify the user's credentials.
import {digest} from '../auth/session.mjs';
import {readPushCookie,pushCookie,revokeBrowserPush,revokeSubscriptionProof} from './devices.mjs';
import {validateSubscription} from './web-push.mjs';

export async function preparePushLogin(db,vault,request,proof,subject,now,keepDevice){
 const installation=readPushCookie(request);
 const sub=validateSubscription(proof);
 if(keepDevice===true&&installation&&sub){
  const endpoint=await digest(sub.endpoint),browser=await digest(installation);
  const row=await db.prepare(
   'SELECT id,session_hash,sealed_subscription FROM push_devices WHERE recipient_id=? AND browser_hash=? AND endpoint_hash=? AND revoked_at IS NULL AND expires_at>?'
  ).bind(subject,browser,endpoint,now).first();
  if(row){
   const saved=await vault.open(row.sealed_subscription,'push:'+endpoint+':'+subject);
   if(saved.endpoint===sub.endpoint&&saved.keys.auth===sub.keys.auth&&saved.keys.p256dh===sub.keys.p256dh&&
      saved.expirationTime===sub.expirationTime&&(sub.expirationTime===null||sub.expirationTime>now*1000)){
    return {
     cookie:pushCookie(installation),
     // Inside the session replacement batch, AFTER the guarded insert and
     // BEFORE the old session's revoke trigger. A revoked row stays revoked.
     move:(hash,t)=>db.prepare(`
      UPDATE push_devices SET session_hash=?
      WHERE id=? AND recipient_id=? AND browser_hash=? AND endpoint_hash=?
        AND session_hash=? AND sealed_subscription=? AND revoked_at IS NULL AND expires_at>?
        AND EXISTS (SELECT 1 FROM auth_sessions old
          WHERE old.session_hash=push_devices.session_hash AND old.subject=push_devices.recipient_id AND old.revoked_at IS NULL)
        AND EXISTS (SELECT 1 FROM auth_sessions fresh
          JOIN auth_allowed_users u ON u.subject=fresh.subject AND u.enabled=1
          JOIN workspace_members m ON m.user_id=u.subject
          WHERE fresh.session_hash=? AND fresh.subject=push_devices.recipient_id
            AND fresh.revoked_at IS NULL AND fresh.expires_at>? AND fresh.idle_expires_at>?
            AND m.workspace_id=push_devices.workspace_id AND m.joined_at=push_devices.joined_at)
      RETURNING id
     `).bind(hash,row.id,subject,browser,endpoint,row.session_hash,row.sealed_subscription,t,hash,t,t)
    };
   }
  }
 }
 // Account change, missing cookie, old clients and unmatched proofs keep the
 // previous revocation-only behavior. A proof alone cannot take over a device.
 await revokeBrowserPush(db,request,now);
 if(sub)await revokeSubscriptionProof(db,vault,sub,now);
 return null;
}
