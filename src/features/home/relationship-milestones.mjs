import {isCalendarDate,dateDistance} from '../workspace/milestone-state.mjs';

export function relationshipMilestones(anniversary,weddingDate,today,partnerName){
 const validToday=isCalendarDate(today);
 const elapsed=validToday?dateDistance(today,anniversary):null;
 const start=!validToday?{kind:'unavailable'}:anniversary===null?{kind:'unset'}:elapsed===null||elapsed<0?{kind:'unavailable'}:{kind:'saved',date:anniversary,days:elapsed};
 const weddingDistance=validToday?dateDistance(weddingDate,today):null;
 const wedding=!validToday?{kind:'unavailable'}:weddingDate===null?{kind:'unset'}:weddingDistance===null||(start.kind==='saved'&&weddingDate<start.date)?{kind:'unavailable'}:{kind:weddingDistance>0?'future':weddingDistance===0?'today':'past',date:weddingDate};
 // Existing authorized profile query returns the eligible other member's
 // display name, or null. Missing optional field is not a verified negative.
 const connection=typeof partnerName==='string'&&partnerName.trim()?'connected':partnerName===null?'unconnected':'unknown';
 return {start,wedding,connection};
}
