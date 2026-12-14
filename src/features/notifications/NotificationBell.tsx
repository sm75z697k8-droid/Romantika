import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Bell,Check,ChevronLeft,HeartHandshake,RotateCcw,Settings2,X,RefreshCw,LockKeyhole} from 'lucide-react';
import {useSheetMotion} from '../../components/SettingsEditor/useSheetMotion';
import '../../components/SettingsEditor/settings-editor.css';
import {Skeleton,SkeletonRegion} from '../../components/Skeleton/Skeleton';
import {formatSen} from '../finance/finance-state.mjs';
import {groupInbox,dayKey,type Preferences,type Inbox} from './notification-state.mjs';
import {useNotifications} from './useNotifications';
import {useInboxLaunch} from './useInboxLaunch';
import './notifications.css';
type Locale='en'|'ms';
const copy={
 en:{title:'Notifications',subtitle:'Little moments, shared together.',choose:'Choose alerts',paused:'Partner alerts are off',pausedNote:'Choose which wedding fund updates you’d like to receive.',settings:'Notification preferences',back:'Back to notifications',close:'Close',loading:'Loading notifications…',empty:'All quiet for now.',emptyNote:'New updates from your partner will appear here.',retry:'Try again',unavailable:'Notifications are temporarily unavailable.',denied:'Notification access unavailable.',disabled:'Notifications are not enabled yet.',markAll:'Mark all as read',mark:'Mark as read',unread:'Unread',read:'Read',today:'Today',contribution:'A little closer to forever.',contributionNote:'Your partner made a contribution to your wedding fund.',correction:'A small adjustment.',correctionNote:'Your partner corrected a wedding contribution.',amount:'Amount',hidden:'Financial amounts are hidden.',contributions:'Partner contributions',contributionsNote:'New savings recorded by your partner.',corrections:'Contribution corrections',correctionsNote:'When your partner reverses a recorded contribution.',showAmounts:'Show financial amounts',showAmountsNote:'In the private inbox only. Lock screen alerts stay private. Hiding savings also hides amounts here.',badge:'App icon badge',badgeNote:'Show an unread indicator on supported app icons.',save:'Save preferences',saving:'Saving…',saved:'Changes confirmed.',conflict:'Preferences changed on another device. Review the latest settings before saving again.',failed:'The change could not be confirmed. Review the refreshed information before retrying.',discard:'Discard unsaved changes?',continueEditing:'Continue editing',discardChanges:'Discard changes',historyLimit:'Showing the latest 100 notifications.',push:'Device notifications',notReady:'Push delivery is not available yet.',refresh:'Refresh notifications'},
 ms:{title:'Pemberitahuan',subtitle:'Detik kecil, dikongsi bersama.',choose:'Pilih pemberitahuan',paused:'Pemberitahuan pasangan dimatikan',pausedNote:'Pilih kemas kini tabung perkahwinan yang anda ingin terima.',settings:'Pilihan pemberitahuan',back:'Kembali ke pemberitahuan',close:'Tutup',loading:'Memuatkan pemberitahuan…',empty:'Tenang buat masa ini.',emptyNote:'Kemas kini baharu daripada pasangan anda akan muncul di sini.',retry:'Cuba lagi',unavailable:'Pemberitahuan tidak tersedia buat sementara.',denied:'Akses pemberitahuan tidak tersedia.',disabled:'Pemberitahuan belum didayakan.',markAll:'Tandakan semua dibaca',mark:'Tandakan dibaca',unread:'Belum dibaca',read:'Dibaca',today:'Hari ini',contribution:'Selangkah lebih dekat.',contributionNote:'Pasangan anda membuat sumbangan kepada tabung perkahwinan.',correction:'Sedikit pembetulan.',correctionNote:'Pasangan anda membetulkan sumbangan perkahwinan.',amount:'Jumlah',hidden:'Jumlah kewangan disembunyikan.',contributions:'Sumbangan pasangan',contributionsNote:'Simpanan baharu yang direkodkan oleh pasangan.',corrections:'Pembetulan sumbangan',correctionsNote:'Apabila pasangan membatalkan sumbangan yang direkodkan.',showAmounts:'Paparkan jumlah kewangan',showAmountsNote:'Dalam peti masuk peribadi sahaja. Jumlah disembunyikan pada skrin kunci dan apabila simpanan disembunyikan.',badge:'Lencana ikon aplikasi',badgeNote:'Paparkan penunjuk belum dibaca pada ikon aplikasi yang disokong.',save:'Simpan pilihan',saving:'Menyimpan…',saved:'Perubahan disahkan.',conflict:'Pilihan berubah pada peranti lain. Semak pilihan terkini sebelum menyimpan.',failed:'Perubahan tidak dapat disahkan. Semak maklumat terkini sebelum mencuba semula.',discard:'Buang perubahan belum disimpan?',continueEditing:'Teruskan mengedit',discardChanges:'Buang perubahan',historyLimit:'Memaparkan 100 pemberitahuan terkini.',push:'Pemberitahuan peranti',notReady:'Penghantaran push belum tersedia.',refresh:'Muat semula pemberitahuan'}
};
// The startup path needs the bell, not device enrollment. Load that code
// only on opening preferences, with a local retry if the asset is unavailable.
function DevicePane(props:{locale:Locale;alerts:boolean;dirty:boolean}){
 const [bundle,setBundle]=useState<typeof import('./DeviceSettings')|null>(null);
 const [failed,setFailed]=useState(false);
 const c=copy[props.locale];
 useEffect(()=>{
  if(failed)return;
  let mounted=true;
  void import('./DeviceSettings').then(value=>{if(mounted)setBundle(value);},()=>{if(mounted)setFailed(true);});
  return()=>{mounted=false;};
 },[failed]);
 if(bundle)return <bundle.DeviceSettings {...props}/>;
 if(failed)return <section className="notification-devices">
  <h3>{c.push}</h3><p role="status">{c.unavailable}</p>
  <button type="button" className="notification-text-action" onClick={()=>setFailed(false)}>{c.retry}</button>
 </section>;
 return <SkeletonRegion label={c.push}><Skeleton width="65%"/></SkeletonRegion>;
}
const fields=['contributions','corrections','showAmounts','badge'] as const;
function Loading({label}:{label:string}){return <SkeletonRegion label={label} className="notification-loading"><Skeleton width="35%" height="11px"/>{[0,1,2].map(i=><div className="notification-row" key={i}><Skeleton width="40px" height="40px" round/><div className="skeleton-stack"><Skeleton width="76%" height="15px"/><Skeleton width="96%"/><Skeleton width="42%" height="10px"/></div><Skeleton width="7px" height="7px" round/></div>)}</SkeletonRegion>;}
function InboxList({inbox,locale,hidden,busy,mark}:{inbox:Inbox;locale:Locale;hidden:boolean;busy:boolean;mark:(id:string,all?:boolean)=>Promise<boolean>}){
 const c=copy[locale],lang=locale==='ms'?'ms-MY':'en-MY',today=dayKey(Date.now()/1000);
 const date=new Intl.DateTimeFormat(lang,{dateStyle:'medium',timeZone:'Asia/Kuala_Lumpur'}),time=new Intl.DateTimeFormat(lang,{timeStyle:'short',timeZone:'Asia/Kuala_Lumpur'});
 if(!inbox.items.length)return <div className="notification-empty content-reveal"><span className="notification-emblem"><Bell size={26} strokeWidth={1.5}/></span><h3>{c.empty}</h3><p>{c.emptyNote}</p></div>;
 return <div className="notification-list content-reveal">
 {inbox.unread>0&&<div className="notification-summary">
  <span>{c.unread} · {inbox.unread}</span>
  <button type="button" className="notification-text-action" disabled={busy} onClick={()=>void mark(inbox.items[0].eventId,true)}><Check size={15} aria-hidden="true"/>{c.markAll}</button>
 </div>}
 {hidden&&inbox.preferences.showAmounts&&<p className="notification-privacy"><LockKeyhole size={14} aria-hidden="true"/>{c.hidden}</p>}
 {groupInbox(inbox.items).map((group,index)=><section key={group.day+'-'+index} className="notification-day"><h3>{group.day===today?c.today:date.format(group.items[0].createdAt*1000)}</h3>{group.items.map(item=>{
 const unread=item.readAt===null,Icon=item.kind==='contribution'?HeartHandshake:RotateCcw;
 return <article className={'notification-row'+(unread?' notification-unread':'')} key={item.eventId}><span className="notification-emblem"><Icon size={20} strokeWidth={1.7} aria-hidden="true"/></span><div className="notification-detail"><strong>{c[item.kind]}</strong><p>{item.kind==='contribution'?c.contributionNote:c.correctionNote}</p>{!hidden&&inbox.preferences.showAmounts&&item.amountSen!==null&&<strong className="notification-amount">{c.amount}: RM {formatSen(item.amountSen,locale)}</strong>}<div className="notification-meta"><time dateTime={new Date(item.createdAt*1000).toISOString()}>{time.format(item.createdAt*1000)}</time><span>{unread?c.unread:c.read}</span>{unread&&<button type="button" disabled={busy} onClick={()=>void mark(item.eventId)}>{c.mark}</button>}</div></div>{unread&&<span className="notification-dot" aria-hidden="true"/>}</article>;
 })}</section>)}
 {inbox.items.length===100&&<p className="notification-privacy">{c.historyLimit}</p>}
 </div>;
}
export function NotificationBell({locale}:{locale:Locale}){
 const c=copy[locale],n=useNotifications(),[seen,setSeen]=useState(false),[open,setOpen]=useState(false),[settings,setSettings]=useState(false),[draft,setDraft]=useState<Preferences|null>(null),[discard,setDiscard]=useState<'close'|'back'|null>(null);
 const dialog=useRef<HTMLDialogElement>(null),heading=useRef<HTMLHeadingElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const inbox=n.view.inbox,visible=n.view.status!=='disabled'&&n.view.status!=='denied'&&(!!inbox||seen);
 useEffect(()=>{if(n.view.status==='ready')setSeen(true);if(n.view.status==='disabled'||n.view.status==='denied')setSeen(false);},[n.view.status]);
 const motion=useSheetMotion({open:open&&visible,dialog,initial:heading,trigger});
 useInboxLaunch(n,open,settings,setOpen);
 useLayoutEffect(()=>{
  if(!open||!dialog.current?.open)return;
  dialog.current.scrollTop=0;
  heading.current?.focus({preventScroll:true});
 },[open,settings,discard]);
 const baseline=useRef<Preferences|null>(null);
 const dirty=!!draft&&!!baseline.current&&fields.some(k=>draft[k]!==baseline.current![k]);
 useEffect(()=>{if(inbox&&settings){baseline.current=inbox.preferences;setDraft(inbox.preferences);}},[inbox?.preferences.revision,settings]);
 useEffect(()=>{if(n.view.status==='disabled'||n.view.status==='denied'){setOpen(false);setSettings(false);setDraft(null);setDiscard(null);}},[n.view.status]);
 useEffect(()=>{const hide=()=>{if(document.visibilityState!=='visible'){setOpen(false);setSettings(false);setDraft(null);setDiscard(null);}};const pagehide=()=>{setOpen(false);setSettings(false);setDraft(null);setDiscard(null);};document.addEventListener('visibilitychange',hide);window.addEventListener('pagehide',pagehide);return()=>{document.removeEventListener('visibilitychange',hide);window.removeEventListener('pagehide',pagehide);};},[]);
 function finish(action:'close'|'back'){setDiscard(null);setDraft(null);setSettings(false);n.clearNotice();if(action==='close')setOpen(false);}
 function leave(action:'close'|'back'){if(n.busy)return;if(dirty){setDiscard(action);return;}finish(action);}
 function show(){setOpen(true);setSettings(false);setDraft(null);setDiscard(null);n.clearNotice();void n.refresh();}
 function preferences(){
  if(!inbox||n.busy)return;
  setSettings(true);baseline.current=inbox.preferences;setDraft(inbox.preferences);n.clearNotice();
 }
 const unread=inbox?.unread??0;
 const alerts=!!(inbox?.preferences.contributions||inbox?.preferences.corrections);
 return <>{visible&&<button type="button" ref={trigger} className="theme-button notification-bell" aria-label={c.title+(unread>0?' ('+unread+' '+c.unread+')':'')} aria-haspopup="dialog" aria-expanded={open} aria-controls="notification-centre" onClick={show}><span className="theme-button-face"><Bell size={19} strokeWidth={1.65} aria-hidden="true"/>{unread>0&&<span className="notification-badge" aria-hidden="true">{unread>99?'99+':unread}</span>}</span></button>}
 <dialog id="notification-centre" ref={dialog} className="milestone-dialog romantika-sheet notification-sheet" aria-labelledby="notification-heading" onCancel={e=>motion.cancel(e,()=>leave('close'))} onClick={e=>motion.backdrop(e,()=>leave('close'))} onKeyDownCapture={motion.blockClosing} onClickCapture={motion.blockClosing} onSubmitCapture={motion.blockClosing}>
 <div className="notification-head">
 <span className="milestone-handle romantika-sheet-handle" aria-hidden="true" onPointerDown={motion.pointerDown} onPointerUp={e=>motion.pointerUp(e,()=>leave('close'))} onPointerCancel={motion.pointerCancel}/>
 <div className="notification-top"><div>{settings&&open&&<button type="button" className="notification-back" aria-label={c.back} onClick={()=>leave('back')} disabled={n.busy}><ChevronLeft size={18}/>{c.back}</button>}<h2 id="notification-heading" ref={heading} tabIndex={-1}>{settings&&open?c.settings:c.title}</h2></div><button type="button" className="romantika-sheet-close" aria-label={c.close} onClick={()=>leave('close')} disabled={n.busy}><X size={20}/></button></div>
 </div>
 {/* No retained financial content during exit animation. */}
 {open&&visible&&<div className="notification-body">
 {discard?<div className="notification-confirm" role="alert"><p>{c.discard}</p><button type="button" className="milestone-save" onClick={()=>finish(discard)}>{c.discardChanges}</button><button type="button" className="notification-text-action" onClick={()=>setDiscard(null)}>{c.continueEditing}</button></div>:<>
 {n.notice&&<p className="notification-notice" role="status">{c[n.notice]}</p>}
 {n.view.status==='loading'?<Loading label={c.loading}/>:!inbox?<div className="notification-empty"><p>{n.view.status==='denied'?c.denied:c.unavailable}</p><button type="button" className="notification-text-action" onClick={()=>void n.refresh()}>{c.retry}</button></div>:settings&&draft?<div className="notification-preferences content-reveal">
 {fields.map(k=><label className="notification-preference" key={k}><span><strong>{c[k]}</strong><small>{c[k+'Note' as 'contributionsNote'|'correctionsNote'|'showAmountsNote'|'badgeNote']}</small></span><input type="checkbox" role="switch" checked={draft[k]} disabled={n.busy} onChange={e=>setDraft(old=>old?{...old,[k]:e.target.checked}:old)}/></label>)}
 <button type="button" className="milestone-save" disabled={!dirty||n.busy} onClick={()=>void n.save(draft)}>{n.busy?c.saving:c.save}</button>
 <DevicePane locale={locale} alerts={alerts} dirty={dirty}/>
 </div>:<><div className="notification-intro"><p>{c.subtitle}</p><div><button type="button" className="notification-icon-action" aria-label={c.refresh} disabled={n.busy} onClick={()=>void n.refresh()}><RefreshCw size={18}/></button><button type="button" className="notification-icon-action" aria-label={c.settings} disabled={n.busy} onClick={preferences}><Settings2 size={19}/></button></div></div>
 {!alerts&&<div className="notification-opt-in">
  <span className="notification-emblem"><Bell size={21} aria-hidden="true"/></span>
  <div><h3>{c.paused}</h3><p>{c.pausedNote}</p>
   <button type="button" className="notification-text-action" disabled={n.busy} onClick={preferences}>{c.choose}</button>
  </div>
 </div>}
 {(alerts||inbox.items.length>0)&&<InboxList inbox={inbox} locale={locale} hidden={n.hidden} busy={n.busy} mark={n.mark}/>}</>}
 </>}
 </div>}
 </dialog></>;
}
