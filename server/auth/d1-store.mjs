// D1 prepared statements only. Reads and writes stay server-side.
export function createD1Store(db) {
  return {
    async allowed(subject) {
      return !!(await db.prepare('SELECT 1 AS ok FROM auth_allowed_users WHERE subject=? AND enabled=1').bind(subject).first());
    },
    find(hash) { return db.prepare('SELECT * FROM auth_sessions WHERE session_hash=?').bind(hash).first(); },
    async replace(oldHash,row) {
      const statements=[];
      if(oldHash) statements.push(db.prepare("UPDATE auth_sessions SET revoked_at=?,encrypted_credentials='' WHERE session_hash=? AND revoked_at IS NULL").bind(row.created_at,oldHash));
      statements.push(db.prepare('INSERT INTO auth_sessions(session_hash,subject,encrypted_credentials,created_at,expires_at,idle_expires_at) VALUES(?,?,?,?,?,?)').bind(row.session_hash,row.subject,row.encrypted_credentials,row.created_at,row.expires_at,row.idle_expires_at));
      await db.batch(statements);
    },
    async compareCredentials(hash,expected,next,now) {
      const r=await db.prepare('UPDATE auth_sessions SET encrypted_credentials=? WHERE session_hash=? AND encrypted_credentials=? AND revoked_at IS NULL AND expires_at>? AND idle_expires_at>? AND EXISTS(SELECT 1 FROM auth_allowed_users u WHERE u.subject=auth_sessions.subject AND u.enabled=1)').bind(next,hash,expected,now,now).run();
      return r.meta.changes===1;
    },
    async revokeIfCredentials(hash,expected,now) {
      const r=await db.prepare("UPDATE auth_sessions SET revoked_at=?,encrypted_credentials='' WHERE session_hash=? AND encrypted_credentials=? AND revoked_at IS NULL").bind(now,hash,expected).run();
      return r.meta.changes===1;
    },
    async touch(hash,now,idle) {
      const r=await db.prepare('UPDATE auth_sessions SET idle_expires_at=MAX(idle_expires_at,?) WHERE session_hash=? AND revoked_at IS NULL AND expires_at>? AND idle_expires_at>? AND EXISTS(SELECT 1 FROM auth_allowed_users u WHERE u.subject=auth_sessions.subject AND u.enabled=1)').bind(idle,hash,now,now).run();
      return r.meta.changes===1;
    },
    async revoke(hash,now) {
      await db.prepare("UPDATE auth_sessions SET revoked_at=?,encrypted_credentials='' WHERE session_hash=? AND revoked_at IS NULL").bind(now,hash).run();
    },
    async rate(bucket,now,windowSeconds=300) {
      const row=await db.prepare('INSERT INTO auth_rate_limits(bucket,attempts,expires_at) VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=CASE WHEN expires_at<=? THEN 1 ELSE attempts+1 END,expires_at=CASE WHEN expires_at<=? THEN excluded.expires_at ELSE expires_at END RETURNING attempts').bind(bucket,now+windowSeconds,now,now).first();
      return row.attempts;
    }
  };
}
