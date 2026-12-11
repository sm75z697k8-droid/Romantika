import {dateDistance,isCalendarDate} from '../workspace/milestone-state.mjs';

// Civil dates only: never subtract local-time instants or infer marriage status.
export function weddingCountdown(weddingDate,today,anniversary=null){
 if(!isCalendarDate(today))return {kind:'unavailable'};
 if(weddingDate===null)return {kind:'unset'};
 const days=dateDistance(weddingDate,today);
 if(days===null||(isCalendarDate(anniversary)&&weddingDate<anniversary))return {kind:'unavailable'};
 return {kind:days>0?'future':days===0?'today':'past',date:weddingDate,days};
}
