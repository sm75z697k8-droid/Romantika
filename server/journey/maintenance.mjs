// Maintenance-only. Caller must disable Journey and drain all in-flight requests
// before providing a private binding. Never run alongside active uploads.
import {acquireMaintenance,releaseMaintenance} from './gate.mjs';
export async function sweepJourney({db,bucket,now,quiescent=false,limit=25}){
 if(quiescent!==true||!Number.isSafeInteger(now)||now<86400||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error('Journey maintenance requires a quiescent workspace');
 const lock=await acquireMaintenance(db);if(!lock)throw Error('Journey mutation or maintenance in progress');
 try{
 // Bounded tombstoning; no ready photograph is ever selected as abandoned.
 await db.prepare(`UPDATE journey_photos SET deleted_at=?,revision=revision+1 WHERE id IN
 (SELECT id FROM journey_photos WHERE state='pending' AND deleted_at IS NULL AND created_at<=? ORDER BY created_at,id LIMIT ?)`).bind(now,now-86400,limit).run();
 const {results}=await db.prepare('SELECT id,object_key FROM journey_photos WHERE deleted_at IS NOT NULL AND purged_at IS NULL ORDER BY deleted_at,id LIMIT ?').bind(limit).all();
 let purged=0,failed=0;
 for(const row of results){
  if(row.object_key!=='journey/v1/'+row.id+'.jpg'||!/^[a-f0-9]{64}$/.test(row.id)){failed++;continue}
  try{await bucket.delete(row.object_key);if(await bucket.head(row.object_key))throw Error('object remains');
   await db.prepare('UPDATE journey_photos SET purged_at=? WHERE id=? AND deleted_at IS NOT NULL AND purged_at IS NULL').bind(now,row.id).run();purged++;
  }catch{failed++}
 }
 return {selected:results.length,purged,failed};
 }finally{await releaseMaintenance(db,lock)}
}
