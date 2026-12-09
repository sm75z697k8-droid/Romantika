// Shared presentation contract; no credentials or financial values stored in browser storage.
export function parseAmount(v){
 if(typeof v!=='string'||!/^(?:0|[1-9][0-9]{0,10})(?:\.[0-9]{1,2})?$/.test(v.trim()))return null;
 const [a,b='']=v.trim().split('.'),sen=BigInt(a)*100n+BigInt(b.padEnd(2,'0'));
 return sen<=1000000000000n?Number(sen):null;
}
const safe=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
export function isContributionSummary(v){
 if(!v||typeof v!=='object'||Array.isArray(v)||!safe(v.youSen)||!safe(v.combinedSen)||!safe(v.unallocatedSen))return false;
 if(v.partnerState==='connected'){if(!safe(v.partnerSen))return false;}
 else if(v.partnerState!=='not_connected'||v.partnerSen!==null)return false;
 const combined=BigInt(v.youSen)+BigInt(v.partnerSen??0);
 return combined===BigInt(v.combinedSen)&&combined+BigInt(v.unallocatedSen)<=BigInt(Number.MAX_SAFE_INTEGER);
}
export function isSummary(v){
 if(!v||typeof v!=='object'||v.currency!=='MYR'||!safe(v.revision,0,1000000000)||!safe(v.verifiedAt,0,8640000000000))return false;
 if(Object.hasOwn(v,'contributions')&&!isContributionSummary(v.contributions))return false;
 const b=v.balanceSen,t=v.targetSen;
 if(b!==null&&!safe(b)||t!==null&&!safe(t,1,1000000000000))return false;
 const state=b===null?(t===null?'unconfigured':'target_only'):t===null?'no_target':b>=t?'achieved':b===0?'zero':'in_progress';
 if(v.state!==state)return false;
 if(b===null||t===null)return ['progressTenths','fillTenths','remainingSen','surplusSen'].every(k=>v[k]===null);
 let p=(BigInt(b)*1000n+BigInt(t)/2n)/BigInt(t);
 if(b<t&&p>=1000n)p=999n;
 return v.progressTenths===String(p)&&v.fillTenths===Number(p>1000n?1000n:p)&&v.remainingSen===Math.max(0,t-b)&&v.surplusSen===Math.max(0,b-t);
}
export function formatSen(sen,locale='en'){
 if(!safe(sen))throw Error('Invalid monetary amount');
 const n=BigInt(sen);
 return new Intl.NumberFormat(locale==='ms'?'ms-MY':'en-MY').format(n/100n)+'.'+String(n%100n).padStart(2,'0');
}
export function formatProgress(tenths,locale='en'){
 if(typeof tenths!=='string'||!/^\d{1,19}$/.test(tenths))throw Error('Invalid progress');
 const n=BigInt(tenths);
 return new Intl.NumberFormat(locale==='ms'?'ms-MY':'en-MY').format(n/10n)+'.'+String(n%10n)+'%';
}
export function initialPrivacy(storage){
 try{return storage.getItem('romantika.finance.hidden')!=='false';}catch{return true;}
}
export function canKeepSummary(receivedAt,now){return safe(receivedAt)&&safe(now)&&now>=receivedAt&&now-receivedAt<120000;}
