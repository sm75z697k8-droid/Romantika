import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowRight,CalendarDays,Heart,Check,ArrowLeft,X} from 'lucide-react';
import type {Locale} from '../profile/ProfileOnboarding';

export type Workspace={anniversary:string|null;weddingDate:string|null;role:'owner'|'partner'};
export function isWorkspace(value:unknown):value is Workspace{
 if(!value||typeof value!=='object')return false;
 const w=value as Partial<Workspace>;
 const date=(v:unknown)=>v===null||(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v));
 return date(w.anniversary)&&date(w.weddingDate)&&(w.role==='owner'||w.role==='partner');
}
const copy={
 en:{title:'A future',accent:'for two.',intro:'Make a little room for the life you’re building together.',space:'OUR SPACE',spaceName:'A place for us.',spaceNote:'Your private workspace starts with you. Invite your partner in the next chapter.',dates:'Our important dates',optional:'Optional · you can add or change these later.',anniversary:'Relationship anniversary',wedding:'Target wedding date',clear:'Clear date',create:'Create our space',edit:'Edit our dates.',save:'Save changes',saving:'Saving…',back:'Back',saved:'Chapter 02 saved',next:'Better,',nextAccent:'together.',pending:'Your shared space is ready. Secure partner invitations will be available in Chapter 03.',continue:'Continue to Romantika',invalid:'Choose valid dates. Your anniversary cannot be in the future or after the wedding date.',failed:'We couldn’t save your space. Please try again.',denied:'This account cannot create or edit this space.'},
 ms:{title:'Masa depan',accent:'untuk berdua.',intro:'Sediakan ruang untuk kehidupan yang anda bina bersama.',space:'RUANG KITA',spaceName:'Ruang untuk kita.',spaceNote:'Ruang peribadi bermula dengan anda. Jemput pasangan dalam bab seterusnya.',dates:'Tarikh penting kita',optional:'Pilihan · boleh ditambah atau diubah kemudian.',anniversary:'Ulang tahun hubungan',wedding:'Tarikh sasaran perkahwinan',clear:'Padam tarikh',create:'Cipta ruang kita',edit:'Ubah tarikh kita.',save:'Simpan perubahan',saving:'Menyimpan…',back:'Kembali',saved:'Bab 02 disimpan',next:'Lebih baik,',nextAccent:'bersama.',pending:'Ruang bersama anda telah sedia. Jemputan pasangan akan tersedia dalam Bab 03.',continue:'Teruskan ke Romantika',invalid:'Pilih tarikh yang sah. Ulang tahun tidak boleh selepas hari ini atau tarikh perkahwinan.',failed:'Ruang tidak dapat disimpan. Sila cuba lagi.',denied:'Akaun ini tidak boleh mencipta atau mengubah ruang ini.'}
};
function todayMalaysia(){
 const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts();
 const get=(type:string)=>parts.find(p=>p.type===type)?.value??'';
 return get('year')+'-'+get('month')+'-'+get('day');
}
export function WorkspaceChapter({initial,locale,editing,signingOut,onSaving,onSaved,onFinish,onBack}:{initial:Workspace|null;locale:Locale;editing:boolean;signingOut:boolean;onSaving:(busy:boolean)=>void;onSaved:(workspace:Workspace)=>void;onFinish:()=>void;onBack:()=>void}){
 const [anniversary,setAnniversary]=useState(initial?.anniversary??'');
 const [weddingDate,setWeddingDate]=useState(initial?.weddingDate??'');
 const [saving,setSaving]=useState(false),[error,setError]=useState(''),[complete,setComplete]=useState(false);
 const locked=useRef(false),alive=useRef(true),heading=useRef<HTMLHeadingElement>(null);
 const lang=copy[locale];
 useEffect(()=>{alive.current=true;heading.current?.focus({preventScroll:true});return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(complete)heading.current?.focus({preventScroll:true});},[complete]);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(locked.current||signingOut)return;
  if((anniversary&&anniversary>todayMalaysia())||(anniversary&&weddingDate&&weddingDate<anniversary)){setError(lang.invalid);return;}
  locked.current=true;setSaving(true);onSaving(true);setError('');
  try{
   const r=await fetch('/api/workspace',{method:'PUT',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({anniversary:anniversary||null,weddingDate:weddingDate||null})});
   if(!alive.current)return;
   if(r.status===401){window.location.replace('/login');return;}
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
 return <form className="chapter-content chapter-arrive" onSubmit={submit}>
  <div className="chapter-intro"><h1 id="chapter-title" ref={heading} tabIndex={-1}>{editing?lang.edit:<>{lang.title}<br/><em>{lang.accent}</em></>}</h1><p>{lang.intro}</p></div>
  <div className="chapter-identity workspace-identity">
   <div className="workspace-symbol" aria-hidden="true"><span className="workspace-orbit"/><span className="workspace-orbit"/><Heart size={25} strokeWidth={1.4}/></div>
   <div><small>{lang.space}</small><strong>{lang.spaceName}</strong><p>{lang.spaceNote}</p></div>
  </div>
  <div className="workspace-dates">
   <div><h2>{lang.dates}</h2><p>{lang.optional}</p></div>
   {([{id:'anniversary',label:lang.anniversary,value:anniversary,set:setAnniversary,max:todayMalaysia(),min:'1900-01-01'},{id:'wedding-date',label:lang.wedding,value:weddingDate,set:setWeddingDate,min:anniversary||'1900-01-01',max:'9999-12-31'}]).map(field=><div className="chapter-field" key={field.id}><label htmlFor={field.id}>{field.label}</label><div className="workspace-date-control"><CalendarDays size={19} aria-hidden="true"/><input id={field.id} type="date" value={field.value} min={field.min} max={field.max} disabled={saving||signingOut} onChange={e=>{field.set(e.target.value);setError('');}}/>{field.value&&<button type="button" aria-label={lang.clear+': '+field.label} disabled={saving||signingOut} onClick={()=>{field.set('');setError('');}}><X size={17}/></button>}</div></div>)}
  </div>
  {error&&<p role="alert" className="chapter-error">{error}</p>}
  <div className="chapter-actions"><button className="chapter-primary" type="submit" disabled={saving||signingOut}>{saving?lang.saving:editing?lang.save:lang.create}<span><ArrowRight size={19}/></span></button><button className="chapter-secondary" type="button" onClick={onBack} disabled={saving||signingOut}><ArrowLeft size={16}/>{lang.back}</button></div>
 </form>;
}
