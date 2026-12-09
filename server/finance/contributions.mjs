import {readCookie,digest,clearCookie,randomId} from '../auth/session.mjs';
import {readBody} from '../profile/handler.mjs';
import {MAX_SEN} from './ledger.mjs';
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
export function validateContribution(v){
 if(!v||!token(v.requestKey))return null;
 if(v.action==='record'&&exact(v,['action','requestKey','accountId','amountSen'])&&token(v.accountId)&&Number.isSafeInteger(v.amountSen)&&v.amountSen>0&&v.amountSen<=MAX_SEN)return {...v};
 if(v.action==='reverse'&&exact(v,['action','requestKey','eventId'])&&token(v.eventId))return {...v};
 return null;
}
const scope="SELECT m.workspace_id,m.user_id FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 JOIN auth_sessions s ON s.subject=m.user_id WHERE m.user_id=? AND s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?";
const projection="e.id AS eventId,e.kind,e.amount_sen AS amountSen,COALESCE(e.destination_id,e.source_id) AS accountId,e.related_id AS relatedId,e.created_at AS createdAt";
const receiptQuery="SELECT "+projection+" FROM ("+scope+") s JOIN finance_events e ON e.workspace_id=s.workspace_id AND e.actor_id=s.user_id JOIN finance_contribution_attributions c ON c.workspace_id=e.workspace_id AND c.contributor_id=s.user_id AND c.event_id=CASE WHEN e.kind='contribution' THEN e.id ELSE e.related_id END WHERE e.kind IN ('contribution','reversal') AND e.request_key=?";
export function createContributionStore(db){
 return {async change(subject,hash,input,now){
  const v=validateContribution(input);if(!v)return {status:'invalid'};
  const args=[subject,hash,now,now],id=randomId();
  // The first INSERT and marker insertion are atomic; the receipt is read in
  // the same batch. A replay never attaches attribution to an older event.
  const unique=" AND NOT EXISTS(SELECT 1 FROM finance_events old WHERE old.workspace_id=s.workspace_id AND old.actor_id=s.user_id AND old.request_key=?)";
  const statements=v.action==='record'?[
   db.prepare("INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,destination_id,created_at) SELECT ?,s.workspace_id,s.user_id,?,'contribution',?,a.id,? FROM ("+scope+") s JOIN finance_managed_accounts a ON a.workspace_id=s.workspace_id WHERE a.id=? AND a.purpose='wedding' AND a.visibility='shared' AND a.archived=0 AND a.balance_sen<=?"+unique+" RETURNING id").bind(id,v.requestKey,v.amountSen,now,...args,v.accountId,MAX_SEN-v.amountSen,v.requestKey),
   db.prepare("INSERT INTO finance_contribution_attributions(event_id,workspace_id,contributor_id) SELECT e.id,e.workspace_id,e.actor_id FROM ("+scope+") s JOIN finance_events e ON e.workspace_id=s.workspace_id AND e.actor_id=s.user_id WHERE e.id=? AND e.kind='contribution' RETURNING event_id").bind(...args,id)
  ]:[
   db.prepare("INSERT INTO finance_events(id,workspace_id,actor_id,request_key,kind,amount_sen,source_id,related_id,created_at) SELECT ?,s.workspace_id,s.user_id,?,'reversal',e.amount_sen,e.destination_id,e.id,? FROM ("+scope+") s JOIN finance_contribution_attributions c ON c.workspace_id=s.workspace_id AND c.contributor_id=s.user_id JOIN finance_events e ON e.workspace_id=c.workspace_id AND e.id=c.event_id JOIN finance_managed_accounts a ON a.workspace_id=e.workspace_id AND a.id=e.destination_id WHERE e.id=? AND e.kind='contribution' AND a.archived=0 AND a.visibility='shared' AND a.purpose='wedding' AND a.balance_sen>=e.amount_sen AND NOT EXISTS(SELECT 1 FROM finance_events r WHERE r.workspace_id=e.workspace_id AND r.related_id=e.id AND r.kind='reversal')"+unique+" RETURNING id").bind(id,v.requestKey,now,...args,v.eventId,v.requestKey)
  ];
  const result=await db.batch([...statements,db.prepare(receiptQuery).bind(...args,v.requestKey),db.prepare(scope).bind(...args)]);
  if(result.at(-1).results.length!==1)return {status:'denied'};
  const r=result.at(-2).results[0];
  if(!r)return {status:'conflict'};
  const same=v.action==='record'?r.kind==='contribution'&&r.accountId===v.accountId&&r.amountSen===v.amountSen:r.kind==='reversal'&&r.relatedId===v.eventId;
  if(!same)return {status:'conflict'};
  return {status:r.eventId===id?'created':'replayed',receipt:r};
 }};
}
const json=(data,status=200,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export function createContributionHandler({enabled=false,origin,sessions,store,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{try{
  const url=new URL(request.url);
  if(url.origin!==origin||url.pathname!=='/api/finance/contributions'||url.search||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
  if(!enabled)return json({error:'contributions_not_enabled'},503);
  if(request.method!=='POST')return json({error:'method_not_allowed'},405);
  if(request.headers.get('origin')!==origin)return json({error:'forbidden'},403);
  const id=readCookie(request);if(!id)return json({error:'unauthorized'},401,true);
  const identity=await sessions.authenticate(id);if(!identity?.subject)return json({error:'unauthorized'},401,true);
  if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
  const v=validateContribution(await readBody(request));if(!v)return json({error:'invalid_request'},400);
  const r=await store.change(identity.subject,await digest(id),v,now());
  if(r.status==='created'||r.status==='replayed')return json({receipt:r.receipt,replayed:r.status==='replayed'},r.status==='created'?201:200);
  return r.status==='denied'?json({error:'not_permitted'},403):r.status==='invalid'?json({error:'invalid_request'},400):json({error:'contribution_conflict'},409);
 }catch{return json({error:'unavailable'},503);}};
}
