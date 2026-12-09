const integer=v=>Number.isSafeInteger(v)&&v>=0;
const token=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export function parsePreferences(p){
 if(!p||!integer(p.revision)||!['contributions','corrections','showAmounts','badge'].every(k=>typeof p[k]==='boolean'))return null;
 return {revision:p.revision,contributions:p.contributions,corrections:p.corrections,showAmounts:p.showAmounts,badge:p.badge};
}
export function parseInbox(v){
 const preferences=parsePreferences(v?.preferences);
 if(!preferences||!integer(v.unread)||!Array.isArray(v.items)||v.items.length>100)return null;
 const seen=new Set(),items=[];
 for(const i of v.items){
  if(!i||!token(i.eventId)||seen.has(i.eventId)||!['contribution','correction'].includes(i.kind)||!integer(i.createdAt)||i.createdAt>253402300799||!(i.readAt===null||integer(i.readAt))||!(i.amountSen===null||integer(i.amountSen))||(!preferences.showAmounts&&i.amountSen!==null))return null;
  seen.add(i.eventId);items.push({eventId:i.eventId,kind:i.kind,createdAt:i.createdAt,readAt:i.readAt,amountSen:i.amountSen});
 }
 if(v.unread<items.filter(i=>i.readAt===null).length)return null;
 return {preferences,items,unread:v.unread};
}
export function redactInbox(inbox){return {...inbox,items:inbox.items.map(i=>({...i,amountSen:null}))};}
export function dayKey(seconds){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).format(seconds*1000);}
export function groupInbox(items){const groups=[];for(const item of items){const day=dayKey(item.createdAt),last=groups.at(-1);if(last?.day===day)last.items.push(item);else groups.push({day,items:[item]});}return groups;}
export function preferencePayload(p){return {expectedRevision:p.revision,contributions:p.contributions,corrections:p.corrections,showAmounts:p.showAmounts,badge:p.badge};}
