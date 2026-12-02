import {useEffect,useRef,useState,type FormEvent,type KeyboardEvent} from 'react';
import {ArrowRight,Check,LockKeyhole,UserRound,ArrowLeft} from 'lucide-react';
import {Header} from '../../components/Header/Header';
import './profile.css';

export type Locale='en'|'ms';
export type Profile={displayName:string;locale:Locale;completedChapters:number};
export function isProfile(value:unknown):value is Profile{
  if(!value||typeof value!=='object')return false;
  const p=value as Partial<Profile>;
  return typeof p.displayName==='string'&&p.displayName.trim().length>0&&(p.locale==='en'||p.locale==='ms')&&Number.isInteger(p.completedChapters)&&p.completedChapters!>=1&&p.completedChapters!<=3;
}
const copy={
 en:{chapter:'THE FIRST CHAPTER',heading:'It begins',accent:'with you.',intro:'Every future starts with a little introduction.',identity:'YOUR IDENTITY',yourName:'Your name',monogram:'Your personal monogram',label:'What should we call you?',placeholder:'Your preferred name',language:'Preferred language',begin:'Begin our journey',saving:'Saving…',privacy:'Private by design. Personal by nature.',invalid:'Enter a name between 1 and 60 characters.',failed:'We couldn’t save your profile. Please try again.',edit:'Edit your profile.',save:'Save changes',back:'Back',next:'A future',nextAccent:'for two.',saved:'Your profile is saved. The shared-space chapter is next, and is not available yet.',continue:'Continue to Romantika',signout:'Sign out',progress:'Onboarding progress'},
 ms:{chapter:'BAB PERTAMA',heading:'Bermula',accent:'denganmu.',intro:'Setiap masa depan bermula dengan sebuah perkenalan.',identity:'IDENTITI ANDA',yourName:'Nama anda',monogram:'Monogram peribadi anda',label:'Apakah nama panggilan anda?',placeholder:'Nama panggilan anda',language:'Bahasa pilihan',begin:'Mulakan perjalanan',saving:'Menyimpan…',privacy:'Privasi dan peribadi untuk anda.',invalid:'Masukkan nama antara 1 hingga 60 aksara.',failed:'Profil tidak dapat disimpan. Sila cuba lagi.',edit:'Edit profil anda.',save:'Simpan perubahan',back:'Kembali',next:'Masa depan',nextAccent:'untuk berdua.',saved:'Profil anda telah disimpan. Bab ruang bersama akan datang dan belum tersedia.',continue:'Teruskan ke Romantika',signout:'Log keluar',progress:'Kemajuan persediaan'}
};
export function ProfileOnboarding({initial,editing,onSaved,onFinish,onSignOut,signingOut,signOutError}:{initial:Profile|null;editing:boolean;onSaved:(profile:Profile)=>void;onFinish:()=>void;onSignOut:()=>void;signingOut:boolean;signOutError:string}){
 const [name,setName]=useState(initial?.displayName??'');
 const [locale,setLocale]=useState<Locale>(initial?.locale??'en');
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const [complete,setComplete]=useState(false);
 const locked=useRef(false);
 const alive=useRef(true);
 const titleRef=useRef<HTMLHeadingElement>(null);
 const lang=copy[locale],trimmed=name.trim();
 const initialLetter=Array.from(trimmed)[0]?.toLocaleUpperCase(locale)??'';
 const completed=complete?Math.max(1,initial?.completedChapters??0):initial?.completedChapters??0;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
 useEffect(()=>{if(complete)titleRef.current?.focus();},[complete]);
 function choose(next:Locale){setLocale(next);setError('');}
 function languageKeys(e:KeyboardEvent<HTMLDivElement>){
   if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
   e.preventDefault();const next=e.key==='Home'?'en':e.key==='End'?'ms':locale==='en'?'ms':'en';choose(next);e.currentTarget.querySelector<HTMLButtonElement>('[data-locale="'+next+'"]')?.focus();
 }
 async function save(e:FormEvent<HTMLFormElement>){
   e.preventDefault();if(locked.current||signingOut)return;
   if(!trimmed||Array.from(trimmed).length>60){setError(lang.invalid);return;}
   locked.current=true;setSaving(true);setError('');
   try{
     const response=await fetch('/api/profile',{method:'PUT',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({displayName:name,locale})});
     if(!alive.current)return;
     if(response.status===401){window.location.replace('/login');return;}
     if(response.status===400){setError(lang.invalid);return;}
     if(!response.ok)throw Error();
     const result=await response.json();
     if(!isProfile(result.profile))throw Error();
     if(!alive.current)return;
     onSaved(result.profile);
     if(editing)onFinish();else setComplete(true);
   }catch{if(alive.current)setError(lang.failed);}
   finally{locked.current=false;if(alive.current)setSaving(false);}
 }
 return <div className="chapter-page" lang={locale}>
   <Header/>
   <main className="chapter-main" aria-labelledby="chapter-title">
     <div className="chapter-progress" aria-label={lang.progress+': '+completed+' / 3'}>
       <div className="chapter-counter"><span>{lang.chapter}</span><span>{complete?'02':'01'} — 03</span></div>
       <div className="chapter-track" aria-hidden="true">{[1,2,3].map(n=><span key={n} className={n<=completed?'done':n===1&&!complete?'current':''}/>)}</div>
     </div>
     {complete?<section className="chapter-content chapter-arrive">
       <div className="chapter-intro"><span className="chapter-saved"><Check size={18}/> {locale==='en'?'Chapter 01 saved':'Bab 01 disimpan'}</span>
       <h1 id="chapter-title" ref={titleRef} tabIndex={-1}>{lang.next}<br/><em>{lang.nextAccent}</em></h1><p>{lang.saved}</p></div>
       <div className="chapter-actions"><button className="chapter-primary" onClick={onFinish}>{lang.continue}<span><ArrowRight size={19}/></span></button></div>
     </section>:<form className="chapter-content chapter-arrive" onSubmit={save} noValidate>
       <div className="chapter-intro"><h1 id="chapter-title">{editing?lang.edit:<>{lang.heading}<br/><em>{lang.accent}</em></>}</h1><p>{lang.intro}</p></div>
       <div className="chapter-identity">
         <div className="chapter-identity-top">
           <div className="chapter-monogram" aria-hidden="true"><span key={initialLetter} className="chapter-initial">{initialLetter||<UserRound size={27} strokeWidth={1.4}/>}</span></div>
           <div className="chapter-identity-text"><small>{lang.identity}</small><strong>{trimmed||lang.yourName}</strong><span>{lang.monogram}</span></div>
         </div>
         <div className="chapter-field"><label htmlFor="preferred-name">{lang.label}</label><input id="preferred-name" type="text" autoComplete="nickname" value={name} maxLength={120} onChange={e=>{setName(e.target.value);setError('');}} placeholder={lang.placeholder} required disabled={saving||signingOut} aria-invalid={!!error} aria-describedby={error?'profile-error':undefined}/></div>
       </div>
       <div className="chapter-language"><span id="chapter-lang-label">{lang.language}</span><div className="chapter-language-track" role="radiogroup" aria-labelledby="chapter-lang-label" onKeyDown={languageKeys} data-locale={locale}><span className="chapter-language-bubble" aria-hidden="true"/>{(['en','ms'] as const).map(value=><button type="button" key={value} data-locale={value} role="radio" aria-checked={locale===value} tabIndex={locale===value?0:-1} disabled={saving||signingOut} onClick={()=>choose(value)}>{value==='en'?'English':'Bahasa Melayu'}</button>)}</div></div>
       {error&&<p className="chapter-error" id="profile-error" role="alert">{error}</p>}
       <div className="chapter-actions"><button className="chapter-primary" type="submit" disabled={saving||signingOut||!trimmed}>{saving?lang.saving:editing?lang.save:lang.begin}<span><ArrowRight size={19}/></span></button>{editing&&<button className="chapter-secondary" type="button" onClick={onFinish} disabled={saving}><ArrowLeft size={16}/>{lang.back}</button>}</div>
     </form>}
     <footer className="chapter-footer"><span><LockKeyhole size={14} strokeWidth={1.6}/>{lang.privacy}</span><button type="button" onClick={onSignOut} disabled={saving||signingOut}>{signingOut?'…':lang.signout}</button>{signOutError&&<p role="alert">{signOutError}</p>}</footer>
   </main>
 </div>;
}
