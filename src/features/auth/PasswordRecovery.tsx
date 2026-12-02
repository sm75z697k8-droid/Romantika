import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowRight,KeyRound,Mail,LockKeyhole,Eye,EyeOff,ShieldCheck,Check,Circle,Info,Heart} from 'lucide-react';
import {Header} from '../../components/Header/Header';
import './login.css';
import './recovery.css';
type Step='request'|'sent'|'reset'|'invalid'|'done';
const strings={
 en:{back:'Back to sign in',eyebrow:'ACCOUNT RECOVERY',tagline:'A future we build together.',request:'A way back',request2:'to us.',sent:'A little note',sent2:'for you.',reset:'A fresh',reset2:'beginning.',invalid:'A new link',invalid2:'for you.',done:'Welcome',done2:'back, love.',intro:'Enter your registered email to reset your password.',sentIntro:'If your account is eligible, recovery instructions may be sent to your email.',resetIntro:'Choose a new password. Your recovery link will be verified when you submit.',invalidIntro:'This link is invalid, expired or already used. Request a new one.',doneIntro:'Your password has been updated. Sign in again to continue.',email:'Email address',password:'New password',confirm:'Confirm password',minimum:'At least 12 characters',maximum:'No more than 72 UTF-8 bytes',match:'Both passwords match',send:'Send recovery link',update:'Update password',signIn:'Return to sign in',again:'Request a new link',busy:'Working securely…',unavailable:'Email recovery is not enabled yet. Contact the workspace owner for account recovery assistance.',failed:'The operation could not be confirmed. Please request a new link if needed.',checking:'Checking recovery availability…',inbox:'Check your inbox and spam folder.',show:'Show password',hide:'Hide password',privacy:'Private by design. Personal by nature.',requirements:'PASSWORD REQUIREMENTS'},
 ms:{back:'Kembali ke log masuk',eyebrow:'PEMULIHAN AKAUN',tagline:'Masa depan yang kita bina bersama.',request:'Jalan kembali',request2:'kepada kita.',sent:'Sepucuk nota',sent2:'untuk anda.',reset:'Satu permulaan',reset2:'yang baharu.',invalid:'Pautan baharu',invalid2:'untuk anda.',done:'Selamat',done2:'kembali, sayang.',intro:'Masukkan e-mel berdaftar untuk menetapkan semula kata laluan.',sentIntro:'Jika akaun layak, arahan pemulihan mungkin dihantar ke e-mel anda.',resetIntro:'Pilih kata laluan baharu. Pautan disahkan apabila anda menghantar borang.',invalidIntro:'Pautan tidak sah, tamat tempoh atau telah digunakan. Minta pautan baharu.',doneIntro:'Kata laluan telah dikemas kini. Log masuk semula.',email:'Alamat e-mel',password:'Kata laluan baharu',confirm:'Sahkan kata laluan',minimum:'Sekurang-kurangnya 12 aksara',maximum:'Tidak melebihi 72 bait UTF-8',match:'Kedua-dua kata laluan sepadan',send:'Hantar pautan pemulihan',update:'Kemas kini kata laluan',signIn:'Kembali ke log masuk',again:'Minta pautan baharu',busy:'Sedang memproses…',unavailable:'Pemulihan e-mel belum diaktifkan. Hubungi pemilik ruang untuk bantuan pemulihan akaun.',failed:'Operasi tidak dapat disahkan. Minta pautan baharu jika perlu.',checking:'Menyemak pemulihan…',inbox:'Semak peti masuk dan folder spam.',show:'Tunjuk kata laluan',hide:'Sembunyi kata laluan',privacy:'Privasi diutamakan.',requirements:'SYARAT KATA LALUAN'}
};
export function PasswordRecovery(){
 const [locale,setLocale]=useState<'en'|'ms'>('en'),c=strings[locale];
 const [token,setToken]=useState(()=>/^#recovery=[A-Za-z0-9_-]{32,256}$/.test(location.hash)?location.hash.slice(10):'');
 const [step,setStep]=useState<Step>(()=>location.hash?(/^#recovery=[A-Za-z0-9_-]{32,256}$/.test(location.hash)?'reset':'invalid'):'request');
 const [ready,setReady]=useState(false),[checking,setChecking]=useState(true),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[visible,setVisible]=useState(false),[error,setError]=useState(''),[until,setUntil]=useState(0),[clock,setClock]=useState(Date.now());
 const locked=useRef(false),heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{history.replaceState(null,'','/recover');},[]);
 useEffect(()=>{const a=new AbortController();setChecking(true);setReady(false);fetch('/api/recovery/status',{cache:'no-store',signal:a.signal}).then(async r=>{if(r.ok){const d=await r.json();if(!a.signal.aborted)setReady(d.ready===true);}}).catch(()=>{}).finally(()=>{if(!a.signal.aborted)setChecking(false);});return()=>a.abort();},[attempt]);
 useEffect(()=>{heading.current?.focus({preventScroll:true});},[step]);
 useEffect(()=>{if(until<=Date.now())return;const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer);},[until]);
 const remaining=Math.max(0,Math.ceil((until-clock)/1000));
 const checks=[{ok:Array.from(password).length>=12,label:c.minimum},{ok:new TextEncoder().encode(password).length<=72,label:c.maximum},{ok:!!password&&password===confirm,label:c.match}];
 const intro=step==='request'?c.intro:step==='sent'?c.sentIntro:step==='reset'?c.resetIntro:step==='invalid'?c.invalidIntro:c.doneIntro;
 const Icon=step==='request'?KeyRound:step==='sent'?Mail:step==='done'?ShieldCheck:step==='invalid'?Info:LockKeyhole;
 async function submit(e:FormEvent){e.preventDefault();if(locked.current||!ready||checking||step==='request'&&remaining>0||step==='reset'&&!checks.every(x=>x.ok))return;locked.current=true;setBusy(true);setError('');
  try{
   const reset=step==='reset';
   const r=await fetch('/api/recovery/'+(reset?'complete':'request'),{method:'POST',cache:'no-store',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(reset?{token,password}:{email})});
   const data=await r.json();
   if(r.status===429){const seconds=Number.isSafeInteger(data.retryAfter)?Math.min(3600,Math.max(1,data.retryAfter)):60;setClock(Date.now());setUntil(Date.now()+seconds*1000);setError(c.failed);return;}
   if(reset){setToken('');if(r.ok&&data.ok===true)setStep('done');else if(data.error==='invalid_link')setStep('invalid');else{setStep('invalid');setError(c.failed);}}
   else if(r.ok&&data.accepted===true){setClock(Date.now());setUntil(Date.now()+Math.max(60,Number(data.retryAfter)||60)*1000);setStep('sent');}else setError(c.failed);
  }catch{if(step==='reset'){setToken('');setStep('invalid');}setError(c.failed);}finally{setPassword('');setConfirm('');setVisible(false);locked.current=false;setBusy(false);}
 }
 const again=()=>{setToken('');setError('');setStep('request');};
 return <div className="login-page password-recovery" lang={locale}><Header/><main className="login-layout" aria-labelledby="recovery-title">
 <div className="login-editorial"><div className="login-editorial-brand"><div className="login-wordmark">Romantika</div><p>{c.tagline}</p></div><div className="login-editorial-quote"><Heart size={22}/><p>{c.privacy}</p></div></div>
 <section className="login-form-column recovery-column"><div className="login-mobile-brand"><div className="login-wordmark">Romantika</div><p>{c.tagline}</p></div>
 <div className="recovery-top"><a href="/login"><ArrowLeft size={16}/>{c.back}</a><button type="button" onClick={()=>setLocale(locale==='en'?'ms':'en')} disabled={busy} aria-label={locale==='en'?'Switch to Bahasa Melayu':'Switch to English'}>{locale==='en'?'BM':'EN'}</button></div>
 <div key={step} className="recovery-content"><div className="recovery-emblem"><Icon size={23} aria-hidden="true"/></div><p className="login-eyebrow">{c.eyebrow}</p><h1 id="recovery-title" ref={heading} tabIndex={-1}>{c[step]}<br/><em>{c[(step+'2') as 'request2'|'sent2'|'reset2'|'invalid2'|'done2']}</em></h1><p className="login-subtitle">{intro}</p>
 {(!ready||checking)&&<div className="login-preview-note" role="status"><Info size={17}/><span>{checking?c.checking:c.unavailable}</span></div>}
 {!ready&&!checking&&<button className="recovery-link" onClick={()=>setAttempt(n=>n+1)}>{locale==='ms'?'Semak semula':'Check again'}</button>}
 {(step==='request'||step==='reset')&&<form className="login-form" onSubmit={submit} aria-busy={busy}>
 {step==='request'?<div className="login-field-group"><label htmlFor="recovery-email">{c.email}</label><div className="login-field"><Mail size={18}/><input id="recovery-email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254} disabled={!ready||busy}/></div></div>:<>
 {([['recovery-password',c.password,password,setPassword],['recovery-confirm',c.confirm,confirm,setConfirm]] as const).map(([id,label,value,set])=><div className="login-field-group" key={id}><label htmlFor={id}>{label}</label><div className="login-field"><LockKeyhole size={18}/><input id={id} type={visible?'text':'password'} autoComplete="new-password" value={value} onChange={e=>set(e.target.value)} required maxLength={144} disabled={!ready||busy} aria-describedby="recovery-requirements"/><button type="button" className="login-eye" aria-label={visible?c.hide:c.show} aria-pressed={visible} onClick={()=>setVisible(v=>!v)} disabled={busy}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></div>)}
 <div id="recovery-requirements" className="recovery-requirements"><p className="login-eyebrow">{c.requirements}</p>{checks.map(x=><span key={x.label} data-valid={x.ok}>{x.ok?<Check size={15}/>:<Circle size={12}/>} {x.label}{x.ok?' ✓':''}</span>)}</div></>}
 {error&&<p className="recovery-error" role="alert">{error}</p>}
 <button type="submit" className="login-submit" disabled={!ready||busy||checking||remaining>0||step==='reset'&&!checks.every(x=>x.ok)}><span>{busy?c.busy:remaining>0?remaining+'s':step==='request'?c.send:c.update}</span><span className="login-submit-arrow"><ArrowRight size={18}/></span></button></form>}
 {step==='sent'&&<><div className="login-preview-note"><Mail size={17}/><span>{c.inbox}</span></div><a className="login-submit recovery-submit-link" href="/login">{c.signIn}<span className="login-submit-arrow"><ArrowRight size={18}/></span></a><button className="recovery-link" disabled={remaining>0||!ready} onClick={again}>{c.again}{remaining>0?' · '+remaining+'s':''}</button></>}
 {step==='invalid'&&<>{error&&<p className="recovery-error" role="alert">{error}</p>}<button className="login-submit" onClick={again} disabled={!ready}>{c.again}<span className="login-submit-arrow"><ArrowRight size={18}/></span></button></>}
 {step==='done'&&<a className="login-submit recovery-submit-link" href="/login">{c.signIn}<span className="login-submit-arrow"><ArrowRight size={18}/></span></a>}
 </div><footer className="login-footer"><span><LockKeyhole size={14}/>{c.privacy}</span></footer></section></main></div>;
}
