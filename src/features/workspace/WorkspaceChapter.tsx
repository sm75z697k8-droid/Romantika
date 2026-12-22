import {slideBack} from '../../app/slide-back';
import {recoveryUrl} from '../auth/session-navigation';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowRight,CalendarDays,Heart,Check,ArrowLeft,X,Gem,UserRound,Info,LoaderCircle} from 'lucide-react';
import type {Locale} from '../profile/ProfileOnboarding';

export type WorkspaceDraft={anniversary:string;weddingDate:string};
export type Workspace={anniversary:string|null;weddingDate:string|null;role:'owner'|'partner';partnerName?:string|null};
export function isWorkspace(value:unknown):value is Workspace{
 if(!value||typeof value!=='object')return false;
 const w=value as Partial<Workspace>;
 const date=(v:unknown)=>v===null||(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v));
 return date(w.anniversary)&&date(w.weddingDate)&&(w.role==='owner'||w.role==='partner')&&(w.partnerName===undefined||w.partnerName===null||typeof w.partnerName==='string'&&w.partnerName.trim().length>0);
}
const copy={
 en:{title:'A future',accent:'for two.',intro:'Every little moment brings us closer to forever.',space:'OUR PRIVATE SPACE',spaceName:'Made for two.',spaceNote:'Your partner can join in the next chapter.',dates:'Our milestones',optional:'Optional',beginning:'Where it all began',day:'The day we say I do',undecided:'Not decided yet',hint:'No rush. Leave the dates empty if you’re still deciding together.',previous:'Previous chapter',reserved:'A place reserved for your partner',anniversary:'Relationship anniversary',wedding:'Target wedding date',clear:'Clear date',create:'Create our space',edit:'Edit our dates.',save:'Save changes',saving:'Saving…',back:'Back',saved:'Chapter 02 saved',next:'Better,',nextAccent:'together.',pending:'Your shared space is ready. Secure partner invitations will be available in Chapter 03.',continue:'Continue to Romantika',invalid:'Choose valid dates. Your anniversary cannot be in the future or after the wedding date.',failed:'We couldn’t save your space. Please try again.',denied:'This account cannot create or edit this space.'},
 ms:{title:'Masa depan',accent:'untuk berdua.',intro:'Setiap detik kecil membawa kita lebih dekat ke masa depan bersama.',space:'RUANG PERIBADI KITA',spaceName:'Untuk kita berdua.',spaceNote:'Pasangan anda boleh menyertai dalam bab seterusnya.',dates:'Detik penting kita',optional:'Pilihan',beginning:'Di mana segalanya bermula',day:'Hari kita disatukan',undecided:'Belum ditetapkan',hint:'Tidak perlu tergesa-gesa. Biarkan tarikh kosong jika masih berbincang bersama.',previous:'Bab sebelumnya',reserved:'Ruang khas untuk pasangan anda',anniversary:'Ulang tahun hubungan',wedding:'Tarikh sasaran perkahwinan',clear:'Padam tarikh',create:'Cipta ruang kita',edit:'Ubah tarikh kita.',save:'Simpan perubahan',saving:'Menyimpan…',back:'Kembali',saved:'Bab 02 disimpan',next:'Lebih baik,',nextAccent:'bersama.',pending:'Ruang bersama anda telah sedia. Jemputan pasangan akan tersedia dalam Bab 03.',continue:'Teruskan ke Romantika',invalid:'Pilih tarikh yang sah. Ulang tahun tidak boleh selepas hari ini atau tarikh perkahwinan.',failed:'Ruang tidak dapat disimpan. Sila cuba lagi.',denied:'Akaun ini tidak boleh mencipta atau mengubah ruang ini.'}
};
function todayMalaysia(){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts();
 const get=(type:string)=>parts.find(p=>p.type===type)?.value??'';
 return get('year')+'-'+get('month')+'-'+get('day');
}
export function formatMilestone(value:string|null,locale:Locale){
 if(!value)return locale==='ms'?'Belum ditetapkan':'Not decided yet';
 const date=new Date(value+'T00:00:00Z');
 if(!Number.isFinite(date.getTime()))return locale==='ms'?'Belum ditetapkan':'Not decided yet';
 return new Intl.DateTimeFormat(locale==='ms'?'ms-MY':'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(date);
}
export function WorkspaceChapter({displayName,partnerName,draft,onDraftChange,locale,editing,signingOut,onSaving,onSaved,onFinish,onBack}:{displayName:string;partnerName?:string|null;draft:WorkspaceDraft;onDraftChange:(draft:WorkspaceDraft)=>void;locale:Locale;editing:boolean;signingOut:boolean;onSaving:(busy:boolean)=>void;onSaved:(workspace:Workspace)=>void;onFinish:()=>void;onBack:()=>void}){
 const {anniversary,weddingDate}=draft;
 const setAnniversary=(value:string)=>onDraftChange({...draft,anniversary:value});
 const setWeddingDate=(value:string)=>onDraftChange({...draft,weddingDate:value});
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[complete,setComplete]=useState(false);
 const locked=useRef(false),alive=useRef(true),heading=useRef<HTMLHeadingElement>(null);
 const lang=copy[locale];
 const monogram=Array.from(displayName.trim())[0]?.toLocaleUpperCase(locale)||'';
 useEffect(()=>{alive.current=true;heading.current?.focus({preventScroll:true});return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(complete)heading.current?.focus({preventScroll:true});},[complete]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(locked.current||signingOut)return;
  if((anniversary&&anniversary>todayMalaysia())||(anniversary&&weddingDate&&weddingDate<anniversary)){setError(lang.invalid);return;}
  locked.current=true;setSaving(true);onSaving(true);setError('');
  try{
   const r=await fetch('/api/workspace',{method:'PUT',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({anniversary:anniversary||null,weddingDate:weddingDate||null})});
   if(!alive.current)return;
   if(r.status===401){window.location.replace(recoveryUrl());return;}
   if(r.status===400){setError(lang.invalid);return;}
   if(r.status===403){setError(lang.denied);return;}
   if(!r.ok)throw Error();
   const data=await r.json();if(!isWorkspace(data.workspace))throw Error();
   if(!alive.current)return;
   onSaved(data.workspace);
   if(editing)onFinish();else setComplete(true);
  }catch{if(alive.current)setError(lang.failed);}
  finally{locked.current=false;if(alive.current){setSaving(false);onSaving(false);}}
 }
 if(complete)return <section className="chapter-content chapter-arrive" key="saved">
  <div className="chapter-intro"><span className="chapter-saved"><Check size={18}/> {lang.saved}</span><h1 id="chapter-title" ref={heading} tabIndex={-1}>{lang.next}<br/><em>{lang.nextAccent}</em></h1><p>{lang.pending}</p></div>
  <div className="chapter-actions"><button className="chapter-primary" onClick={onFinish}>{lang.continue}<span><ArrowRight size={19}/></span></button></div>
 </section>;
 return <form className="chapter-content chapter-arrive workspace-chapter" onSubmit={submit} aria-busy={saving}>
  <div className="chapter-intro"><h1 id="chapter-title" ref={heading} tabIndex={-1}>{editing?lang.edit:<>{lang.title}<br/><em>{lang.accent}</em></>}</h1><p>{lang.intro}</p></div>
  <div className="chapter-identity workspace-identity workspace-pair">
   <div className="workspace-pair-avatars" role="img" aria-label={displayName+' · '+(partnerName||lang.reserved)}>
    <span className="workspace-avatar workspace-avatar-self" aria-hidden="true">{monogram||<UserRound size={24}/>}</span>
    <span className={"workspace-avatar "+(partnerName?"workspace-avatar-joined":"workspace-avatar-empty")} aria-hidden="true">{partnerName?Array.from(partnerName)[0]?.toLocaleUpperCase(locale):<UserRound size={25} strokeWidth={1.4}/>}</span>
    <span className="workspace-pair-heart" aria-hidden="true"><Heart size={13} fill="currentColor" strokeWidth={1.5}/></span>
   </div>
   <div><small>{lang.space}</small><strong>{lang.spaceName}</strong><p>{partnerName?(locale==='ms'?'Dua akaun telah disambungkan.':'Both accounts are connected.'):lang.spaceNote}</p></div>
  </div>
  <div className="workspace-dates">
   <div className="workspace-milestone-heading"><h2>{lang.dates}</h2><span>{lang.optional}</span></div>
   <div className="workspace-milestone-panel">
   {([{id:'anniversary',title:lang.beginning,label:lang.anniversary,value:anniversary,set:setAnniversary,max:todayMalaysia(),min:'1900-01-01',Icon:Heart},{id:'wedding-date',title:lang.day,label:lang.wedding,value:weddingDate,set:setWeddingDate,min:anniversary||'1900-01-01',max:'9999-12-31',Icon:Gem}]).map(field=><div className="workspace-milestone" data-selected={!!field.value} key={field.id}>
    <div className="workspace-milestone-icon" aria-hidden="true"><field.Icon size={19} strokeWidth={1.65}/></div>
    <div className="chapter-field workspace-milestone-body"><label htmlFor={field.id}><strong>{field.title}</strong><span>{field.label}</span></label>
     <div className="workspace-date-control">
      <div className="workspace-native-date"><span aria-hidden="true">{formatMilestone(field.value||null,locale)}</span><CalendarDays size={17} aria-hidden="true"/><input id={field.id} type="date" value={field.value} min={field.min} max={field.max} disabled={saving||signingOut} onChange={e=>{field.set(e.target.value);setError('');}}/></div>
      {field.value&&<button type="button" aria-label={lang.clear+': '+field.label} disabled={saving||signingOut} onClick={()=>{field.set('');setError('');}}><X size={17}/></button>}
     </div>
    </div>
   </div>)}
   </div>
   <p className="workspace-date-hint"><Info size={15} aria-hidden="true"/><span>{lang.hint}</span></p>
  </div>
  {error&&<p role="alert" className="chapter-error">{error}</p>}
  <div className="chapter-actions"><button className="chapter-primary" type="submit" disabled={saving||signingOut}>{saving?lang.saving:editing?lang.save:lang.create}<span>{saving?<LoaderCircle size={19} className="workspace-saving-icon" aria-hidden="true"/>:<ArrowRight size={19}/>}</span></button><button className="chapter-secondary" type="button" onClick={()=>slideBack(onBack)} disabled={saving||signingOut}><ArrowLeft size={16}/>{editing?lang.back:lang.previous}</button></div>
 </form>;
}
