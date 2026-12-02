// Authorization is rechecked in every conditional SQL mutation.
const eligible=`EXISTS (SELECT 1 FROM workspace_invitations i JOIN workspaces w ON w.id=i.workspace_id JOIN workspace_members m ON m.workspace_id=w.id AND m.user_id=w.owner_id AND m.role='owner' JOIN auth_allowed_users u ON u.subject=w.owner_id AND u.enabled=1 WHERE i.invitation_id=auth_activations.invitation_id AND i.recipient_email=auth_activations.recipient_email AND i.revoked_at IS NULL AND i.accepted_at IS NULL AND i.expires_at>? AND w.owner_id<>auth_activations.subject AND NOT EXISTS (SELECT 1 FROM workspace_members x WHERE x.workspace_id=w.id AND x.role='partner') AND NOT EXISTS (SELECT 1 FROM auth_allowed_users x WHERE x.subject<>w.owner_id AND x.enabled=1)) AND NOT EXISTS (SELECT 1 FROM auth_allowed_users x WHERE x.subject=auth_activations.subject)`;
export function createActivationStore(db){
 return {
  async invitation(email,subject,t){
   return await db.prepare("SELECT i.invitation_id AS id FROM workspace_invitations i JOIN workspaces w ON w.id=i.workspace_id JOIN workspace_members m ON m.workspace_id=w.id AND m.user_id=w.owner_id AND m.role='owner' JOIN auth_allowed_users u ON u.subject=w.owner_id AND u.enabled=1 WHERE i.recipient_email=? AND i.revoked_at IS NULL AND i.accepted_at IS NULL AND i.expires_at>? AND w.owner_id<>? AND NOT EXISTS (SELECT 1 FROM workspace_members x WHERE x.workspace_id=w.id AND x.role='partner') AND NOT EXISTS (SELECT 1 FROM auth_allowed_users x WHERE x.subject<>w.owner_id AND x.enabled=1) AND NOT EXISTS (SELECT 1 FROM auth_allowed_users x WHERE x.subject=?)").bind(email,t,subject,subject).first();
  },
  async create(row,t){
   // Retire expired grants; a consumed provider proof is never automatically replayed.
   await db.prepare("UPDATE auth_activations SET state='failed',encrypted_credentials='' WHERE state IN ('verified','working') AND expires_at<=?").bind(t).run();
   const r=await db.prepare("INSERT OR IGNORE INTO auth_activations(handle_hash,subject,invitation_id,recipient_email,encrypted_credentials,created_at,expires_at,state) VALUES(?,?,?,?,?,?,?,'verified')").bind(row.handle_hash,row.subject,row.invitation_id,row.recipient_email,row.encrypted_credentials,row.created_at,row.expires_at).run();
   if(r.meta.changes!==1)return false;
   // Even if the owner changed the invitation between statements, it cannot be claimed.
   return true;
  },
  async read(hash,t){
   return await db.prepare("SELECT * FROM auth_activations WHERE handle_hash=? AND state='verified' AND expires_at>? AND "+eligible).bind(hash,t,t).first();
  },
  async claim(hash,t){
   const r=await db.prepare("UPDATE auth_activations SET state='working',encrypted_credentials='' WHERE handle_hash=? AND state='verified' AND expires_at>? AND "+eligible).bind(hash,t,t).run();
   return r.meta.changes===1;
  },
  async finish(hash,t){
   const r=await db.batch([
    db.prepare("INSERT INTO auth_allowed_users(subject,enabled) SELECT subject,1 FROM auth_activations WHERE handle_hash=? AND state='working' AND expires_at>? AND "+eligible).bind(hash,t,t),
    db.prepare("UPDATE auth_activations SET state='completed',encrypted_credentials='' WHERE handle_hash=? AND state='working' AND changes()=1").bind(hash)
   ]);
   return r[0].meta.changes===1&&r[1].meta.changes===1;
  },
  async fail(hash){await db.prepare("UPDATE auth_activations SET state='failed',encrypted_credentials='' WHERE handle_hash=? AND state IN ('verified','working')").bind(hash).run();}
 };
}
