import {useEffect,useState,useRef} from 'react';
import {Bell,Smartphone} from 'lucide-react';
import {loadDeviceConfig,preparePush,enablePush,revokeDevice,pushSupported,standalone,type DeviceConfig} from './device-client';
import {Skeleton,SkeletonRegion} from '../../components/Skeleton/Skeleton';
type Locale='en'|'ms';
const copy={en:{title:'Device notifications',install:'Add Romantika to your Home Screen, then open it from there to enable notifications.',unsupported:'Notifications are not supported in this browser.',blocked:'Notifications are blocked. Check your iPhone notification settings.',enable:'Enable or renew on this device',preparing:'Preparing notifications…',ready:'Only generic updates appear on your lock screen. Device enrollment lasts up to 30 days, even when the app is closed. Signing in again or signing out revokes this installation; renew explicitly.',unavailable:'Device registration could not be confirmed.',active:'Device registration confirmed.',devices:'Registered devices',revoke:'Revoke device',revoked:'Device revoked.',date:'Expires',none:'No registered devices',notice:'Enable contribution alerts in notification preferences separately.'},ms:{title:'Pemberitahuan peranti',install:'Tambah Romantika ke Skrin Utama, kemudian buka dari situ untuk mendayakan pemberitahuan.',unsupported:'Pelayar ini tidak menyokong pemberitahuan.',blocked:'Pemberitahuan disekat. Semak tetapan pemberitahuan iPhone.',enable:'Dayakan atau perbaharui peranti ini',preparing:'Menyediakan pemberitahuan…',ready:'Hanya kemas kini umum dipaparkan pada skrin kunci. Pendaftaran sah sehingga 30 hari, walaupun aplikasi ditutup. Log masuk semula atau log keluar membatalkan peranti ini; perbaharui secara manual.',unavailable:'Pendaftaran peranti tidak dapat disahkan.',active:'Pendaftaran peranti disahkan.',devices:'Peranti berdaftar',revoke:'Batalkan peranti',revoked:'Peranti dibatalkan.',date:'Tamat',none:'Tiada peranti berdaftar',notice:'Dayakan pemberitahuan sumbangan secara berasingan dalam pilihan pemberitahuan.'}};
export function DeviceSettings({locale,embedded=false}:{locale:Locale;embedded?:boolean}){
 const c=copy[locale],alive=useRef(false),[config,setConfig]=useState<DeviceConfig|null>(null),[registration,setRegistration]=useState<ServiceWorkerRegistration|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[permission,setPermission]=useState<NotificationPermission>('default'),[status,setStatus]=useState<'loading'|'disabled'|'ready'|'error'>('loading');
 const available=pushSupported(),installed=standalone();
 useEffect(()=>{alive.current=true;let cancelled=false;void (async()=>{try{const d=await loadDeviceConfig();if(cancelled)return;if(!d){setStatus('disabled');return;}setConfig(d);setStatus('ready');if(available&&installed){setPermission(Notification.permission);const r=await preparePush();if(!cancelled)setRegistration(r);}}catch{if(!cancelled){setNotice(c.unavailable);setStatus('error');}}})();return()=>{cancelled=true;alive.current=false;};},[available,installed]);
 if(!config)return embedded?<section className="notification-devices"><h3>{c.title}</h3>{status==='loading'?<SkeletonRegion label={c.preparing}><Skeleton width="80%"/><Skeleton width="60%"/></SkeletonRegion>:<p role="status">{status==='disabled'?(locale==='ms'?'Penghantaran push belum tersedia.':'Push delivery is not available yet.'):c.unavailable}</p>}</section>:null;
 function update(message:string){if(alive.current)setNotice(message);}
 async function enable(){
  if(busy||!registration||!config)return;setBusy(true);setNotice('');
  try{const device=await enablePush(registration,config.publicKey);if(alive.current){setConfig(old=>old?{...old,devices:[device,...old.devices.filter(x=>x.id!==device.id)]}:old);update(c.active);}}catch{update(c.unavailable);}finally{if(alive.current){setPermission(Notification.permission);setBusy(false);}}
 }
 async function revoke(id:string){
  if(busy)return;setBusy(true);
  try{await revokeDevice(id);if(alive.current){setConfig(old=>old?{...old,devices:old.devices.filter(x=>x.id!==id)}:old);update(c.revoked);}}catch{update(c.unavailable);}finally{if(alive.current)setBusy(false);}
 }
 return <section className={embedded?"notification-devices":"more-group"} aria-labelledby="device-settings-title"><h3 id="device-settings-title">{c.title}</h3><div className="more-panel" style={{padding:16,display:'grid',gap:12}}>
 <p><Bell size={18} aria-hidden="true"/> {c.ready}</p><small>{c.notice}</small>
 {!installed?<p>{c.install}</p>:!available?<p>{c.unsupported}</p>:permission==='denied'?<p role="status">{c.blocked}</p>:<button className="more-dialog-out more-full" type="button" disabled={!registration||busy} onClick={()=>void enable()}>{registration?c.enable:c.preparing}</button>}
 <strong>{c.devices}</strong>{config.devices.length===0?<small>{c.none}</small>:config.devices.map(device=><div key={device.id} style={{display:'grid',gap:8}}><span><Smartphone size={16} aria-hidden="true"/> {c.date}: {new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-MY',{dateStyle:'medium',timeZone:'Asia/Kuala_Lumpur'}).format(device.expiresAt*1000)} · {device.id.slice(0,8)}</span><button type="button" className="more-dialog-stay" disabled={busy} onClick={()=>void revoke(device.id)}>{c.revoke}</button></div>)}
 {notice&&<p role="status">{notice}</p>}
 </div></section>;
}
