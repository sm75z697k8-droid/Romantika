import {readCookie,digest,clearCookie} from '../auth/session.mjs';
import {readBody} from '../profile/handler.mjs';
import {MAX_SEN} from './ledger.mjs';
const scope="SELECT m.workspace_id,m.user_id FROM workspace_members m JOIN auth_allowed_users u ON u.subject=m.user_id AND u.enabled=1 JOIN auth_sessions s ON s.subject=m.user_id WHERE m.user_id=? AND s.session_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND s.idle_expires_at>?";
const safe=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function summarize(rows,now){
 if(!Array.isArray(rows)||!rows.length)return null;
 if(!safe(now))throw Error('invalid time');
 const {targetSen,revision}=rows[0];
 if(!safe(revision,0,1000000000)||(targetSen!==null&&!safe(targetSen,1,MAX_SEN)))throw Error('invalid goal');
 let sum=0n,count=0;const seen=new Set();
 for(const r of rows){
  if(r.targetSen!==targetSen||r.revision!==revision)throw Error('inconsistent goal');
  if(r.id===null){if(rows.length!==1||r.balanceSen!==null)throw Error('invalid empty state');continue;}
  if(typeof r.id!=='string'||!r.id||seen.has(r.id)||!safe(r.balanceSen,0,MAX_SEN))throw Error('invalid balance');
  seen.add(r.id);sum+=BigInt(r.balanceSen);count++;
 }
 if(sum>BigInt(Number.MAX_SAFE_INTEGER))throw Error('balance overflow');
 const balanceSen=count?Number(sum):null;
 const both=balanceSen!==null&&targetSen!==null;
 let progressTenths=both?(sum*1000n+BigInt(targetSen)/2n)/BigInt(targetSen):null;
 if(both&&balanceSen<targetSen&&progressTenths>=1000n)progressTenths=999n; // never display 100% before reaching the target
 // Decimal string keeps even very large ratios exact; capped fill is separate.
 return {currency:'MYR',balanceSen,targetSen,revision,state:balanceSen===null?(targetSen===null?'unconfigured':'target_only'):targetSen===null?'no_target':balanceSen>=targetSen?'achieved':balanceSen===0?'zero':'in_progress',
  progressTenths:progressTenths===null?null:String(progressTenths),
  fillTenths:progressTenths===null?null:Number(progressTenths>1000n?1000n:progressTenths),
  remainingSen:both?Math.max(0,targetSen-balanceSen):null,surplusSen:both?Math.max(0,balanceSen-targetSen):null,verifiedAt:now};
}
// Count each explicit attribution once, excluding linked reversals.
// Archived accounts preserve historical credit. Unmarked or former-member
// contributions remain unallocated to the current couple.
const contributionCTEs=", pair AS (SELECT a.workspace_id,a.user_id,p.user_id AS partner_id FROM authorized a LEFT JOIN workspace_members p ON p.workspace_id=a.workspace_id AND p.user_id<>a.user_id), live_contributions AS (SELECT e.workspace_id,e.amount_sen,c.contributor_id FROM authorized a JOIN finance_events e ON e.workspace_id=a.workspace_id AND e.kind='contribution' JOIN finance_accounts f ON f.workspace_id=e.workspace_id AND f.id=e.destination_id AND f.visibility='shared' AND f.purpose='wedding' LEFT JOIN finance_contribution_attributions c ON c.workspace_id=e.workspace_id AND c.event_id=e.id WHERE NOT EXISTS(SELECT 1 FROM finance_events r WHERE r.workspace_id=e.workspace_id AND r.kind='reversal' AND r.related_id=e.id)), contribution_totals AS (SELECT p.workspace_id,CASE WHEN p.partner_id IS NULL THEN 0 ELSE 1 END AS partnerConnected,COALESCE(SUM(CASE WHEN e.contributor_id=p.user_id THEN e.amount_sen ELSE 0 END),0) AS youSen,CASE WHEN p.partner_id IS NULL THEN NULL ELSE COALESCE(SUM(CASE WHEN e.contributor_id=p.partner_id THEN e.amount_sen ELSE 0 END),0) END AS partnerSen,COALESCE(SUM(CASE WHEN e.contributor_id IS NULL OR (e.contributor_id<>p.user_id AND (p.partner_id IS NULL OR e.contributor_id<>p.partner_id)) THEN e.amount_sen ELSE 0 END),0) AS unallocatedSen FROM pair p LEFT JOIN live_contributions e ON e.workspace_id=p.workspace_id GROUP BY p.workspace_id,p.user_id,p.partner_id)";
export function summarizeContributions(rows){
 if(!rows.length)return null;
 const {partnerConnected,youSen,partnerSen,unallocatedSen}=rows[0];
 if(![0,1].includes(partnerConnected)||!safe(youSen)||!safe(unallocatedSen)||(partnerConnected?!safe(partnerSen):partnerSen!==null))throw Error('invalid contribution summary');
 for(const r of rows)if(r.partnerConnected!==partnerConnected||r.youSen!==youSen||r.partnerSen!==partnerSen||r.unallocatedSen!==unallocatedSen)throw Error('inconsistent contribution summary');
 const combined=BigInt(youSen)+BigInt(partnerSen??0);
 if(combined+BigInt(unallocatedSen)>BigInt(Number.MAX_SAFE_INTEGER))throw Error('contribution overflow');
 return {youSen,partnerSen,combinedSen:Number(combined),unallocatedSen,partnerState:partnerConnected?'connected':'not_connected'};
}
export function createSummaryStore(db,{contributions=false}={}){
 return {
  async read(subject,hash,now){
   const q="WITH authorized AS ("+scope+"), latest AS (SELECT g.* FROM finance_goals g JOIN authorized a ON a.workspace_id=g.workspace_id ORDER BY g.revision DESC LIMIT 1)"+(contributions?contributionCTEs:"")+" SELECT b.id,b.balance_sen AS balanceSen,g.target_sen AS targetSen,COALESCE(g.revision,0) AS revision"+(contributions?",c.partnerConnected,c.youSen,c.partnerSen,c.unallocatedSen":"")+" FROM authorized a LEFT JOIN latest g ON g.workspace_id=a.workspace_id LEFT JOIN finance_managed_accounts b ON b.workspace_id=a.workspace_id AND b.visibility='shared' AND b.purpose='wedding' AND b.archived=0"+(contributions?" JOIN contribution_totals c ON c.workspace_id=a.workspace_id":"")+" ORDER BY b.id";
   const r=await db.prepare(q).bind(subject,hash,now,now).all();
   const summary=summarize(r.results,now);
   return summary&&contributions?{...summary,contributions:summarizeContributions(r.results)}:summary;
  },
  async setTarget(subject,hash,targetSen,expectedRevision,now){
   if((targetSen!==null&&!safe(targetSen,1,MAX_SEN))||!safe(expectedRevision,0,999999999))return {status:'invalid'};
   const q="INSERT INTO finance_goals(workspace_id,revision,actor_id,target_sen,created_at) SELECT a.workspace_id,?,a.user_id,?,? FROM ("+scope+") a WHERE COALESCE((SELECT MAX(g.revision) FROM finance_goals g WHERE g.workspace_id=a.workspace_id),0)=? RETURNING revision";
   const r=await db.prepare(q).bind(expectedRevision+1,targetSen,now,subject,hash,now,now,expectedRevision).first();
   if(r)return {status:'saved',revision:r.revision};
   const current=await this.read(subject,hash,now);
   return current?{status:'conflict',revision:current.revision}:{status:'denied'};
  }
 };
}
const json=(data,status=200,clear=false)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store, private','x-content-type-options':'nosniff','referrer-policy':'no-referrer',...(clear?{'set-cookie':clearCookie()}:{})}});
export function createSummaryHandler({enabled=false,origin,sessions,store,now=()=>Math.floor(Date.now()/1000)}){
 return async request=>{
  try{
   const url=new URL(request.url);
   if(url.origin!==origin||url.pathname!=='/api/finance/summary'||url.search||request.headers.get('sec-fetch-site')==='cross-site')return json({error:'forbidden'},403);
   if(!enabled)return json({error:'finance_not_enabled'},503);
   if(!['GET','PATCH'].includes(request.method))return json({error:'method_not_allowed'},405);
   if(request.method==='PATCH'&&request.headers.get('origin')!==origin)return json({error:'forbidden'},403);
   const id=readCookie(request);if(!id)return json({error:'unauthorized'},401,true);
   const identity=await sessions.authenticate(id);if(!identity?.subject)return json({error:'unauthorized'},401,true);
   const hash=await digest(id);
   if(request.method==='GET'){
    const summary=await store.read(identity.subject,hash,now());
    return summary?json({summary}):json({error:'not_permitted'},403);
   }
   if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return json({error:'invalid_request'},415);
   const v=await readBody(request);
   if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||!Object.hasOwn(v,'targetSen')||!Object.hasOwn(v,'expectedRevision'))return json({error:'invalid_request'},400);
   const r=await store.setTarget(identity.subject,hash,v.targetSen,v.expectedRevision,now());
   if(r.status==='saved')return json({revision:r.revision});
   if(r.status==='conflict')return json({error:'target_changed',revision:r.revision},409);
   return r.status==='invalid'?json({error:'invalid_target'},400):json({error:'not_permitted'},403);
  }catch{return json({error:'unavailable'},503);}
 };
}
