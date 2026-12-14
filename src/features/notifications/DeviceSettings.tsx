import {useEffect,useRef,useState} from 'react';
import {Smartphone} from 'lucide-react';
import {loadDeviceConfig,preparePush,enablePush,revokeDevice,pushSupported,standalone,type DeviceConfig} from './device-client';
import {Skeleton,SkeletonRegion} from '../../components/Skeleton/Skeleton';

type Locale='en'|'ms';
const copy={
 en:{
  title:'Device notifications',install:'On iPhone, open Romantika in Safari, tap Share, choose Add to Home Screen, then open the new icon.',
  unsupported:'This browser doesn’t support notifications.',blocked:'Notifications are blocked. On iPhone, check Settings → Notifications → Romantika.',
  enable:'Enable on this device',register:'Register this device',renew:'Renew on this device',preparing:'Preparing notifications…',pending:'Confirming…',
  privacy:'Lock screen alerts say only that you have an update. Alerts stay on when you sign back into the same account. Sign out, switch accounts or revoke this device to stop them.',
  unavailable:'Couldn’t confirm device registration.',retry:'Try again',active:'Device registration confirmed.',
  devices:'Registered devices',thisDevice:'This device',other:'Device',revoke:'Revoke',confirm:'Revoke device',cancel:'Keep device',
  question:'Stop future alerts on this device?',revoked:'Device revoked.',revokeFailed:'Couldn’t confirm revocation. Check your devices again.',
  ongoing:'Active until turned off',date:'Expires',paused:'Choose and save at least one alert above to receive updates.',saveFirst:'Save your choices above before enabling notifications.',
  disabled:'Push delivery is not available yet.'
 },
 ms:{
  title:'Pemberitahuan peranti',install:'Pada iPhone, buka Romantika dalam Safari, ketik Kongsi, pilih Tambah ke Skrin Utama, kemudian buka ikon baharu.',
  unsupported:'Pelayar ini tidak menyokong pemberitahuan.',blocked:'Pemberitahuan disekat. Pada iPhone, semak Tetapan → Pemberitahuan → Romantika.',
  enable:'Dayakan pada peranti ini',register:'Daftar peranti ini',renew:'Perbaharui pada peranti ini',preparing:'Menyediakan pemberitahuan…',pending:'Mengesahkan…',
  privacy:'Skrin kunci hanya menunjukkan bahawa ada kemas kini. Pemberitahuan kekal aktif apabila anda log masuk semula ke akaun yang sama. Log keluar, tukar akaun atau batalkan pendaftaran peranti untuk menghentikannya.',
  unavailable:'Pendaftaran peranti tidak dapat disahkan.',retry:'Cuba lagi',active:'Pendaftaran peranti disahkan.',
  devices:'Peranti berdaftar',thisDevice:'Peranti ini',other:'Peranti',revoke:'Batalkan',confirm:'Batalkan peranti',cancel:'Kekalkan peranti',
  question:'Hentikan pemberitahuan baharu pada peranti ini?',revoked:'Pendaftaran peranti dibatalkan.',revokeFailed:'Pembatalan tidak dapat disahkan. Semak peranti anda semula.',
  ongoing:'Aktif sehingga dimatikan',date:'Tamat',paused:'Pilih dan simpan sekurang-kurangnya satu jenis pemberitahuan di atas.',saveFirst:'Simpan pilihan di atas sebelum mendayakan pemberitahuan.',
  disabled:'Penghantaran push belum tersedia.'
 }
};

