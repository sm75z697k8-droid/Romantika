// Only internal known destinations or the existing invitation fragment survive reauthentication.
export function safeFragment(hash:string){
 return /^#(?:home|savings|wedding|journey|more|notifications)$/.test(hash)||/^#invite=[0-9a-f]{64}$/.test(hash)?hash:'';
}
// An accepted tap can race the profile, finance and inbox session checks.
// Keep a bit in this document only. Every concurrent redirect must see it.
export const inboxFragment='#notifications';
let inboxPending=false;
export function setInboxPending(pending:boolean){inboxPending=pending;}
export function recoveryUrl(hash=inboxPending?inboxFragment:window.location.hash){
 return '/login?session=ended'+safeFragment(hash);
}
export function returnUrl(hash=window.location.hash){return '/app'+safeFragment(hash);}
