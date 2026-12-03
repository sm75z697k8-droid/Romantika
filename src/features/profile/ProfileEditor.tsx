import {useEffect,useRef,useState,type FormEvent} from 'react';
import {UserRound,Pencil,CheckCircle2,Circle} from 'lucide-react';
import {SettingsFrame,SaveActions,DiscardSheet,useDiscardSheet,useUnsavedGuard} from '../../components/SettingsEditor/SettingsEditor';
import {isProfile,type Profile} from './ProfileOnboarding';
import {normalizeName,validateProfile,profileChanged,nameLength,monogram,type ProfileFields} from '../../../shared/profile-state.mjs';
import {recoveryUrl} from '../auth/session-navigation';
import './profile-editor.css';
const copy={
 en:{back:'Settings',eyebrow:'YOUR PROFILE',title:'Personally yours.',intro:'A little reflection of who you are.',identity:'Your personal identity',details:'PERSONAL DETAILS',name:'Display name',placeholder:'Your preferred name',nameHint:'Visible to your connected partner.',language:'LANGUAGE PREFERENCE',langHint:'Applies only to your account.',clean:'No unsaved changes',dirty:'Unsaved changes',save:'Save changes',saving:'Saving changes…',privacy:'Private by design. Personal by nature.',invalid:'Enter a name with 1–60 characters and at least one letter or number. Unsupported control characters are not allowed.',failed:'Unable to save your profile. Your changes are still here. Please try again.',conflict:'Your profile changed elsewhere. Review the latest saved details before editing again.',latest:'Latest saved profile',load:'Use latest details',leave:'Leave without saving?',replace:'Replace your draft with the latest details?',note:'Your saved profile will remain unchanged.',stay:'Continue editing',discard:'Discard changes',close:'Close'},
 ms:{back:'Tetapan',eyebrow:'PROFIL ANDA',title:'Khas untuk anda.',intro:'Sedikit gambaran tentang diri anda.',identity:'Identiti peribadi anda',details:'BUTIRAN PERIBADI',name:'Nama paparan',placeholder:'Nama pilihan anda',nameHint:'Boleh dilihat oleh pasangan yang disambungkan.',language:'PILIHAN BAHASA',langHint:'Hanya untuk akaun anda.',clean:'Tiada perubahan belum disimpan',dirty:'Perubahan belum disimpan',save:'Simpan perubahan',saving:'Menyimpan…',privacy:'Privasi dan peribadi untuk anda.',invalid:'Masukkan nama 1–60 aksara dengan sekurang-kurangnya satu huruf atau nombor. Aksara kawalan yang tidak disokong tidak dibenarkan.',failed:'Profil tidak dapat disimpan. Perubahan masih ada. Sila cuba lagi.',conflict:'Profil anda berubah di tempat lain. Semak butiran terkini sebelum mengedit semula.',latest:'Profil terkini',load:'Guna butiran terkini',leave:'Keluar tanpa menyimpan?',replace:'Gantikan draf dengan butiran terkini?',note:'Profil yang disimpan kekal tidak berubah.',stay:'Teruskan mengedit',discard:'Buang perubahan',close:'Tutup'}
};
const fields=(p:Profile):ProfileFields=>({displayName:p.displayName,locale:p.locale});
export function ProfileEditor({profile,entry,onClose,onSaved}:{profile:Profile;entry:'profile'|'language';onClose:()=>void;onSaved:(p:Profile)=>void}){
 const c=copy[profile.locale], [original,setOriginal]=useState(()=>fields(profile)),[draft,setDraft]=useState(()=>fields(profile)),[saving,setSaving]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState<Profile|null>(null);
 const [touched,setTouched]=useState(false),{confirm,setConfirm,trigger,ask}=useDiscardSheet();
 const alive=useRef(true),locked=useRef(false),heading=useRef<HTMLHeadingElement>(null),language=useRef<HTMLLegendElement>(null),controller=useRef<AbortController|null>(null);
 const dirty=profileChanged(draft,original),valid=!!validateProfile(draft),count=nameLength(draft.displayName),display=normalizeName(draft.displayName),letter=monogram(draft.displayName);
 useEffect(()=>{alive.current=true;const target=entry==='language'?language.current:heading.current;target?.focus({preventScroll:true});if(entry==='language')target?.scrollIntoView({block:'center'});return()=>{alive.current=false;controller.current?.abort();};},[entry]);
 useUnsavedGuard(dirty,saving,alive);
 function back(){if(locked.current)return;if(dirty)ask('leave');else onClose();}
 function latest(){if(!conflict)return;const data=fields(conflict);setOriginal(data);setDraft(data);setConflict(null);setError('');setTouched(false);setConfirm(null);}
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setTouched(true);const clean=validateProfile(draft);if(locked.current||!clean||!dirty||conflict)return;
  locked.current=true;setSaving(true);setError('');const request=new AbortController();controller.current=request;const timeout=window.setTimeout(()=>request.abort(),15000);
  try{
   const r=await fetch('/api/profile',{method:'PATCH',credentials:'same-origin',cache:'no-store',signal:request.signal,headers:{'content-type':'application/json'},body:JSON.stringify({profile:clean,expected:original})});
   if(!alive.current)return;if(r.status===401){alive.current=false;window.location.replace(recoveryUrl('#more'));return;}
   if(r.status===409){const data=await r.json();if(!isProfile(data.profile))throw Error();if(alive.current)setConflict(data.profile);return;}
   if(!r.ok)throw Error();const data=await r.json();if(!isProfile(data.profile))throw Error();if(alive.current)onSaved(data.profile);
  }catch{if(alive.current)setError(c.failed);}
  finally{clearTimeout(timeout);if(controller.current===request)controller.current=null;locked.current=false;if(alive.current)setSaving(false);}
 }
 return <><SettingsFrame locale={profile.locale} titleId="profile-editor-title" title={c.title} eyebrow={c.eyebrow} intro={c.intro} back={c.back} onBack={back} busy={saving} heading={heading}>
  <form className="milestone-form personal-form" onSubmit={submit} noValidate aria-busy={saving}>
   <div className="personal-preview"><span className="personal-ring"><span className="personal-monogram" aria-hidden="true"><span key={letter}>{letter||<UserRound size={28}/>}</span></span></span><strong>{display||c.name}</strong><span>{c.identity}</span></div>
   <section className="personal-section" aria-labelledby="personal-detail-heading"><h2 id="personal-detail-heading">{c.details}</h2><div className="personal-panel"><label htmlFor="personal-display-name">{c.name}</label><div className="personal-input" data-invalid={touched&&!valid}><input id="personal-display-name" type="text" autoComplete="nickname" autoCapitalize="words" maxLength={240} value={draft.displayName} placeholder={c.placeholder} disabled={saving} onBlur={()=>setTouched(true)} onChange={e=>{setTouched(true);setError('');setDraft(d=>({...d,displayName:e.target.value}));}} aria-invalid={touched&&!valid} aria-describedby="personal-name-hint personal-name-error"/><Pencil size={17} aria-hidden="true"/></div><div id="personal-name-hint" className="personal-hint"><span>{c.nameHint}</span><span data-limit={count>=55}>{count}/60</span></div>{touched&&!valid&&<p id="personal-name-error" role="alert" className="milestone-error">{c.invalid}</p>}</div></section>
   <fieldset className="personal-section personal-language" aria-describedby="personal-language-hint"><legend ref={language} tabIndex={-1}>{c.language}</legend><div className="personal-panel personal-language-panel">{(['en','ms'] as const).map(value=><label key={value} className="personal-radio"><input type="radio" name="personal-locale" value={value} checked={draft.locale===value} disabled={saving} onChange={()=>{setError('');setDraft(d=>({...d,locale:value}));}}/><span lang={value}>{value==='en'?'English':'Bahasa Melayu'}</span>{draft.locale===value?<CheckCircle2 size={20} aria-hidden="true"/>:<Circle size={20} aria-hidden="true"/>}</label>)}</div><p id="personal-language-hint" className="personal-hint">{c.langHint}</p></fieldset>
   {conflict&&<section className="milestone-conflict" role="status"><p>{c.conflict}</p><strong>{c.latest}</strong><p>{conflict.displayName} · {conflict.locale==='en'?'English':'Bahasa Melayu'}</p><button type="button" disabled={saving} onClick={()=>dirty?ask('load'):latest()}>{c.load}</button></section>}
   {error&&<p className="milestone-error" role="alert">{error}</p>}
   <SaveActions dirty={dirty} saving={saving} disabled={!dirty||!valid||!!conflict} cleanText={c.clean} dirtyText={c.dirty} saveText={c.save} savingText={c.saving} privacy={c.privacy}/>
  </form>
 </SettingsFrame><DiscardSheet id="profile-discard-title" open={!!confirm} title={confirm==='load'?c.replace:c.leave} note={c.note} stayText={c.stay} actionText={confirm==='load'?c.load:c.discard} closeText={c.close} icon={<UserRound size={23} aria-hidden="true"/>} onStay={()=>setConfirm(null)} onDiscard={()=>{if(confirm==='load')latest();else onClose();}} trigger={trigger}/></>;
}
