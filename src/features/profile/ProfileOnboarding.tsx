import {slideBack} from '../../app/slide-back';
import {GlassButton} from '../../components/GlassButton';
import {recoveryUrl} from '../auth/session-navigation';
import {useEffect,useRef,useState,type FormEvent,type KeyboardEvent} from 'react';
import {ArrowRight,LockKeyhole,UserRound,ArrowLeft} from 'lucide-react';
import {Header} from '../../components/Header/Header';
import './profile.css';
import {WorkspaceChapter,type Workspace,type WorkspaceDraft} from '../workspace/WorkspaceChapter';

import {InvitationExperience} from '../invitation/RecipientInvitation';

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
export function ProfileOnboarding({initial,editing,onSaved,onFinish,onSignOut,signingOut,signOutError,workspaceMode,workspaceEditing,workspace,onWorkspaceSaved,onWorkspaceBack,invitationMode,joining,inviteToken,onInvitationFinish,onInvitationCancel,onJoined,onSwitchAccount,settingsMode}:{initial:Profile|null;editing:boolean;onSaved:(profile:Profile)=>void;onFinish:()=>void;onSignOut:()=>void;signingOut:boolean;signOutError:string;workspaceMode:boolean;workspaceEditing:boolean;workspace:Workspace|null;onWorkspaceSaved:(workspace:Workspace)=>void;onWorkspaceBack:()=>void;invitationMode:boolean;joining:boolean;inviteToken:string;onInvitationFinish:()=>void;onInvitationCancel:()=>void;onJoined:(profile:Profile,workspace:Workspace)=>void;onSwitchAccount:(token:string)=>void;settingsMode:boolean}){
 const [name,setName]=useState(initial?.displayName??'');
 const [locale,setLocale]=useState<Locale>(initial?.locale??'en');
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState('');
 const [workspaceSaving,setWorkspaceSaving]=useState(false);
 const [draft,setDraft]=useState<WorkspaceDraft>(()=>({anniversary:workspace?.anniversary??'',weddingDate:workspace?.weddingDate??''}));
 const previousMode=useRef(workspaceMode);
 const [backward,setBackward]=useState(false);
 const profileHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{if(previousMode.current!==workspaceMode){setBackward(!workspaceMode);previousMode.current=workspaceMode;if(!workspaceMode)profileHeading.current?.focus({preventScroll:true});}},[workspaceMode]);
 const locked=useRef(false);
 const alive=useRef(true);
 const lang=copy[locale],trimmed=name.trim();
 const initialLetter=Array.from(trimmed)[0]?.toLocaleUpperCase(locale)??'';
 const completed=initial?.completedChapters??0;
 const currentChapter=invitationMode?3:workspaceMode?(completed>=2&&!workspaceEditing?3:2):1;
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;};},[]);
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
     if(response.status===401){window.location.replace(recoveryUrl(inviteToken?'#invite='+inviteToken:window.location.hash));return;}
     if(response.status===400){setError(lang.invalid);return;}
     if(!response.ok)throw Error();
     const result=await response.json();
     if(!isProfile(result.profile))throw Error();
     if(!alive.current)return;
     onSaved(result.profile);
     if(editing)onFinish();
   }catch{if(alive.current)setError(lang.failed);}
   finally{locked.current=false;if(alive.current)setSaving(false);}
 }
 return <div className="chapter-page" lang={locale}>
   <Header locale={locale} pageTitle={locale==='ms'?'Persediaan profil':'Profile setup'}/>
   <main className="chapter-main" aria-labelledby="chapter-title">
     {settingsMode?<GlassButton className="chapter-secondary settings-return" type="button" onClick={()=>slideBack(onFinish)} disabled={saving||workspaceSaving||signingOut}><ArrowLeft size={17} aria-hidden="true"/>{locale==='ms'?'Kembali ke tetapan':'Back to settings'}</GlassButton>:<div className="chapter-progress" aria-label={lang.progress+': '+completed+' / 3'}>
       <div className="chapter-counter"><span>{lang.chapter}</span><span>{String(currentChapter).padStart(2,'0')} — 03</span></div>
       <div className="chapter-track" aria-hidden="true">{[1,2,3].map(n=><span key={n} className={n<=completed?'done':n===currentChapter?'current':''}/>)}</div>
     </div>}
     {invitationMode?<InvitationExperience onJoined={onJoined} onSwitchAccount={onSwitchAccount} locale={locale} displayName={initial?.displayName??''} joining={joining} token={inviteToken} signingOut={signingOut} onSaving={setWorkspaceSaving} onFinish={onInvitationFinish} onCancel={onInvitationCancel}/>:workspaceMode?<WorkspaceChapter partnerName={workspace?.partnerName} displayName={initial?.displayName??''} draft={draft} onDraftChange={setDraft} locale={locale} editing={workspaceEditing} signingOut={signingOut} onSaving={setWorkspaceSaving} onSaved={onWorkspaceSaved} onFinish={onFinish} onBack={onWorkspaceBack}/>:<form className={"chapter-content chapter-arrive"+(backward?" chapter-return":"")} onSubmit={save} noValidate>
       <div className="chapter-intro"><h1 id="chapter-title" ref={profileHeading} tabIndex={-1}>{editing?lang.edit:<>{lang.heading}<br/><em>{lang.accent}</em></>}</h1><p>{lang.intro}</p></div>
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
     <footer className="chapter-footer"><span><LockKeyhole size={14} strokeWidth={1.6}/>{lang.privacy}</span><button type="button" onClick={onSignOut} disabled={saving||workspaceSaving||signingOut}>{signingOut?'…':lang.signout}</button>{signOutError&&<p role="alert">{signOutError}</p>}</footer>
   </main>
 </div>;
}
