export type Dates={anniversary:string;weddingDate:string};
export function malaysiaDay(now?:number):string;
export function isCalendarDate(value:unknown):boolean;
export function dateErrors(draft:Dates,today:string):{anniversary:'invalid'|'future'|null;weddingDate:'invalid'|'chronology'|null};
export function changedDates(draft:Dates,original:Dates):boolean;
export function dateDistance(date:string,today:string):number|null;
