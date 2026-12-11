export type CountdownState={kind:'unset'|'unavailable'}|{kind:'future'|'today'|'past';date:string;days:number};
export function weddingCountdown(weddingDate:string|null,today:string,anniversary?:string|null):CountdownState;
