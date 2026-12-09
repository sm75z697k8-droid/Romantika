import {syncBadge} from './badge.mjs';
type Device={id:string;createdAt:number;expiresAt:number};
export type DeviceConfig={publicKey:string;devices:Device[]};
const endpoint='/api/notifications/devices';
const validKey=(key:string)=>/^[A-Za-z0-9_-]{87}$/.test(key);
function keyBytes(key:string):Uint8Array<ArrayBuffer>{if(!validKey(key))throw Error('Invalid push configuration');return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));}
export function pushSupported(){return window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;}
export function standalone(){return matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;}
export async function loadDeviceConfig():Promise<DeviceConfig|null>{
 const r=await fetch(endpoint,{credentials:'same-origin',cache:'no-store'});
 if(r.status===503){const body=await r.json();if(body?.error==='push_not_enabled')return null;}if(!r.ok)throw Error('Device settings unavailable');
 const d=await r.json();if(!validKey(d.publicKey)||!Array.isArray(d.devices)||!d.devices.every((x:Device)=>/^[a-f0-9]{64}$/.test(x.id)&&Number.isSafeInteger(x.createdAt)&&Number.isSafeInteger(x.expiresAt)))throw Error('Invalid device settings');
 return d;
}
export async function preparePush(){if(!pushSupported())throw Error('Unsupported');await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});return await navigator.serviceWorker.ready;}
// Called directly from a user gesture, with registration and key already ready.
// Do not request permission on page load.
export async function enablePush(registration:ServiceWorkerRegistration,publicKey:string){
 if(!pushSupported()||!standalone()||Notification.permission==='denied')throw Error('Permission unavailable');
 const sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(publicKey)});
 try{
  const r=await fetch(endpoint,{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify(sub.toJSON())});
  if(!r.ok)throw Error('Registration not confirmed');
  const d=await r.json();if(!/^[a-f0-9]{64}$/.test(d.device?.id))throw Error('Registration not confirmed');return d.device as Device;
 }catch(e){await sub.unsubscribe().catch(()=>false);throw e;}
}
export async function revokeDevice(id:string){
 const r=await fetch(endpoint,{method:'DELETE',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId:id})});if(!r.ok)throw Error('Revocation not confirmed');
}
export async function localPushProof():Promise<PushSubscriptionJSON|null>{
 if(!('serviceWorker' in navigator))return null;
 try{const r=await navigator.serviceWorker.getRegistration('/');const sub=await r?.pushManager.getSubscription();return sub?.toJSON()??null;}catch{return null;}
}
export async function clearLocalPush(){
 void syncBadge(navigator,0);
 if(!('serviceWorker' in navigator))return;
 try{const r=await navigator.serviceWorker.getRegistration('/');const sub=await r?.pushManager.getSubscription();await sub?.unsubscribe();}catch{/* server session revocation remains authoritative */}
}
