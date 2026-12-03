export function validateProfile(body){
  if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['displayName','locale'].includes(k)))return null;
  if(typeof body.displayName!=='string'||!['en','ms'].includes(body.locale))return null;
  const displayName=normalizeName(body.displayName);
  if(!displayName||Array.from(displayName).length>60||/[\p{Cc}\p{Cf}]/u.test(displayName)||!/[\p{L}\p{N}]/u.test(displayName))return null;
  return {displayName,locale:body.locale};
}
export function normalizeName(value){return value.normalize('NFC').trim().replace(/\s+/gu,' ');}
export function profileChanged(draft,original){return normalizeName(draft.displayName)!==original.displayName||draft.locale!==original.locale;}
export function nameLength(value){return Array.from(normalizeName(value)).length;}
export function monogram(value){return Array.from(normalizeName(value))[0]?.toLocaleUpperCase()??'';}
