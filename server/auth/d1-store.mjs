// D1 prepared statements only. Reads and writes stay server-side.
export function createD1Store(db,{recoveryEnabled=false}={}) {
  return {
    async allowed(subject) {
      return !!(await db.prepare('SELECT 1 AS ok FROM auth_allowed_users WHERE subject=? AND enabled=1').bind(subject).first());
    },
    find(hash) { return db.prepare('SELECT * FROM auth_sessions WHERE session_hash=?').bind(hash).first(); },
    async replace(oldHash,row,authStartedAt=row.created_at,moveDevice=null) {
      const statements=[];
      if(oldHash) statements.push(db.prepare("UPDATE auth_sessions SET revoked_at=?,encrypted_credentials='' WHERE session_hash=? AND revoked_at IS NULL").bind(row.created_at,oldHash));
      if(recoveryEnabled){
        statements.push(db.prepare("INSERT INTO auth_sessions(session_hash,subject,encrypted_credentials,created_at,expires_at,idle_expires_at) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM auth_allowed_users WHERE subject=? AND enabled=1) AND NOT EXISTS(SELECT 1 FROM auth_password_resets WHERE subject=? AND (pending=1 OR cutoff>=?))").bind(row.session_hash,row.subject,row.encrypted_credentials,row.created_at,row.expires_at,row.idle_expires_at,row.subject,row.subject,authStartedAt));
        if(moveDevice){
         const insert=statements.pop();
         const [session,device]=await db.batch([insert,moveDevice(row.session_hash,row.created_at),...statements]);
         if(session.meta.changes!==1)return false;
         return {pushRetained:device.results.length===1};
        }
        const result=await db.batch(statements);return result.at(-1).meta.changes===1;
      }
      statements.push(db.prepare('INSERT INTO auth_sessions(session_hash,subject,encrypted_credentials,created_at,expires_at,idle_expires_at) VALUES(?,?,?,?,?,?)').bind(row.session_hash,row.subject,row.encrypted_credentials,row.created_at,row.expires_at,row.idle_expires_at));
      await db.batch(statements);
      return true;
    },
    async beginReset(subject,claim,now){
      const r=await db.batch([
        db.prepare('INSERT INTO auth_password_resets(subject,claim,started_at,cutoff,pending) SELECT ?,?,?,?,1 WHERE EXISTS(SELECT 1 FROM auth_allowed_users WHERE subject=? AND enabled=1) ON CONFLICT(subject) DO UPDATE SET claim=excluded.claim,started_at=excluded.started_at,cutoff=excluded.cutoff,pending=1 WHERE auth_password_resets.pending=0 OR auth_password_resets.started_at<=?').bind(subject,claim,now,now,subject,now-60),
        db.prepare("UPDATE auth_sessions SET revoked_at=?,encrypted_credentials='' WHERE subject=? AND revoked_at IS NULL AND EXISTS(SELECT 1 FROM auth_password_resets WHERE subject=? AND claim=? AND pending=1)").bind(now,subject,subject,claim)
      ]);return r[0].meta.changes===1;
    },
    async finishReset(subject,claim,now){
      const r=await db.prepare('UPDATE auth_password_resets SET pending=0,cutoff=? WHERE subject=? AND claim=? AND pending=1').bind(now,subject,claim).run();return r.meta.changes===1;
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
