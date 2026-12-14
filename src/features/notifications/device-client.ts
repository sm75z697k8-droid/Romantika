import {syncBadge} from './badge.mjs';
type Device={id:string;createdAt:number;expiresAt:number|null;current:boolean;renewable?:boolean};
function parseDevice(value:unknown,enrolled=false):Device{
 const d=value as Device;
 if(!d||typeof d.id!=='string'||!/^[a-f0-9]{64}$/.test(d.id)||
    !Number.isSafeInteger(d.createdAt)||d.createdAt<0||
    (d.renewable!==undefined&&typeof d.renewable!=='boolean')||
    (d.expiresAt!==null&&(!Number.isSafeInteger(d.expiresAt)||d.expiresAt<=d.createdAt||d.expiresAt>253402300799))||(!enrolled&&typeof d.current!=='boolean')){
  throw Error('Invalid device');
 }
 return {id:d.id,createdAt:d.createdAt,expiresAt:d.expiresAt,current:enrolled||d.current,renewable:d.renewable!==false&&d.expiresAt!==null};
}
export type DeviceConfig={publicKey:string;devices:Device[]};
const endpoint='/api/notifications/devices';
const validKey=(key:string)=>/^[A-Za-z0-9_-]{87}$/.test(key);
function keyBytes(key:string):Uint8Array<ArrayBuffer>{if(!validKey(key))throw Error('Invalid push configuration');return Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')+'='),c=>c.charCodeAt(0));}
export function pushSupported(){return window.isSecureContext&&'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;}
export function standalone(){return matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;}
export async function loadDeviceConfig(signal:AbortSignal):Promise<DeviceConfig|null>{
 const r=await fetch(endpoint,{credentials:'same-origin',cache:'no-store',signal});
 if(r.status===503){const body=await r.json();if(body?.error==='push_not_enabled')return null;}if(!r.ok)throw Error('Device settings unavailable');
 const d=await r.json();
 if(typeof d?.publicKey!=='string'||!validKey(d.publicKey)||!Array.isArray(d.devices)||d.devices.length>5)throw Error('Invalid device settings');
 const devices:Device[]=d.devices.map((v:unknown)=>parseDevice(v));
 if(devices.filter(x=>x.current).length>1||new Set(devices.map(x=>x.id)).size!==devices.length)throw Error('Ambiguous devices');
 return {publicKey:d.publicKey,devices};
}
export async function preparePush(){if(!pushSupported())throw Error('Unsupported');await navigator.serviceWorker.register('/sw.js',{scope:'/',updateViaCache:'none'});return await navigator.serviceWorker.ready;}
// Called directly from a user gesture, with registration and key already ready.
// Do not request permission on page load.
export async function enablePush(registration:ServiceWorkerRegistration,publicKey:string,signal:AbortSignal){
 if(signal.aborted||!pushSupported()||!standalone()||Notification.permission==='denied')throw Error('Permission unavailable');
 const previous=registration.pushManager.getSubscription().catch(()=>undefined);
 const sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(publicKey)});
 try{
  signal.throwIfAborted();
  const r=await fetch(endpoint,{method:'POST',signal,credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({keepActive:true,subscription:sub.toJSON()})});
  if(!r.ok)throw Error('Registration not confirmed');
  return parseDevice((await r.json()).device,true);
 }catch(e){
  // A failed renewal must not tear down a previously authorized subscription.
  if((await previous)===null)await sub.unsubscribe().catch(()=>false);
  throw e;
 }
}
export async function revokeDevice(id:string){
 const r=await fetch(endpoint,{method:'DELETE',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({deviceId:id})});if(!r.ok||(await r.json())?.saved!==true)throw Error('Revocation not confirmed');
}
export async function localPushProof():Promise<PushSubscriptionJSON|null>{
 if(!('serviceWorker' in navigator))return null;
 try{const r=await navigator.serviceWorker.getRegistration('/');const sub=await r?.pushManager.getSubscription();return sub?.toJSON()??null;}catch{return null;}
}
// Only inspect a subscription the user previously enabled. Never request
// permission, subscribe, or restore from saved credentials during login.
export async function pushLoginProof(){
 const proof=await Promise.race([localPushProof(),new Promise<null>(resolve=>window.setTimeout(()=>resolve(null),3000))]);
 const keepDevice=!!proof&&pushSupported()&&standalone()&&Notification.permission==='granted';
 return {proof,keepDevice};
}
export async function finishPushLogin(keepDevice:boolean,retained:unknown){
 if(keepDevice&&retained===true)return;
 await Promise.race([clearLocalPush(),new Promise<void>(resolve=>window.setTimeout(resolve,750))]);
}
export async function clearLocalPush(){
 void syncBadge(navigator,0);
 if(!('serviceWorker' in navigator))return;
 try{const r=await navigator.serviceWorker.getRegistration('/');const sub=await r?.pushManager.getSubscription();await sub?.unsubscribe();}catch{/* server session revocation remains authoritative */}
}
