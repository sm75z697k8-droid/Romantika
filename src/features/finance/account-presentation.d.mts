type ActivityInput={changes:{requestKey:string;accountId:string;createdAt:number;action:string;afterSen:number;beforeSen:number;actor?:string;revision?:number}[];openings:{id:string;accountId:string;createdAt:number;amountSen:number;actor:string}[];contributions?:{eventId:string;accountId:string;createdAt:number;kind:'contribution'|'reversal';amountSen:number;actor:string}[]};
export type ActivityRow={key:string;accountId:string;when:number;kind:string;delta:number|null;actor?:string};
export function accountActivity(data:ActivityInput,accountId?:string|null,limit?:number):ActivityRow[];
export function actionEligibility(account:{archived:number;openingOnly:number;balanceSen:number},activeCount:number):Record<'rename'|'correct'|'reset'|'archive'|'restore',boolean>;
export function activityDay(seconds:number,locale?:'en'|'ms'):string;
export function activityTime(seconds:number,locale?:'en'|'ms'):string;
export function accountIconKind(label:string):'investment'|'bank'|'cash'|'wallet';
export function archivedAt(data:ActivityInput,accountId:string):number|null;