export function DeviceSettings({locale,alerts,dirty}:{locale:Locale;alerts:boolean;dirty:boolean}){
 const c=copy[locale],installed=standalone(),available=pushSupported();
 const [config,setConfig]=useState<DeviceConfig|null>(null);
 const [status,setStatus]=useState<'loading'|'disabled'|'ready'|'error'>('loading');
 const [attempt,retry]=useState(0);
 const [registration,setRegistration]=useState<ServiceWorkerRegistration|null>(null);
 const [busy,setBusy]=useState(false);
 const [confirm,setConfirm]=useState<string|null>(null);
 const [notice,setNotice]=useState<'active'|'revoked'|'revokeFailed'|'unavailable'|null>(null);
 const lifetime=useRef<AbortController|null>(null);
 const permission=available?Notification.permission:'default';
 const current=config?.devices.find(d=>d.current);
 const dates=new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-MY',{dateStyle:'medium',timeZone:'Asia/Kuala_Lumpur'});

 useEffect(()=>{
  const controller=new AbortController();
  lifetime.current=controller;
  const {signal}=controller;
  setStatus('loading');setConfig(null);setNotice(null);setRegistration(null);setConfirm(null);
  const timer=window.setTimeout(()=>{controller.abort();setStatus('error');},12000);
  async function prepare(){
   try{
    const d=await loadDeviceConfig(signal);
    if(signal.aborted)return;
    setConfig(d);
    if(!d){setStatus('disabled');return;}
    if(installed&&available&&Notification.permission!=='denied'){
     const r=await preparePush();
     if(signal.aborted)return;
     setRegistration(r);
    }
    setStatus('ready');
   }catch{if(!signal.aborted)setStatus('error');}
   finally{window.clearTimeout(timer);}
  }
  void prepare();
  return()=>{window.clearTimeout(timer);controller.abort();};
 },[attempt,installed,available]);

 async function enable(){
  const signal=lifetime.current?.signal;
  if(!signal||busy||!registration||!config||dirty)return;
  setBusy(true);setNotice(null);setConfirm(null);
  try{
   const device=await enablePush(registration,config.publicKey,signal);
   if(signal.aborted)return;
   setConfig({...config,devices:[device,...config.devices.filter(x=>!x.current&&x.id!==device.id)]});
   setNotice('active');
  }catch{if(!signal.aborted&&Notification.permission!=='denied')setNotice('unavailable');}
  finally{if(!signal.aborted)setBusy(false);}
 }
 async function revoke(id:string){
  if(busy||!config||confirm!==id)return;
  setBusy(true);setNotice(null);
  try{
   await revokeDevice(id);
   setConfig({...config,devices:config.devices.filter(x=>x.id!==id)});
   setNotice('revoked');
  }catch{setNotice('revokeFailed');}
  finally{setBusy(false);setConfirm(null);}
 }
 return <section className="notification-devices" aria-labelledby="device-settings-title">
  <h3 id="device-settings-title">{c.title}</h3>
  {status==='loading'?<SkeletonRegion label={c.preparing}><Skeleton width="80%"/><Skeleton width="60%"/></SkeletonRegion>:
   status==='disabled'?<p role="status">{c.disabled}</p>:
   status==='error'?<><p role="status">{c.unavailable}</p><button type="button" className="notification-text-action" disabled={busy} onClick={()=>retry(i=>i+1)}>{c.retry}</button></>:
   <div className="notification-setup">
    {!installed?<p>{c.install}</p>:!available?<p>{c.unsupported}</p>:permission==='denied'?<p role="status">{c.blocked}</p>:<>
     {dirty||!alerts?<p>{dirty?c.saveFirst:c.paused}</p>:null}
     {(!dirty||alerts||current)&&<>
      <p>{c.privacy}</p>
      {(!current||current.renewable||permission!=='granted')&&<button type="button" className="notification-device-action" onClick={()=>void enable()} disabled={busy||dirty||!registration}>
       {busy&&!confirm?c.pending:current?c.renew:alerts?c.enable:c.register}
      </button>}
     </>}
    </>}
   </div>}
  {notice&&<p role="status">{c[notice]}</p>}
  {config&&config.devices.length>0&&status!=='loading'&&<>
   <h4>{c.devices}</h4>
   {config.devices.map(device=>{
    const name=device.current?c.thisDevice:c.other+' · '+device.id.slice(0,8);
    return <div className="notification-device" key={device.id}>
     <div className="notification-device-line">
      <Smartphone size={19} aria-hidden="true"/>
      <div><strong>{name}</strong><small>{device.expiresAt===null?c.ongoing:c.date+' · '+dates.format(device.expiresAt*1000)}</small></div>
      <button type="button" className="notification-text-action" disabled={busy} aria-expanded={confirm===device.id} aria-label={c.revoke+' · '+name} onClick={()=>{setNotice(null);setConfirm(confirm===device.id?null:device.id);}}>{c.revoke}</button>
     </div>
     {confirm===device.id&&<div className="notification-revoke">
      <p role="alert">{c.question}</p>
      <button type="button" className="notification-text-action" disabled={busy} onClick={()=>setConfirm(null)}>{c.cancel}</button>
      <button type="button" className="notification-text-action" disabled={busy} onClick={()=>void revoke(device.id)}>{c.confirm}</button>
     </div>}
    </div>;
   })}
  </>}
 </section>;
}
