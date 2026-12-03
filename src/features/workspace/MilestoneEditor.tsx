import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,CalendarDays,CalendarHeart,Check,Gem,Heart,Info,LoaderCircle,LockKeyhole,X} from 'lucide-react';
import {SettingsFrame,SaveActions,DiscardSheet,useDiscardSheet,useUnsavedGuard} from '../../components/SettingsEditor/SettingsEditor';
import {formatMilestone,isWorkspace,type Workspace} from './WorkspaceChapter';
import type {Locale} from '../profile/ProfileOnboarding';
import {changedDates,dateDistance,dateErrors,malaysiaDay,type Dates} from './milestone-state.mjs';
import {recoveryUrl} from '../auth/session-navigation';
import './milestone-editor.css';
const text={
 en:{back:'Settings',eyebrow:'OUR MILESTONES',title:'Edit our dates.',intro:'The moments that define our story.',begin:'Where it all began',anniversary:'Relationship anniversary',day:'The day we say I do',wedding:'Target wedding date',choose:'Choose a date',clear:'Clear date',optional:'Both dates are optional. Take your time and decide together.',privacy:'Visible to your connected partner.',save:'Save changes',saving:'Saving changes…',clean:'No unsaved changes',dirty:'Unsaved changes',invalid:'Choose a valid calendar date.',future:'Your anniversary cannot be in the future.',chronology:'Your target date cannot precede your anniversary.',failed:'Unable to save your dates. Your changes are still here. Please try again.',denied:'This account cannot edit these dates.',discardTitle:'Leave without saving?',discardNote:'Your existing milestones will remain unchanged.',stay:'Continue editing',discard:'Discard changes',close:'Close',conflict:'Your milestones changed elsewhere. Your draft is still here. Review the latest dates before editing again.',latest:'Latest saved dates',load:'Use latest dates',daysTogether:(n:string,s:boolean)=>n+(s?' day together':' days together'),daysUntil:(n:string,s:boolean)=>n+(s?' day to go':' days to go'),today:'Your target date is today.',past:'Your target date has passed.',confirmDiscard:'Replace your draft with the latest saved dates?',confirmLoad:'Load latest dates'},
 ms:{back:'Tetapan',eyebrow:'DETIK PENTING KITA',title:'Ubah tarikh kita.',intro:'Detik yang membentuk kisah kita.',begin:'Di mana segalanya bermula',anniversary:'Ulang tahun hubungan',day:'Hari kita disatukan',wedding:'Tarikh sasaran perkahwinan',choose:'Pilih tarikh',clear:'Padam tarikh',optional:'Kedua-dua tarikh adalah pilihan. Tentukan bersama apabila bersedia.',privacy:'Boleh dilihat oleh pasangan yang disambungkan.',save:'Simpan perubahan',saving:'Menyimpan…',clean:'Tiada perubahan belum disimpan',dirty:'Perubahan belum disimpan',invalid:'Pilih tarikh kalendar yang sah.',future:'Ulang tahun tidak boleh pada masa depan.',chronology:'Tarikh sasaran tidak boleh sebelum ulang tahun.',failed:'Tarikh tidak dapat disimpan. Perubahan masih ada. Sila cuba lagi.',denied:'Akaun ini tidak boleh mengubah tarikh.',discardTitle:'Keluar tanpa menyimpan?',discardNote:'Detik penting yang disimpan kekal tidak berubah.',stay:'Teruskan mengedit',discard:'Buang perubahan',close:'Tutup',conflict:'Tarikh telah berubah di tempat lain. Draf anda masih ada. Semak tarikh terkini sebelum mengedit semula.',latest:'Tarikh terkini yang disimpan',load:'Guna tarikh terkini',daysTogether:(n:string)=>n+' hari bersama',daysUntil:(n:string)=>n+' hari lagi',today:'Tarikh sasaran anda hari ini.',past:'Tarikh sasaran telah berlalu.',confirmDiscard:'Gantikan draf dengan tarikh terkini?',confirmLoad:'Muat tarikh terkini'}
};
const asDates=(w:Workspace):Dates=>({anniversary:w.anniversary??'',weddingDate:w.weddingDate??''});
const payload=(d:Dates)=>({anniversary:d.anniversary||null,weddingDate:d.weddingDate||null});
export function MilestoneEditor({workspace,locale,onClose,onSaved}:{workspace:Workspace;locale:Locale;onClose:()=>void;onSaved:(value:Workspace)=>void}){
 const c=text[locale], [original,setOriginal]=useState(()=>asDates(workspace)),[draft,setDraft]=useState(()=>asDates(workspace));
 const [today,setToday]=useState(()=>malaysiaDay()),[saving,setSaving]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState<Workspace|null>(null);
 const {confirm,setConfirm,trigger,ask}=useDiscardSheet();
 const alive=useRef(true),locked=useRef(false),heading=useRef<HTMLHeadingElement>(null),controller=useRef<AbortController|null>(null);
 const dirty=changedDates(draft,original),errors=dateErrors(draft,today),valid=!errors.anniversary&&!errors.weddingDate,owner=workspace.role==='owner';
 useEffect(()=>{alive.current=true;heading.current?.focus({preventScroll:true});return()=>{alive.current=false;controller.current?.abort();};},[]);
 useEffect(()=>{const update=()=>setToday(malaysiaDay());const timer=window.setInterval(update,30000);document.addEventListener('visibilitychange',update);return()=>{clearInterval(timer);document.removeEventListener('visibilitychange',update);};},[]);
 useUnsavedGuard(dirty,saving,alive);
 function back(){if(locked.current)return;if(dirty)ask('leave');else onClose();}
 function loadLatest(){if(!conflict)return;const latest=asDates(conflict);setOriginal(latest);setDraft(latest);setConflict(null);setError('');setConfirm(null);}
 function update(key:keyof Dates,value:string){setDraft(d=>({...d,[key]:value}));setError('');}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(locked.current||!dirty||!owner||conflict)return;
  const currentDay=malaysiaDay();setToday(currentDay);const checked=dateErrors(draft,currentDay);if(checked.anniversary||checked.weddingDate)return;
  locked.current=true;setSaving(true);setError('');
  const request=new AbortController();controller.current=request;const timeout=window.setTimeout(()=>request.abort(),15000);
  try{
   const r=await fetch('/api/workspace',{method:'PATCH',credentials:'same-origin',cache:'no-store',signal:request.signal,headers:{'content-type':'application/json'},body:JSON.stringify({dates:payload(draft),expected:payload(original)})});
   if(!alive.current)return;
   if(r.status===401){alive.current=false;window.location.replace(recoveryUrl('#more'));return;}
   if(r.status===403){setError(c.denied);return;}
   if(r.status===409){const data=await r.json();if(!isWorkspace(data.workspace)||data.workspace.role!=='owner')throw Error();setConflict(data.workspace);return;}
   if(!r.ok)throw Error();
   const data=await r.json();if(!isWorkspace(data.workspace)||data.workspace.role!=='owner')throw Error();
   if(alive.current)onSaved(data.workspace);
  }catch{if(alive.current)setError(c.failed);}
  finally{clearTimeout(timeout);if(controller.current===request)controller.current=null;locked.current=false;if(alive.current)setSaving(false);}
 }
 const number=new Intl.NumberFormat(locale==='ms'?'ms-MY':'en-MY');
 function preview(key:keyof Dates){const n=dateDistance(draft[key],today);if(n===null||errors[key])return null;if(key==='anniversary')return c.daysTogether(number.format(n===0?0:-n),n===-1);return n>0?c.daysUntil(number.format(n),n===1):n===0?c.today:c.past;}
 return <><SettingsFrame locale={locale} titleId="milestone-title" title={c.title} eyebrow={c.eyebrow} intro={c.intro} back={c.back} onBack={back} busy={saving} heading={heading}>
  <form onSubmit={submit} noValidate aria-busy={saving} className="milestone-form">
   <div className="milestone-panel">{([{key:'anniversary',title:c.begin,label:c.anniversary,Icon:Heart,max:today,min:'1900-01-01'},{key:'weddingDate',title:c.day,label:c.wedding,Icon:Gem,max:'9999-12-31',min:draft.anniversary||'1900-01-01'}] as const).map(({key,title,label,Icon,max,min})=><section className="milestone-field" key={key}>
    <div className="milestone-field-heading"><span className="milestone-icon"><Icon size={21} strokeWidth={1.65} aria-hidden="true"/></span><label htmlFor={'edit-'+key}><strong>{title}</strong><span>{label}</span></label></div>
    <div className="milestone-controls"><div className="milestone-native" data-selected={!!draft[key]} data-invalid={!!errors[key]}><span aria-hidden="true">{draft[key]?formatMilestone(draft[key],locale):c.choose}</span><CalendarDays size={18} aria-hidden="true"/><input id={'edit-'+key} type="date" min={min} max={max} value={draft[key]} disabled={saving||!owner} onChange={e=>update(key,e.target.value)} aria-invalid={!!errors[key]} aria-describedby={'feedback-'+key}/></div><button type="button" className="milestone-clear" aria-label={c.clear+': '+label} disabled={saving||!draft[key]||!owner} onClick={()=>update(key,'')}><X size={19} aria-hidden="true"/></button></div>
    <div id={'feedback-'+key} className={'milestone-feedback'+(errors[key]?' invalid':'')} aria-live="polite">{errors[key]?c[errors[key]??'invalid']:preview(key)?<><CalendarHeart size={14} aria-hidden="true"/>{preview(key)}</>:null}</div>
   </section>)}</div>
   <p className="milestone-hint"><Info size={16} aria-hidden="true"/>{c.optional}</p>
   {conflict&&<section className="milestone-conflict" role="status"><p>{c.conflict}</p><strong>{c.latest}</strong><p>{c.anniversary}: {formatMilestone(conflict.anniversary,locale)}<br/>{c.wedding}: {formatMilestone(conflict.weddingDate,locale)}</p><button type="button" disabled={saving} onClick={()=>dirty?ask('load'):loadLatest()}>{c.load}</button></section>}
   {(!owner||error)&&<p role="alert" className="milestone-error">{!owner?c.denied:error}</p>}
   <SaveActions dirty={dirty} saving={saving} disabled={!dirty||!valid||!!conflict||!owner} cleanText={c.clean} dirtyText={c.dirty} saveText={c.save} savingText={c.saving} privacy={c.privacy}/>
  </form>
 </SettingsFrame><DiscardSheet id="milestone-discard-title" open={!!confirm} title={confirm==='load'?c.confirmDiscard:c.discardTitle} note={c.discardNote} stayText={c.stay} actionText={confirm==='load'?c.confirmLoad:c.discard} closeText={c.close} icon={<CalendarHeart size={23} aria-hidden="true"/>} onStay={()=>setConfirm(null)} onDiscard={()=>{if(confirm==='load')loadLatest();else onClose();}} trigger={trigger}/></>;
}
