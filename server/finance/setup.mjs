import {readCookie,digest,clearCookie,randomId} from '../auth/session.mjs';
import {readBody} from '../profile/handler.mjs';
import {MAX_SEN} from './ledger.mjs';
const scope="SELECT m.workspace_id,m.user_id FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 JOIN auth_sessions s ON s.subject=m.user_id WHERE m.user_id=? AND s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?";
export function validateSetup(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||![2,4].includes(Object.keys(v).length)||!Object.hasOwn(v,'label')||!Object.hasOwn(v,'openingSen')||typeof v.label!=='string'||!v.label.trim()||v.label.trim().length>80||!Number.isSafeInteger(v.openingSen)||v.openingSen<0||v.openingSen>MAX_SEN)return null;
 const legacy=Object.keys(v).length===2;
 if(!legacy&&(!Object.hasOwn(v,'targetSen')||!Object.hasOwn(v,'expectedRevision')||(v.targetSen!==null&&(!Number.isSafeInteger(v.targetSen)||v.targetSen<1||v.targetSen>MAX_SEN))||!Number.isSafeInteger(v.expectedRevision)||v.expectedRevision<0||v.expectedRevision>=1000000000))return null;
 return {label:v.label.trim(),openingSen:v.openingSen,targetSen:legacy?null:v.targetSen,expectedRevision:legacy?null:v.expectedRevision};
}
export function createSetupStore(db){
 return {async create(subject,hash,input,now){
  const v=validateSetup(input);if(!v)return 'invalid';
  const account=randomId(),args=[subject,hash,now,now];
  // Only the first shared wedding account may be created here. The batch is atomic:
  // a retry or a second partner cannot create another initial account.
  const r=await db.batch([
   db.prepare("INSERT INTO finance_accounts(id,workspace_id,created_by,label,purpose,visibility,created_at) SELECT ?,a.workspace_id,a.user_id,?,'wedding','shared',? FROM ("+scope+") a WHERE NOT EXISTS(SELECT 1 FROM finance_managed_accounts f WHERE f.workspace_id=a.workspace_id AND f.purpose='wedding' AND f.visibility='shared' AND f.archived=0) AND (? IS NULL OR COALESCE((SELECT MAX(revision) FROM finance_goals WHERE workspace_id=a.workspace_id),0)=?) RETURNING id").bind(account,v.label,now,...args,v.expectedRevision,v.expectedRevision),
   db.prepare("INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,destination_id,created_at) SELECT ?,a.workspace_id,a.user_id,?,'opening',?,f.id,? FROM ("+scope+") a JOIN finance_accounts f ON f.workspace_id=a.workspace_id AND f.created_by=a.user_id AND f.id=? WHERE ?>0").bind(randomId(),randomId(),v.openingSen,now,...args,account,v.openingSen),
   db.prepare("INSERT INTO finance_goals(workspace_id,revision,actor_id,target_sen,created_at) SELECT a.workspace_id,?,a.user_id,?,? FROM ("+scope+") a JOIN finance_accounts f ON f.workspace_id=a.workspace_id AND f.id=? WHERE ? IS NOT NULL AND ? IS NOT NULL AND ? IS NOT (SELECT target_sen FROM finance_goals WHERE workspace_id=a.workspace_id ORDER BY revision DESC LIMIT 1)").bind((v.expectedRevision??0)+1,v.targetSen,now,...args,account,v.expectedRevision,v.targetSen,v.targetSen),
   db.prepare(scope).bind(...args)
  ]);
  if(r[0].results?.length===1)return 'created';
  return r[3].results?.length===1?'conflict':'denied';
 }};
}
const json=(data,status,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export function createSetupHandler({enabled=false,origin,sessions,store,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{
  try{
   const url=new URL(request.url);
   if(url.origin!==origin||url.pathname!=='/api/finance/setup'||url.search||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
   if(!enabled)return json({error:'finance_not_enabled'},503);
   if(request.method!=='POST')return json({error:'method_not_allowed'},405);
   if(request.headers.get('origin')!==origin)return json({error:'forbidden'},403);
   const id=readCookie(request);if(!id)return json({error:'unauthorized'},401,true);
   const identity=await sessions.authenticate(id);if(!identity?.subject)return json({error:'unauthorized'},401,true);
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
   const v=validateSetup(await readBody(request));if(!v)return json({error:'invalid_request'},400);
   const r=await store.create(identity.subject,await digest(id),v.expectedRevision===null?{label:v.label,openingSen:v.openingSen}:v,now());
   return r==='created'?json({created:true},201):r==='conflict'?json({error:'setup_changed'},409):r==='invalid'?json({error:'invalid_request'},400):json({error:'not_permitted'},403);
  }catch{return json({error:'unavailable'},503);}
 };
}
