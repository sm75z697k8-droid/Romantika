// Display only: audit events are never rewritten or treated as contributions.
export function accountActivity(data,accountId=null,limit=20){
 const rows=[
  ...data.changes.map(x=>({key:x.requestKey,accountId:x.accountId,when:x.createdAt,kind:x.action,delta:x.action==='correct'||x.action==='reset'?x.afterSen-x.beforeSen:null,actor:x.actor})),
  ...data.openings.map(x=>({key:x.id,accountId:x.accountId,when:x.createdAt,kind:'opening',delta:x.amountSen,actor:x.actor})),
  ...(data.contributions??[]).map(x=>({key:x.eventId,accountId:x.accountId,when:x.createdAt,kind:x.kind==='reversal'?'contribution_reversal':'contribution',delta:x.kind==='reversal'?-x.amountSen:x.amountSen,actor:x.actor}))
 ];
 return rows.filter(x=>accountId===null||x.accountId===accountId).sort((a,b)=>b.when-a.when).slice(0,limit);
}
export function actionEligibility(account,activeCount){
 return {rename:!account.archived,correct:!account.archived&&!!account.openingOnly,reset:!account.archived&&!!account.openingOnly&&activeCount===1,archive:!account.archived&&account.balanceSen===0,restore:!!account.archived&&account.balanceSen===0&&activeCount===0};
}
export function activityDay(seconds,locale='en'){
 return new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-MY',{timeZone:'Asia/Kuala_Lumpur',day:'numeric',month:'long',year:'numeric'}).format(seconds*1000);
}
export function activityTime(seconds,locale='en'){
 return new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-MY',{timeZone:'Asia/Kuala_Lumpur',hour:'numeric',minute:'2-digit'}).format(seconds*1000);
}

// The label is only a visual hint, not verified account metadata or a connection to a bank.
export function accountIconKind(label){
 const name=label.trim().toLowerCase();
 if(/^(asb|asnb)(?:\b|\s)/.test(name))return 'investment';
 if(/\b(bank|maybank|cimb|rhb|hong leong|public bank|bank islam|ambank|ryt)\b/.test(name))return 'bank';
 if(/\b(cash|tunai)\b/.test(name))return 'cash';
 return 'wallet';
}
export function archivedAt(data,accountId){
 const rows=data.changes.filter(x=>x.accountId===accountId).sort((a,b)=>b.createdAt-a.createdAt||(b.revision??0)-(a.revision??0));
 const state=rows.find(x=>['archive','reset','restore'].includes(x.action));
 return state&&state.action!=='restore'?state.createdAt:null;
}
