export function malaysiaDay(now=Date.now()){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(now));
 const part=k=>parts.find(p=>p.type===k).value;
 return part('year')+'-'+part('month')+'-'+part('day');
}
export function isCalendarDate(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.slice(0,4)<'1900'||value.slice(0,4)>'9999')return false;
 const ms=Date.parse(value+'T00:00:00Z');return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value;
}
export function dateErrors(draft,today){
 const a=draft.anniversary,w=draft.weddingDate;
 return {anniversary:a&&!isCalendarDate(a)?'invalid':a&&a>today?'future':null,weddingDate:w&&!isCalendarDate(w)?'invalid':a&&w&&isCalendarDate(a)&&w<a?'chronology':null};
}
export function changedDates(draft,original){return draft.anniversary!==original.anniversary||draft.weddingDate!==original.weddingDate;}
export function dateDistance(date,today){
 if(!isCalendarDate(date)||!isCalendarDate(today))return null;
 return Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000);
}
