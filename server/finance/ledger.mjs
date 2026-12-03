// Server-only staged ledger. No HTTP route or production schema activation yet.
import {randomId} from '../auth/session.mjs';
export const MAX_SEN=1000000000000;
const token=v=>typeof v==='string'&&/^[0-9a-f]{64}$/.test(v);
const fields=(v,keys)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function parseMYR(value){
 if(typeof value!=='string'||!/^(?:0|[1-9][0-9]{0,10})(?:\.[0-9]{1,2})?$/.test(value))return null;
 const [whole,fraction='']=value.split('.');
 const sen=BigInt(whole)*100n+BigInt(fraction.padEnd(2,'0'));
 return sen<=BigInt(MAX_SEN)?Number(sen):null;
}
export function validateAccount(v){
 if(!fields(v,['label','purpose','visibility'])||typeof v.label!=='string'||!v.label.trim()||v.label.trim().length>80||!['wedding','life'].includes(v.purpose)||!['shared','private'].includes(v.visibility))return null;
 return {label:v.label.trim(),purpose:v.purpose,visibility:v.visibility};
}
export function validateEvent(v){
 if(!fields(v,['requestKey','kind','amountSen','sourceId','destinationId','relatedId'])||!token(v.requestKey)||!Number.isSafeInteger(v.amountSen)||v.amountSen<1||v.amountSen>MAX_SEN)return null;
 const {sourceId:s,destinationId:d,relatedId:r,kind:k}=v;
 if(![s,d,r].every(x=>x===null||token(x))||(s!==null&&s===d))return null;
 if(['opening','contribution','dividend','refund'].includes(k)){if(s!==null||d===null)return null;}
 else if(['withdrawal','expense'].includes(k)){if(s===null||d!==null)return null;}
 else if(k==='transfer'){if(s===null||d===null)return null;}
 else if(k==='reversal'){if(s===null&&d===null)return null;}
 else return null;
 if((k==='refund'||k==='reversal')!==(r!==null))return null;
 return {...v};
}
// Membership and session checked in the same SQL statement as every write/read.
const scope="FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 JOIN auth_sessions s ON s.subject=m.user_id WHERE m.user_id=? AND s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?";
const projection='id,kind,amount_sen AS amountSen,source_id AS sourceId,destination_id AS destinationId,related_id AS relatedId';
export function createLedgerStore(db){
 return {
  async createAccount(subject,hash,input,now){
   const v=validateAccount(input);if(!v)return null;
   return await db.prepare('INSERT INTO finance_accounts(id,workspace_id,created_by,label,purpose,visibility,created_at) SELECT ?,m.workspace_id,m.user_id,?,?,?,? '+scope+' RETURNING id,label,purpose,visibility').bind(randomId(),v.label,v.purpose,v.visibility,now,subject,hash,now,now).first();
  },
  async append(subject,hash,input,now){
   const v=validateEvent(input);if(!v)return {status:'invalid'};
   const row=await db.prepare('INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,source_id,destination_id,related_id,created_at) SELECT ?,m.workspace_id,m.user_id,?,?,?,?,?,?,? '+scope+' AND NOT EXISTS(SELECT 1 FROM finance_events e WHERE e.workspace_id=m.workspace_id AND e.actor_id=m.user_id AND e.request_key=?) RETURNING '+projection).bind(randomId(),v.requestKey,v.kind,v.amountSen,v.sourceId,v.destinationId,v.relatedId,now,subject,hash,now,now,v.requestKey).first();
   if(row)return {status:'created',event:row};
   const existing=await db.prepare('SELECT '+projection.split(',').map(x=>'e.'+x).join(',')+' FROM finance_events e WHERE e.actor_id=? AND e.request_key=? AND EXISTS(SELECT 1 '+scope+' AND m.workspace_id=e.workspace_id)').bind(subject,v.requestKey,subject,hash,now,now).first();
   if(!existing)return {status:'denied'};
   const same=['kind','amountSen','sourceId','destinationId','relatedId'].every(k=>existing[k]===v[k]);
   return same?{status:'replayed',event:existing}:{status:'conflict'};
  },
  async sharedWeddingBalances(subject,hash,now){
   // NULL row means authorized workspace with no shared wedding accounts.
   // No rows means denied. No private or life-after-marriage amounts exposed.
   const result=await db.prepare('SELECT b.id,b.balance_sen AS balanceSen FROM (SELECT m.workspace_id '+scope+') authorized LEFT JOIN finance_managed_accounts b ON b.workspace_id=authorized.workspace_id AND b.visibility=\'shared\' AND b.purpose=\'wedding\' AND b.archived=0 ORDER BY b.id').bind(subject,hash,now,now).all();
   if(!result.results.length)return null;
   return result.results.filter(r=>r.id!==null);
  }
 };
}
