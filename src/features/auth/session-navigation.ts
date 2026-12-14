// Only internal known destinations or the existing invitation fragment survive reauthentication.
export function safeFragment(hash:string){
 return /^#(?:home|savings|wedding|journey|more|notifications)$/.test(hash)||/^#invite=[0-9a-f]{64}$/.test(hash)?hash:'';
}
export function recoveryUrl(hash=window.location.hash){return '/login?session=ended'+safeFragment(hash);}
export function returnUrl(hash=window.location.hash){return '/app'+safeFragment(hash);}
