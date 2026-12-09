// Badging is best effort. Never infer a count from a push; verified inbox
// counts are applied only in the authenticated foreground.
export async function syncBadge(target,count,enabled=true){
 if(!target)return;
 try{if(enabled&&Number.isSafeInteger(count)&&count>0){await target.setAppBadge?.(Math.min(count,99));}else await target.clearAppBadge?.();}catch{/* unsupported or permission denied */}
}
