export const defaultSavingsName='Wedding Savings';
export function resolveSavingsName(value){if(typeof value!=='string')return null;const name=value.trim();return name.length>80?null:name||defaultSavingsName;}
