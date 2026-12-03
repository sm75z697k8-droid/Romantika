// Display only: audit events are never rewritten or treated as contributions.
export function accountActivity(data,accountId=null){
 const rows=[
  ...data.changes.map(x=>({key:x.requestKey,accountId:x.accountId,when:x.createdAt,kind:x.action,delta:x.action==='correct'||x.action==='reset'?x.afterSen-x.beforeSen:null,actor:x.actor})),
  ...data.openings.map(x=>({key:x.id,accountId:x.accountId,when:x.createdAt,kind:'opening',delta:x.amountSen,actor:x.actor}))
 ];
 return rows.filter(x=>accountId===null||x.accountId===accountId).sort((a,b)=>b.when-a.when).slice(0,20);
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
