import {useEffect,useRef,useState,useLayoutEffect,type ReactNode} from 'react';
import {CalendarHeart,ChevronRight,Heart,HeartHandshake,LockKeyhole,LogOut,Mail,RefreshCw,ShieldCheck,UserRound,X,Sun,Moon,Monitor,Database,Info,Check,Pencil,AlertCircle,Languages} from 'lucide-react';
import type {Profile} from '../profile/ProfileOnboarding';
import {formatMilestone,type Workspace} from '../workspace/WorkspaceChapter';
import {useAppearance,type Theme} from '../appearance/appearance';
import {connectionState,parseInvitationStatus,type InvitationStatus} from './connection.mjs';
import {recoveryUrl} from '../auth/session-navigation';
import {useRetainedSheet,useSheetMotion} from '../../components/SettingsEditor/useSheetMotion';
import {DeviceSettings} from '../notifications/DeviceSettings';
import './more.css';
declare const __ROMANTIKA_VERSION__:string;
export type MoreDestination='edit'|'workspace-edit'|'invitation';
export type MoreFocus=MoreDestination|'language';
type Props={profileNotice:boolean;milestoneNotice:boolean;profile:Profile;workspace:Workspace;syncing:boolean;lastSynced:number|null;busy:boolean;problem:string;onOpen:(destination:MoreDestination,focus?:MoreFocus)=>void;onRefresh:()=>void;onSignOut:()=>void;returnFocus:MoreFocus|null;returnScroll:number;onFocusRestored:()=>void};
const copy={
 en:{eyebrow:'OUR LITTLE WORLD',title:'A little more of us.',intro:'A space that belongs to us.',connection:'OUR CONNECTION',private:'Private',you:'You',owner:'Owner',member:'Partner',partner:'Your partner',connected:'Better, together.',waiting:'Made for two.',pendingTitle:'One step closer.',pending:'Invitation pending',expired:'Invitation expired',revoked:'Invitation revoked',none:'Not connected yet',unknown:'Checking invitation status…',unavailable:'Connection status unavailable',both:'Both accounts connected',manage:'Manage invitation',view:'View connection',milestones:'OUR MILESTONES',anniversary:'Anniversary',wedding:'Wedding date',edit:'Edit',readonly:'Owner manages dates',personal:'PERSONAL',profile:'Your profile',language:'Language',appearance:'Appearance',security:'ACCOUNT & PRIVACY',account:'Security',data:'Data & privacy',sync:'Synchronization',checking:'Checking securely…',checked:'Last checked',notChecked:'Not checked yet',refresh:'Refresh workspace',out:'Sign out',confirm:'Sign out of Romantika?',confirmNote:'Your saved plans and shared workspace remain here when you return.',stay:'Stay here',signing:'Signing out…',tagline:'A future we build together.',close:'Close',apply:'Apply appearance',appearanceNote:'Choose how Romantika looks on this device.',system:'System',light:'Pearl',dark:'Midnight',securityTitle:'Your account.',securityNote:'Sign-in requires an approved account. Password recovery verifies your email and ends existing Romantika sessions.',recover:'Recover or reset password',dataTitle:'Private by nature.',dataNote:'Your profile and relationship details are shared only with authorized workspace members as applicable. Backup restoration has been rehearsed using synthetic data; downloadable backups and hosted recovery are not yet available.',about:'What’s new',aboutTitle:'Our little world.',release:'A refined connection card, compact milestones, clearer preferences and account information. Security and backup regression checks remain part of every build.',privacy:'Privacy',notSet:'Not set yet'},
 ms:{eyebrow:'DUNIA KECIL KITA',title:'Sedikit lagi tentang kita.',intro:'Ruang yang menjadi milik kita.',connection:'HUBUNGAN KITA',private:'Peribadi',you:'Anda',owner:'Pemilik',member:'Pasangan',partner:'Pasangan anda',connected:'Lebih baik, bersama.',waiting:'Untuk berdua.',pendingTitle:'Selangkah lebih dekat.',pending:'Jemputan menunggu',expired:'Jemputan tamat tempoh',revoked:'Jemputan dibatalkan',none:'Belum disambungkan',unknown:'Menyemak status jemputan…',unavailable:'Status sambungan tidak tersedia',both:'Kedua-dua akaun disambungkan',manage:'Urus jemputan',view:'Lihat hubungan',milestones:'DETIK PENTING KITA',anniversary:'Ulang tahun',wedding:'Tarikh perkahwinan',edit:'Ubah',readonly:'Pemilik mengurus tarikh',personal:'PERIBADI',profile:'Profil anda',language:'Bahasa',appearance:'Paparan',security:'AKAUN & PRIVASI',account:'Keselamatan',data:'Data & privasi',sync:'Penyegerakan',checking:'Sedang menyemak…',checked:'Semakan terakhir',notChecked:'Belum disemak',refresh:'Segar semula ruang',out:'Log keluar',confirm:'Log keluar daripada Romantika?',confirmNote:'Rancangan dan ruang bersama anda kekal tersimpan apabila anda kembali.',stay:'Kekal di sini',signing:'Sedang log keluar…',tagline:'Masa depan yang kita bina bersama.',close:'Tutup',apply:'Gunakan paparan',appearanceNote:'Pilih rupa Romantika pada peranti ini.',system:'Sistem',light:'Pearl',dark:'Midnight',securityTitle:'Akaun anda.',securityNote:'Log masuk memerlukan akaun yang diluluskan. Pemulihan kata laluan mengesahkan e-mel dan menamatkan sesi Romantika sedia ada.',recover:'Pulih atau tetapkan semula kata laluan',dataTitle:'Peribadi secara semula jadi.',dataNote:'Profil dan butiran hubungan dikongsi dengan ahli ruang yang dibenarkan mengikut keperluan. Pemulihan sandaran diuji dengan data rekaan; muat turun sandaran dan pemulihan hos belum tersedia.',about:'Perkara baharu',aboutTitle:'Dunia kecil kita.',release:'Kad hubungan yang diperhalusi, detik penting ringkas, pilihan dan maklumat akaun yang lebih jelas. Semakan keselamatan dan sandaran kekal dalam setiap binaan.',privacy:'Privasi',notSet:'Belum ditetapkan'}
};
function Row({icon,title,value,detail,onClick,id,disabled,tail}:{icon:ReactNode;title:string;value?:string;detail?:ReactNode;onClick:()=>void;id?:string;disabled?:boolean;tail?:ReactNode}){
 return <button id={id} className="more-row" type="button" onClick={onClick} disabled={disabled}><span className="more-row-icon" aria-hidden="true">{icon}</span><span className="more-row-copy"><strong>{title}</strong>{detail&&<span>{detail}</span>}</span>{value&&<span className="more-value">{value}</span>}{tail??<ChevronRight size={17} className="more-chevron" aria-hidden="true"/>}</button>;
}
type Sheet='appearance'|'security'|'privacy'|'about'|'signout';
export function MorePage({profileNotice,milestoneNotice,profile,workspace,syncing,lastSynced,busy,problem,onOpen,onRefresh,onSignOut,returnFocus,returnScroll,onFocusRestored}:Props){
 const locale=profile.locale,c=copy[locale],partner=workspace.partnerName??null,owner=workspace.role==='owner';
 const {theme,setTheme}=useAppearance();
 const [requestedSheet,setSheet]=useState<Sheet|null>(null),[draft,setDraft]=useState<Theme>(theme);
 const sheet=useRetainedSheet(requestedSheet!==null,requestedSheet);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLElement|null>(null),sheetHeading=useRef<HTMLHeadingElement>(null),stay=useRef<HTMLButtonElement>(null);
 const [invitation,setInvitation]=useState<InvitationStatus|null>(null),[verified,setVerified]=useState(false),[statusFailed,setStatusFailed]=useState(false),[clock,setClock]=useState(0);
 const offset=useRef(0);
 useLayoutEffect(()=>{if(!returnFocus)return;window.scrollTo(0,returnScroll);document.getElementById('more-'+returnFocus)?.focus({preventScroll:true});onFocusRestored();},[returnFocus,returnScroll,onFocusRestored]);
 useEffect(()=>{
  if(!owner||partner)return;
  const controller=new AbortController();setVerified(false);setStatusFailed(false);
  const timeout=window.setTimeout(()=>{setStatusFailed(true);controller.abort();},10000);
  fetch('/api/invitation',{credentials:'same-origin',cache:'no-store',signal:controller.signal}).then(async r=>{if(controller.signal.aborted)return;if(r.status===401){window.location.replace(recoveryUrl());return;}if(!r.ok)throw Error();const data=parseInvitationStatus(await r.json());if(controller.signal.aborted)return;offset.current=data.serverTime-Date.now()/1000;setClock(data.serverTime);setInvitation(data.invitation);setVerified(true);}).catch(()=>{if(!controller.signal.aborted){setVerified(false);setStatusFailed(true);}}).finally(()=>clearTimeout(timeout));
  return()=>{clearTimeout(timeout);controller.abort();};
 },[owner,partner,lastSynced]);
 useEffect(()=>{if(!owner||partner)return;const t=window.setInterval(()=>setClock(Date.now()/1000+offset.current),15000);return()=>clearInterval(t);},[owner,partner]);
 const state=owner&&!partner&&statusFailed?'unavailable':connectionState({role:workspace.role,partner,invitation,checked:verified,now:clock});
 const status=state==='connected'?c.both:c[state];
 const title=state==='connected'?c.connected:state==='pending'?c.pendingTitle:c.waiting;
 const checked=lastSynced===null?c.notChecked:c.checked+' '+new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(lastSynced))+' MYT';
 function open(next:Sheet){trigger.current=document.activeElement as HTMLElement;if(next==='appearance')setDraft(theme);setSheet(next);}
 function close(){if(!busy)setSheet(null);}
 const motion=useSheetMotion({open:requestedSheet!==null,dialog,initial:sheet==='signout'?stay:sheetHeading,trigger});
 const initial=(name:string)=>Array.from(name.trim())[0]?.toLocaleUpperCase(locale)||'';
 const names=[{name:profile.displayName,sub:c.you+' · '+(owner?c.owner:c.member),present:true},{name:partner??c.partner,sub:partner?(owner?c.member:c.owner):c.none,present:!!partner}];
 const sheetTitle=sheet==='appearance'?c.appearance:sheet==='security'?c.securityTitle:sheet==='privacy'?c.dataTitle:sheet==='about'?c.aboutTitle:c.confirm;
 return <div className="more-page" lang={locale}>
  <header className="more-intro"><span className="more-eyebrow">{c.eyebrow}</span><h1 id="section-title" tabIndex={-1}>{c.title}</h1><p>{c.intro}</p></header>
  <div className="more-layout">
   <section className="more-identity" aria-labelledby="more-space-title">
    <div className="more-identity-top"><span className="more-eyebrow">{c.connection}</span><span className="more-private"><LockKeyhole size={14} aria-hidden="true"/>{c.private}</span></div>
    <div className="more-pair">
     {names.map((person,i)=><div className="more-person" key={i}><span className={'more-avatar'+(person.present?' joined':' empty')} aria-hidden="true">{person.present?initial(person.name):<UserRound size={26} strokeWidth={1.5}/>}</span><strong>{person.name}</strong><span>{person.sub}</span></div>)}
     <div className="more-pair-heart" aria-hidden="true"><span/><Heart size={20} strokeWidth={1.55}/><span/></div>
    </div>
    <div className="more-identity-foot"><div className="more-identity-copy"><h2 id="more-space-title">{title}</h2><p role="status" data-state={state}>{status}</p></div>{(owner||partner)&&<button id="more-invitation" type="button" className="more-manage" onClick={()=>onOpen('invitation')} disabled={busy}>{partner?c.view:c.manage}<ChevronRight size={16} aria-hidden="true"/></button>}</div>
   </section>
   <section className="more-group more-milestones" aria-labelledby="more-milestone-title">{milestoneNotice&&<p className="more-milestone-notice" role="status"><Check size={16} aria-hidden="true"/>{locale==='ms'?'Tarikh berjaya disimpan.':'Milestones updated.'}</p>}
    <div className="more-group-heading"><h2 className="more-eyebrow" id="more-milestone-title">{c.milestones}</h2>{owner?<button id="more-workspace-edit" type="button" className="more-text-button" onClick={()=>onOpen('workspace-edit')} disabled={busy}><Pencil size={15} aria-hidden="true"/>{c.edit}</button>:<span className="more-readonly">{c.readonly}</span>}</div>
    <div className="more-panel more-dates">{[{label:c.anniversary,value:workspace.anniversary,Icon:Heart},{label:c.wedding,value:workspace.weddingDate,Icon:CalendarHeart}].map(({label,value,Icon})=><div className="more-date" key={label}><Icon size={21} strokeWidth={1.6} aria-hidden="true"/><span>{label}</span><strong>{value?formatMilestone(value,locale):c.notSet}</strong></div>)}</div>
   </section>
   <section className="more-group more-personal" aria-labelledby="more-personal-title"><h2 className="more-eyebrow" id="more-personal-title">{c.personal}</h2>{profileNotice&&<p className="more-milestone-notice" role="status"><Check size={16} aria-hidden="true"/>{locale==='ms'?'Profil berjaya disimpan.':'Profile updated.'}</p>}<div className="more-panel">
    <Row id="more-edit" icon={<UserRound size={20}/>} title={c.profile} value={profile.displayName} onClick={()=>onOpen('edit')} disabled={busy}/>
    <Row id="more-language" icon={<Languages size={20}/>} title={c.language} value={locale==='ms'?'Bahasa Melayu':'English'} onClick={()=>onOpen('edit','language')} disabled={busy}/>
    <Row icon={<Sun size={20}/>} title={c.appearance} value={c[theme]} onClick={()=>open('appearance')} disabled={busy}/>
   </div></section>
   <DeviceSettings locale={locale}/>
   <section className="more-group more-security" aria-labelledby="more-security-title"><h2 className="more-eyebrow" id="more-security-title">{c.security}</h2><div className="more-panel">
    <Row icon={<ShieldCheck size={20}/>} title={c.account} onClick={()=>open('security')} disabled={busy}/>
    <Row icon={<Database size={20}/>} title={c.data} onClick={()=>open('privacy')} disabled={busy}/>
    <Row icon={problem?<AlertCircle size={20}/>:<RefreshCw size={20}/>} title={c.sync} detail={<span role="status">{syncing?c.checking:problem?c.unavailable:checked}</span>} onClick={onRefresh} disabled={syncing||busy} tail={<RefreshCw size={17} className={syncing?'more-spin':'more-chevron'} aria-hidden="true"/>}/>
   </div><button type="button" className="more-signout" onClick={()=>open('signout')} disabled={busy}><LogOut size={18} aria-hidden="true"/>{busy?c.signing:c.out}</button>{requestedSheet!=='signout'&&problem&&<p className="more-error" role="alert">{problem}</p>}</section>
  </div>
  <footer className="more-footer"><span className="more-footer-brand">Romantika</span><span>{c.tagline}</span><span>V{__ROMANTIKA_VERSION__}</span><div><button type="button" onClick={()=>open('about')}>{c.about}</button><span aria-hidden="true">·</span><button type="button" onClick={()=>open('privacy')}>{c.privacy}</button></div></footer>
  <dialog className="more-dialog romantika-sheet" ref={dialog} aria-labelledby="more-dialog-title" onCancel={e=>{e.preventDefault();close();}} onClick={e=>motion.backdrop(e,close)} onKeyDownCapture={motion.blockClosing}>
   <div className="more-dialog-handle romantika-sheet-handle" aria-hidden="true" onPointerDown={motion.pointerDown} onPointerUp={e=>motion.pointerUp(e,close)} onPointerCancel={motion.pointerCancel}/><div className="more-dialog-top"><span className="more-icon">{sheet==='appearance'?<Sun size={21}/>:sheet==='privacy'?<Database size={21}/>:sheet==='about'?<Info size={21}/>:<LockKeyhole size={21}/>}</span><button type="button" className="more-dialog-close romantika-sheet-close" aria-label={c.close} disabled={busy} onClick={close}><X size={20}/></button></div>
   <h2 id="more-dialog-title" ref={sheetHeading} tabIndex={-1}>{sheetTitle}</h2>
   {sheet==='appearance'?<><p>{c.appearanceNote}</p><div className="more-theme-options" role="group" aria-label={c.appearance}>{([{value:'light',Icon:Sun},{value:'dark',Icon:Moon},{value:'system',Icon:Monitor}] as const).map(({value,Icon})=><button type="button" className="more-theme-option" key={value} aria-pressed={draft===value} onClick={()=>setDraft(value)}><span className={'more-theme-preview '+value} aria-hidden="true"><Icon size={17}/><i/><i/><i/></span><span>{c[value]} {draft===value&&<Check size={14} aria-hidden="true"/>}</span></button>)}</div><button className="more-dialog-out more-full" type="button" onClick={()=>{setTheme(draft);close();}}>{c.apply}</button></>:sheet==='security'?<><p>{c.securityNote}</p><a className="more-dialog-out more-full" href="/recover">{c.recover}</a></>:sheet==='privacy'?<p>{c.dataNote}</p>:sheet==='about'?<><p>V{__ROMANTIKA_VERSION__}</p><p>{c.release}</p></>:<><p>{c.confirmNote}</p>{problem&&<p className="more-error" role="alert">{problem}</p>}<div className="more-dialog-actions"><button className="more-dialog-stay" type="button" ref={stay} disabled={busy} onClick={close}>{c.stay}</button><button type="button" className="more-dialog-out" onClick={onSignOut} disabled={busy}>{busy?c.signing:c.out}</button></div></>}
  </dialog>
 </div>;
}
