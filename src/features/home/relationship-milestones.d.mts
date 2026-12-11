export type StartMilestone={kind:'unset'|'unavailable'}|{kind:'saved';date:string;days:number};
export type WeddingMilestone={kind:'unset'|'unavailable'}|{kind:'future'|'today'|'past';date:string};
export type Connection='connected'|'unconnected'|'unknown';
export function relationshipMilestones(anniversary:string|null,weddingDate:string|null,today:string,partnerName?:string|null):{start:StartMilestone;wedding:WeddingMilestone;connection:Connection};
