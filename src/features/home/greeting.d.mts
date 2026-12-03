export type GreetingPeriod='morning'|'afternoon'|'evening'|'night';
export function homeGreeting(now:Date,locale:'en'|'ms',displayName:string,connected?:boolean):{greeting:string;name:string;date:string;dateTime:string;period:GreetingPeriod;note:string};
