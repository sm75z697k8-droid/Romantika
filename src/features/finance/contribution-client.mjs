const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000000;
const time=v=>Number.isSafeInteger(v)&&v>=0&&v<=8640000000000;
export const contributionKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,'0')).join('');
export function isContributionActivity(v){
 return !!v&&token(v.eventId)&&token(v.originalId)&&token(v.accountId)&&typeof v.label==='string'&&v.label.trim().length>0&&v.label.length<=80&&['contribution','reversal'].includes(v.kind)&&money(v.amountSen)&&v.amountSen>0&&time(v.createdAt)&&['you','partner','unallocated'].includes(v.actor)&&[0,1].includes(v.reversed)&&[0,1].includes(v.canReverse)&&(v.kind==='contribution'?v.eventId===v.originalId:v.eventId!==v.originalId&&v.reversed===1)&&(!v.canReverse||v.kind==='contribution'&&v.actor==='you'&&!v.reversed);
}
export function isContributionData(v){
 return !!v&&Array.isArray(v.accounts)&&v.accounts.every(a=>a&&token(a.id)&&typeof a.label==='string'&&a.label.trim().length>0&&a.label.length<=80&&money(a.balanceSen))&&new Set(v.accounts.map(a=>a.id)).size===v.accounts.length&&Array.isArray(v.activity)&&v.activity.length<=100&&v.activity.every(isContributionActivity)&&new Set(v.activity.map(a=>a.eventId)).size===v.activity.length;
}
export function matchesContributionReceipt(response,pending){
 const r=response?.receipt,p=pending?.payload;
 return !!r&&!!p&&typeof response.replayed==='boolean'&&token(r.eventId)&&token(r.accountId)&&time(r.createdAt)&&money(r.amountSen)&&r.amountSen>0&&r.amountSen===pending.amountSen&&r.accountId===pending.accountId&&(p.action==='record'?r.kind==='contribution'&&r.relatedId===null&&r.accountId===p.accountId&&r.amountSen===p.amountSen:p.action==='reverse'&&r.kind==='reversal'&&r.relatedId===p.eventId&&r.eventId!==p.eventId);
}
export function canRecordContribution(account,amount){
 return !!account&&money(account.balanceSen)&&money(amount)&&amount>0&&account.balanceSen<=1000000000000-amount;
}
