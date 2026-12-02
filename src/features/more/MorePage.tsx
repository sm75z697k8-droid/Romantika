import {useEffect,useRef,useState,type ReactNode} from 'react';
import {CalendarHeart,ChevronRight,Heart,HeartHandshake,LockKeyhole,LogOut,MailCheck,RefreshCw,ShieldCheck,UserRound,X} from 'lucide-react';
import type {Profile} from '../profile/ProfileOnboarding';
import {formatMilestone,type Workspace} from '../workspace/WorkspaceChapter';
import './more.css';

declare const __ROMANTIKA_VERSION__:string;
export type MoreDestination='edit'|'workspace-edit'|'invitation';
type Props={profile:Profile;workspace:Workspace;syncing:boolean;lastSynced:number|null;busy:boolean;problem:string;onOpen:(destination:MoreDestination)=>void;onRefresh:()=>void;onSignOut:()=>void;returnFocus:MoreDestination|null;onFocusRestored:()=>void};
const words={
 en:{eyebrow:'OUR LITTLE WORLD',title:'A little more of us.',intro:'Everything that makes this space ours.',space:'OUR SPACE',connected:'Better, together.',waiting:'Made for two.',both:'Both accounts connected.',waitingNote:'Waiting for your partner.',notAvailable:'Partner connection unavailable.',private:'Private workspace',members:'2 members',one:'1 active member',personal:'PERSONAL & SHARED',profile:'Your profile',partner:'Your partner',invite:'Partner invitation',inviteNote:'Manage invitation',partnerNote:'Connected account',milestones:'Our milestones',anniversary:'Anniversary',wedding:'Wedding date',edit:'Edit dates',readonly:'Read-only · owner manages dates',owner:'Workspace owner',member:'Partner',security:'ACCOUNT & SECURITY',sync:'Synchronization',checking:'Checking securely…',checked:'Last checked',notChecked:'Not checked yet',refresh:'Refresh workspace',out:'Sign out',confirm:'Sign out of Romantika?',confirmNote:'Your saved plans and shared workspace will remain here when you return.',stay:'Stay here',signing:'Signing out…',tagline:'A future we build together.',close:'Close'},
 ms:{eyebrow:'DUNIA KECIL KITA',title:'Sedikit lagi tentang kita.',intro:'Segala yang menjadikan ruang ini milik kita.',space:'RUANG KITA',connected:'Lebih baik, bersama.',waiting:'Untuk berdua.',both:'Kedua-dua akaun disambungkan.',waitingNote:'Menunggu pasangan anda.',notAvailable:'Sambungan pasangan tidak tersedia.',private:'Ruang peribadi',members:'2 ahli',one:'1 ahli aktif',personal:'PERIBADI & BERSAMA',profile:'Profil anda',partner:'Pasangan anda',invite:'Jemputan pasangan',inviteNote:'Urus jemputan',partnerNote:'Akaun disambungkan',milestones:'Detik penting kita',anniversary:'Ulang tahun',wedding:'Tarikh perkahwinan',edit:'Ubah tarikh',readonly:'Baca sahaja · pemilik mengurus tarikh',owner:'Pemilik ruang',member:'Pasangan',security:'AKAUN & KESELAMATAN',sync:'Penyegerakan',checking:'Sedang menyemak…',checked:'Semakan terakhir',notChecked:'Belum disemak',refresh:'Segar semula ruang',out:'Log keluar',confirm:'Log keluar daripada Romantika?',confirmNote:'Rancangan dan ruang bersama anda kekal tersimpan apabila anda kembali.',stay:'Kekal di sini',signing:'Sedang log keluar…',tagline:'Masa depan yang kita bina bersama.',close:'Tutup'}
};
function SettingsRow({icon,title,sub,onClick,disabled,id,tail}:{icon:ReactNode;title:string;sub:ReactNode;onClick?:()=>void;disabled?:boolean;id?:string;tail?:ReactNode}){
 const content=<><span className="more-icon" aria-hidden="true">{icon}</span><span className="more-row-copy"><strong>{title}</strong><span>{sub}</span></span>{tail??(onClick?<ChevronRight size={18} className="more-chevron" aria-hidden="true"/>:null)}</>;
 return onClick?<button id={id} type="button" className="more-row" onClick={onClick} disabled={disabled}>{content}</button>:<div className="more-row">{content}</div>;
}
export function MorePage({profile,workspace,syncing,lastSynced,busy,problem,onOpen,onRefresh,onSignOut,returnFocus,onFocusRestored}:Props){
 const locale=profile.locale,c=words[locale],partner=workspace.partnerName??null,connected=!!partner;
 const [confirm,setConfirm]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),stay=useRef<HTMLButtonElement>(null);
 const heading=useRef<HTMLHeadingElement>(null),wasConnected=useRef(connected),[celebrate,setCelebrate]=useState(false);
 useEffect(()=>{if(returnFocus){document.getElementById('more-'+returnFocus)?.focus({preventScroll:true});onFocusRestored();}},[returnFocus,onFocusRestored]);
 useEffect(()=>{if(connected&&!wasConnected.current){setCelebrate(true);}if(!connected)setCelebrate(false);wasConnected.current=connected;},[connected]);
 useEffect(()=>{const node=dialog.current;if(!node)return;if(confirm&&!node.open){node.showModal();stay.current?.focus();}else if(!confirm&&node.open)node.close();},[confirm]);
 function close(){if(busy)return;setConfirm(false);trigger.current?.focus({preventScroll:true});}
 const checked=lastSynced===null?c.notChecked:c.checked+' '+new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(lastSynced))+' MYT';
 const milestones=<>{c.anniversary}: {formatMilestone(workspace.anniversary,locale)}<br/>{c.wedding}: {formatMilestone(workspace.weddingDate,locale)}<br/>{workspace.role==='owner'?c.edit:c.readonly}</>;
 const initial=(value:string)=>Array.from(value.trim())[0]?.toLocaleUpperCase(locale)||'';
 return <div className="more-page" lang={locale}>
  <header className="more-intro"><span className="more-eyebrow">{c.eyebrow}</span><h1 id="section-title" ref={heading} tabIndex={-1}>{c.title}</h1><p>{c.intro}</p></header>
  <div className="more-layout">
   <section className="more-identity" aria-labelledby="more-space-title">
    <div className="more-identity-main">
     <div className={'more-pair'+(celebrate?' more-pair-celebrate':'')} aria-hidden="true">
      <span className="more-avatar more-avatar-self">{initial(profile.displayName)}</span>
      <span className={'more-avatar more-avatar-other'+(connected?' joined':'')}>{partner?initial(partner):<UserRound size={25} strokeWidth={1.4}/>}</span>
      <span className="more-heart"><Heart size={13} fill="currentColor" strokeWidth={1.6}/></span>
     </div>
     <div className="more-identity-copy"><span className="more-eyebrow">{c.space}</span><h2 id="more-space-title">{connected?c.connected:c.waiting}</h2><p>{connected?c.both:workspace.role==='owner'?c.waitingNote:c.notAvailable}</p><span className="more-names">{profile.displayName}{partner?' & '+partner:''}</span></div>
    </div>
    <div className="more-identity-foot"><span><ShieldCheck size={15} aria-hidden="true"/>{c.private}</span><span>{connected?c.members:c.one}</span></div>
    <span className="more-role">{workspace.role==='owner'?c.owner:c.member}</span>
   </section>
   <section className="more-group more-personal" aria-labelledby="more-personal-title">
    <h2 className="more-eyebrow" id="more-personal-title">{c.personal}</h2>
    <div className="more-panel">
     <SettingsRow id="more-edit" icon={<UserRound size={20}/>} title={c.profile} sub={profile.displayName+' · '+(locale==='ms'?'Bahasa Melayu':'English')} onClick={()=>onOpen('edit')} disabled={busy}/>
     {(workspace.role==='owner'||connected)?<SettingsRow id="more-invitation" icon={connected?<HeartHandshake size={20}/>:<MailCheck size={20}/>} title={connected?c.partner:c.invite} sub={partner?partner+' · '+c.partnerNote:c.inviteNote} onClick={()=>onOpen('invitation')} disabled={busy}/>:<SettingsRow icon={<HeartHandshake size={20}/>} title={c.partner} sub={c.notAvailable}/>}
     <SettingsRow id="more-workspace-edit" icon={<CalendarHeart size={20}/>} title={c.milestones} sub={milestones} onClick={workspace.role==='owner'?()=>onOpen('workspace-edit'):undefined} disabled={busy}/>
    </div>
   </section>
   <section className="more-group more-security" aria-labelledby="more-security-title">
    <h2 className="more-eyebrow" id="more-security-title">{c.security}</h2>
    <div className="more-panel"><SettingsRow icon={<RefreshCw size={20} className={syncing?'more-spin':undefined}/>} title={c.sync} sub={<span role="status">{syncing?c.checking:checked}</span>} onClick={onRefresh} disabled={syncing||busy}/></div>
    <button type="button" className="more-signout" ref={trigger} onClick={()=>setConfirm(true)} disabled={busy}><LogOut size={18} aria-hidden="true"/>{busy?c.signing:c.out}</button>
    {!confirm&&problem&&<p className="more-error" role="alert">{problem}</p>}
   </section>
  </div>
  <footer className="more-footer"><span>Romantika · V{__ROMANTIKA_VERSION__}</span><span>{c.tagline}</span></footer>
  <dialog className="more-dialog" ref={dialog} aria-labelledby="more-signout-title" aria-describedby="more-signout-note" onCancel={e=>{e.preventDefault();close();}} onClose={()=>setConfirm(false)}>
   <div className="more-dialog-handle" aria-hidden="true"/>
   <div className="more-dialog-top"><span className="more-icon"><LockKeyhole size={21} aria-hidden="true"/></span><button type="button" className="more-dialog-close" aria-label={c.close} disabled={busy} onClick={close}><X size={20}/></button></div>
   <h2 id="more-signout-title">{c.confirm}</h2><p id="more-signout-note">{c.confirmNote}</p>
   {problem&&<p className="more-error" role="alert">{problem}</p>}
   <div className="more-dialog-actions"><button className="more-dialog-stay" type="button" ref={stay} disabled={busy} onClick={close}>{c.stay}</button><button type="button" className="more-dialog-out" onClick={onSignOut} disabled={busy}>{busy?c.signing:c.out}</button></div>
  </dialog>
 </div>;
}
