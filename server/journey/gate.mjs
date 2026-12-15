import {randomId} from '../auth/session.mjs';
// Never expire an uncertain write lease automatically: an interrupted Worker
// might still have an object operation in flight. Recovery is operator-reviewed.
export async function beginMutation(db,now){
 const id=randomId();
 const row=await db.prepare(`INSERT INTO journey_mutations(id,created_at) SELECT ?,? WHERE EXISTS
 (SELECT 1 FROM journey_maintenance WHERE singleton=1 AND lock_id IS NULL) RETURNING id`).bind(id,now).first();
 return row?.id??null;
}
export async function endMutation(db,id){
 await db.prepare('DELETE FROM journey_mutations WHERE id=?').bind(id).run();
}
export async function acquireMaintenance(db){
 const id=randomId();
 const row=await db.prepare(`UPDATE journey_maintenance SET lock_id=? WHERE singleton=1 AND lock_id IS NULL
 AND NOT EXISTS(SELECT 1 FROM journey_mutations) RETURNING lock_id`).bind(id).first();
 return row?.lock_id??null;
}
export async function releaseMaintenance(db,id){
 const row=await db.prepare('UPDATE journey_maintenance SET lock_id=NULL WHERE singleton=1 AND lock_id=? RETURNING singleton').bind(id).first();
 if(!row)throw Error('maintenance lock lost');
}
