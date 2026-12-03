export type ProfileFields={displayName:string;locale:'en'|'ms'};
export function validateProfile(body:unknown):ProfileFields|null;
export function normalizeName(value:string):string;
export function profileChanged(draft:ProfileFields,original:ProfileFields):boolean;
export function nameLength(value:string):number;
export function monogram(value:string):string;
