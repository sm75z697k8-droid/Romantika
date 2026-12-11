import {isCalendarDate,dateDistance} from '../workspace/milestone-state.mjs';
import {weddingCountdown} from './countdown.mjs';

export function relationshipMilestones(anniversary,weddingDate,today,partnerName){
 const validToday=isCalendarDate(today);
 const elapsed=validToday?dateDistance(today,anniversary):null;
 const start=!validToday?{kind:'unavailable'}:anniversary===null?{kind:'unset'}:elapsed===null||elapsed<0?{kind:'unavailable'}:{kind:'saved',date:anniversary,days:elapsed};
 const planned=weddingCountdown(weddingDate,today,anniversary);
 const wedding='date' in planned?{kind:planned.kind,date:planned.date}:planned;
 // Existing authorized profile query returns the eligible other member's
 // display name, or null. Missing optional field is not a verified negative.
 const connection=typeof partnerName==='string'&&partnerName.trim()?'connected':partnerName===null?'unconnected':'unknown';
 return {start,wedding,connection};
}
