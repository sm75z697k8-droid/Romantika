import {readCookie,digest,clearCookie,randomId} from '../auth/session.mjs';
import {readBody} from '../profile/handler.mjs';
import {contributionActivityStatement} from './contributions.mjs';
import {MAX_SEN} from './ledger.mjs';
const scope="SELECT m.workspace_id,m.user_id FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 JOIN auth_sessions s ON s.subject=m.user_id WHERE m.user_id=? AND s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?";
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const integer=(v,max=MAX_SEN)=>Number.isSafeInteger(v)&&v>=0&&v<=max;
export function validateChange(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==9||!['accountId','requestKey','action','revision','beforeSen','label','afterSen','keepTarget','goalRevision'].every(k=>Object.hasOwn(v,k))||!token(v.accountId)||!token(v.requestKey)||!['rename','correct','reset','archive','restore'].includes(v.action)||!integer(v.revision,999999999)||!integer(v.beforeSen)||!integer(v.afterSen)||!integer(v.goalRevision,999999999)||typeof v.keepTarget!=='boolean'||typeof v.label!=='string'||!v.label.trim()||v.label.trim().length>80)return null;
 if(v.action!=='reset'&&!v.keepTarget)return null;
 return {...v,label:v.label.trim()};
}
const receipt="c.request_key AS requestKey,c.account_id AS accountId,c.action,c.revision,c.label,c.archived,c.before_sen AS beforeSen,c.after_sen AS afterSen,c.created_at AS createdAt,c.keep_target AS keepTarget,c.goal_revision AS goalRevision";
export function createManagementStore(db,{contributions=false}={}){
 return {
 async read(subject,hash,now){
  const args=[subject,hash,now,now];
  const r=await db.batch([
   db.prepare(scope).bind(...args),
   db.prepare("SELECT a.id,a.current_label AS label,a.archived,a.revision,a.balance_sen AS balanceSen,a.opening_only AS openingOnly,a.created_at AS createdAt FROM ("+scope+") s JOIN finance_managed_accounts a ON a.workspace_id=s.workspace_id WHERE a.purpose='wedding' AND a.visibility='shared' ORDER BY a.archived,a.created_at,a.id").bind(...args),
   db.prepare("SELECT "+receipt+",CASE WHEN c.actor_id=s.user_id THEN 'you' ELSE 'partner' END AS actor FROM ("+scope+") s JOIN finance_account_changes c ON c.workspace_id=s.workspace_id ORDER BY c.change_seq DESC LIMIT 100").bind(...args),
   db.prepare("SELECT e.id,e.destination_id AS accountId,e.amount_sen AS amountSen,e.created_at AS createdAt,CASE WHEN e.actor_id=s.user_id THEN 'you' ELSE 'partner' END AS actor FROM ("+scope+") s JOIN finance_events e ON e.workspace_id=s.workspace_id JOIN finance_accounts a ON a.id=e.destination_id WHERE a.visibility='shared' AND a.purpose='wedding' AND e.kind='opening' AND NOT EXISTS(SELECT 1 FROM finance_account_changes c WHERE c.opening_id=e.id) ORDER BY e.event_seq DESC LIMIT 100").bind(...args),
   ...(contributions?[contributionActivityStatement(db,subject,hash,now)]:[])
  ]);
  return r[0].results.length===1?{accounts:r[1].results,changes:r[2].results,openings:r[3].results,...(contributions?{contributions:r[4].results}:{})}:null;
 },
 async change(subject,hash,input,now){
  const v=validateChange(input);if(!v)return {status:'invalid'};
  const args=[subject,hash,now,now],archived=['reset','archive'].includes(v.action)?1:0;
  const existing=async()=>await db.prepare("SELECT "+receipt+" FROM ("+scope+") s JOIN finance_account_changes c ON c.workspace_id=s.workspace_id AND c.actor_id=s.user_id WHERE c.request_key=?").bind(...args,v.requestKey).first();
  const match=r=>r&&r.accountId===v.accountId&&r.action===v.action&&r.revision===v.revision+1&&r.beforeSen===v.beforeSen&&r.afterSen===v.afterSen&&r.label===v.label&&r.keepTarget===(v.keepTarget?1:0)&&r.goalRevision===v.goalRevision;
  const old=await existing();if(old)return match(old)?{status:'saved',receipt:old}:{status:'conflict'};
  // All effects, including optional goal clearing, occur in one D1 batch.
  const reverseId=randomId(),openingId=randomId();
  const q="INSERT INTO finance_account_changes(request_key,workspace_id,account_id,actor_id,revision,action,label,archived,before_sen,after_sen,keep_target,goal_revision,event_watermark,reverse_id,opening_id,created_at) SELECT ?,a.workspace_id,a.id,s.user_id,?,?,?,?,?,?,?,?,COALESCE((SELECT MAX(event_seq) FROM finance_events),0),?,?,? FROM ("+scope+") s JOIN finance_managed_accounts a ON a.workspace_id=s.workspace_id WHERE a.id=? AND a.visibility='shared' AND a.purpose='wedding' AND a.revision=? AND a.balance_sen=? AND (?=1 OR COALESCE((SELECT MAX(revision) FROM finance_goals WHERE workspace_id=a.workspace_id),0)=?) AND NOT EXISTS(SELECT 1 FROM finance_account_changes WHERE request_key=?) RETURNING request_key";
  try{
   const results=await db.batch([
    db.prepare(q).bind(v.requestKey,v.revision+1,v.action,v.label,archived,v.beforeSen,v.afterSen,v.keepTarget?1:0,v.goalRevision,reverseId,openingId,now,...args,v.accountId,v.revision,v.beforeSen,v.keepTarget?1:0,v.goalRevision,v.requestKey),
    db.prepare("INSERT INTO finance_goals(workspace_id,revision,actor_id,target_sen,created_at) SELECT c.workspace_id,?,s.user_id,NULL,? FROM ("+scope+") s JOIN finance_account_changes c ON c.workspace_id=s.workspace_id AND c.actor_id=s.user_id WHERE c.request_key=? AND c.reverse_id=? AND c.keep_target=0 AND ?=0 AND c.action='reset' AND COALESCE((SELECT MAX(revision) FROM finance_goals WHERE workspace_id=c.workspace_id),0)=? AND (SELECT target_sen FROM finance_goals WHERE workspace_id=c.workspace_id ORDER BY revision DESC LIMIT 1) IS NOT NULL").bind(v.goalRevision+1,now,...args,v.requestKey,reverseId,v.keepTarget?1:0,v.goalRevision)
   ]);
   const r=await existing();if(match(r))return {status:'saved',receipt:r};
   return {status:(await db.prepare(scope).bind(...args).first())?'conflict':'denied'};
  }catch(e){if(String(e).includes('finance change conflict'))return {status:'conflict'};throw e;}
 }
 };
}
const json=(data,status=200,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export function createManagementHandler({enabled=false,origin,sessions,store,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{try{
  const url=new URL(request.url);if(url.origin!==origin||url.pathname!=='/api/finance/manage'||url.search||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
  if(!enabled)return json({error:'finance_not_enabled'},503);
  if(!['GET','POST'].includes(request.method))return json({error:'method_not_allowed'},405);
  if(request.method==='POST'&&request.headers.get('origin')!==origin)return json({error:'forbidden'},403);
  const id=readCookie(request);if(!id)return json({error:'unauthorized'},401,true);const identity=await sessions.authenticate(id);if(!identity?.subject)return json({error:'unauthorized'},401,true);
  const hash=await digest(id);
  if(request.method==='GET'){const data=await store.read(identity.subject,hash,now());return data?json(data):json({error:'not_permitted'},403);}
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
  const v=validateChange(await readBody(request));if(!v)return json({error:'invalid_request'},400);
  const r=await store.change(identity.subject,hash,v,now());return r.status==='saved'?json({receipt:r.receipt}):r.status==='conflict'?json({error:'change_conflict'},409):r.status==='invalid'?json({error:'invalid_request'},400):json({error:'not_permitted'},403);
 }catch{return json({error:'unavailable'},503);}};
}
