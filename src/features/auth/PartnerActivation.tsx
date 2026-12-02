import {useEffect,useRef,useState,type FormEvent} from 'react';
import {ArrowLeft,ArrowRight,Mail,LockKeyhole,Eye,EyeOff,ShieldCheck,Check,Circle,Info,Heart,UserRound} from 'lucide-react';
import {Header} from '../../components/Header/Header';
import './login.css';
import './recovery.css';
import './activation.css';
type Stage='verify'|'activate'|'done'|'invalid';
const copy={
 en:{back:'Return to sign in',eyebrow:'YOUR PRIVATE ACCOUNT',tag:'A future we build together.',verify:['A place','beside me.','Verify your private account invitation to begin.'],activate:['It begins','with you.','Create your own password. This account belongs only to you.'],done:["You’re ready",'to begin.','Your individual account is ready. Sign in to begin your shared journey.'],invalid:['A new invitation','for you.','Your invitation is missing, expired, used or unavailable. Ask the workspace owner for assistance.'],check:'Checking activation availability…',off:'Email activation is not enabled yet. Contact the workspace owner.',retry:'Check again',identity:'INVITED ACCOUNT',unverified:'Verification required',verified:'Email ownership verified',password:'Create password',confirm:'Confirm password',min:'At least 12 characters',max:'No more than 72 UTF-8 bytes',match:'Both passwords match',show:'Show password',hide:'Hide password',busy:'Working securely…',verifyBtn:'Verify invitation',activateBtn:'Activate my account',doneBtn:'Continue to sign in',failure:'Activation could not be confirmed. If verification was interrupted, ask the owner for a new invitation.',privacy:'Private by design. Personal by nature.',created:'Individual account activated',pending:'Shared workspace acceptance pending',needLink:'Open the account invitation sent to your email.',expiry:'Verification expires in',step:'Activation progress'},
 ms:{back:'Kembali ke log masuk',eyebrow:'AKAUN PERIBADI ANDA',tag:'Masa depan yang kita bina bersama.',verify:['Ruang','di sisiku.','Sahkan jemputan akaun peribadi anda untuk bermula.'],activate:['Bermula','denganmu.','Cipta kata laluan anda sendiri. Akaun ini hanya milik anda.'],done:['Anda bersedia','untuk bermula.','Akaun anda sudah tersedia. Log masuk untuk memulakan perjalanan bersama.'],invalid:['Jemputan baharu','untuk anda.','Jemputan tiada, tamat tempoh, telah digunakan atau tidak tersedia. Hubungi pemilik ruang.'],check:'Menyemak pengaktifan…',off:'Pengaktifan e-mel belum diaktifkan. Hubungi pemilik ruang.',retry:'Semak semula',identity:'AKAUN JEMPUTAN',unverified:'Pengesahan diperlukan',verified:'Pemilikan e-mel disahkan',password:'Cipta kata laluan',confirm:'Sahkan kata laluan',min:'Sekurang-kurangnya 12 aksara',max:'Tidak melebihi 72 bait UTF-8',match:'Kedua-dua kata laluan sepadan',show:'Tunjuk kata laluan',hide:'Sembunyi kata laluan',busy:'Sedang memproses…',verifyBtn:'Sahkan jemputan',activateBtn:'Aktifkan akaun',doneBtn:'Teruskan log masuk',failure:'Pengaktifan tidak dapat disahkan. Jika pengesahan terganggu, minta jemputan baharu daripada pemilik.',privacy:'Privasi diutamakan.',created:'Akaun peribadi diaktifkan',pending:'Penerimaan ruang bersama belum selesai',needLink:'Buka jemputan akaun yang dihantar ke e-mel anda.',expiry:'Pengesahan tamat dalam',step:'Kemajuan pengaktifan'}
};
export function PartnerActivation(){
 const [locale,setLocale]=useState<'en'|'ms'>('en'),c=copy[locale];
 const [proof,setProof]=useState(()=>/^#activation=[-A-Za-z0-9_]{32,256}$/.test(location.hash)?location.hash.slice(12):'');
 const [stage,setStage]=useState<Stage>(()=>location.hash&&!/^#activation=[-A-Za-z0-9_]{32,256}$/.test(location.hash)?'invalid':'verify');
 const [ready,setReady]=useState(false),[checking,setChecking]=useState(true),[attempt,setAttempt]=useState(0),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const [masked,setMasked]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[visible,setVisible]=useState(false),[deadline,setDeadline]=useState(0),[clock,setClock]=useState(Date.now());
 const locked=useRef(false),heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{history.replaceState(null,'','/activate');},[]);
 useEffect(()=>{const a=new AbortController();setChecking(true);setReady(false);fetch('/api/activation/status',{cache:'no-store',signal:a.signal}).then(async r=>{if(r.ok){const d=await r.json();if(!a.signal.aborted)setReady(d.ready===true);}}).catch(()=>{}).finally(()=>{if(!a.signal.aborted)setChecking(false);});return()=>a.abort();},[attempt]);
 useEffect(()=>{heading.current?.focus({preventScroll:true});},[stage]);
 useEffect(()=>{if(stage!=='activate')return;const timer=setInterval(()=>setClock(Date.now()),1000);return()=>clearInterval(timer);},[stage]);
 const remaining=Math.max(0,Math.ceil((deadline-clock)/1000));
 useEffect(()=>{if(stage==='activate'&&remaining===0&&!busy){setPassword('');setConfirm('');setMasked('');setStage('invalid');}},[stage,remaining,busy]);
 const checks=[{ok:Array.from(password).length>=12,label:c.min},{ok:new TextEncoder().encode(password).length<=72,label:c.max},{ok:!!password&&password===confirm,label:c.match}];
 const progress=stage==='done'?3:stage==='activate'?2:1,Icon=stage==='verify'?Mail:stage==='activate'?LockKeyhole:stage==='done'?ShieldCheck:Info;
 async function action(e:FormEvent){e.preventDefault();if(locked.current||!ready||checking||stage==='verify'&&!proof||stage==='activate'&&(!remaining||!checks.every(x=>x.ok)))return;
  locked.current=true;setBusy(true);setError('');
  try{
   const verifying=stage==='verify';
   const r=await fetch('/api/activation/'+(verifying?'verify':'complete'),{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify(verifying?{token:proof}:{password})});
   const d=await r.json();
   if(verifying&&r.ok&&d.verified===true&&typeof d.maskedEmail==='string'&&Number.isFinite(d.expiresAt)&&Number.isFinite(d.serverTime)){setProof('');setMasked(d.maskedEmail);setClock(Date.now());setDeadline(Date.now()+Math.min(600,Math.max(0,d.expiresAt-d.serverTime))*1000);setStage('activate');}
   else if(!verifying&&r.ok&&d.activated===true){setStage('done');}
   else if(r.status===429){setError(c.failure);}
   else{setProof('');setMasked('');setError(c.failure);setStage('invalid');}
  }catch{setProof('');setMasked('');setStage('invalid');setError(c.failure);}
  finally{setPassword('');setConfirm('');setVisible(false);setBusy(false);locked.current=false;}
 }
 return <div className="login-page password-recovery partner-activation" lang={locale}><Header/><main className="login-layout" aria-labelledby="activation-title">
 <div className="login-editorial"><div className="login-editorial-brand"><div className="login-wordmark">Romantika</div><p>{c.tag}</p></div><div className="login-editorial-quote"><Heart size={22}/><p>{c.privacy}</p></div></div>
 <section className="login-form-column recovery-column"><div className="login-mobile-brand"><div className="login-wordmark">Romantika</div><p>{c.tag}</p></div>
 <div className="recovery-top"><a href="/login"><ArrowLeft size={16}/>{c.back}</a><button type="button" disabled={busy} onClick={()=>setLocale(locale==='en'?'ms':'en')} aria-label={locale==='en'?'Switch to Bahasa Melayu':'Switch to English'}>{locale==='en'?'BM':'EN'}</button></div>
 {stage!=='invalid'&&<div className="activation-progress" aria-label={c.step+': '+progress+' / 3'}><div><span>{c.eyebrow}</span><span>0{progress} — 03</span></div><div aria-hidden="true">{[1,2,3].map(n=><span key={n} className={n<=progress?'active':''}/>)}</div></div>}
 <div className="recovery-content" key={stage}><div className="recovery-emblem"><Icon size={23} aria-hidden="true"/></div><h1 id="activation-title" ref={heading} tabIndex={-1}>{c[stage][0]}<br/><em>{c[stage][1]}</em></h1><p className="login-subtitle">{c[stage][2]}</p>
 {(!ready||checking)&&<div className="login-preview-note" role="status"><Info size={17} aria-hidden="true"/><span>{checking?c.check:c.off}</span></div>}
 {!ready&&!checking&&<button type="button" className="recovery-link" onClick={()=>setAttempt(n=>n+1)}>{c.retry}</button>}
 {(stage==='verify'||stage==='activate')&&<div className="activation-identity"><span className="recovery-emblem"><UserRound size={22} aria-hidden="true"/></span><div><small>{c.identity}</small><strong>{stage==='activate'?masked:c.unverified}</strong><span>{stage==='activate'?c.verified:!proof?c.needLink:c.unverified}</span></div>{stage==='activate'?<ShieldCheck size={21} aria-hidden="true"/>:<LockKeyhole size={21} aria-hidden="true"/>}</div>}
 {(stage==='verify'||stage==='activate')&&<form className="login-form" onSubmit={action} aria-busy={busy}>
 {stage==='activate'&&<>
 {([['activation-password',c.password,password,setPassword],['activation-confirm',c.confirm,confirm,setConfirm]] as const).map(([id,label,value,set])=><div className="login-field-group" key={id}><label htmlFor={id}>{label}</label><div className="login-field"><LockKeyhole size={18} aria-hidden="true"/><input id={id} type={visible?'text':'password'} autoComplete="new-password" value={value} onChange={e=>set(e.target.value)} required maxLength={144} disabled={!ready||busy} aria-describedby="activation-requirements"/><button type="button" className="login-eye" aria-label={visible?c.hide:c.show} aria-pressed={visible} disabled={busy} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={18}/>:<Eye size={18}/>}</button></div></div>)}
 <div id="activation-requirements" className="recovery-requirements">{checks.map(x=><span key={x.label} data-valid={x.ok}>{x.ok?<Check size={15} aria-hidden="true"/>:<Circle size={12} aria-hidden="true"/>}{x.label}{x.ok?' ✓':''}</span>)}</div><p className="activation-expiry">{c.expiry} {Math.floor(remaining/60)}:{String(remaining%60).padStart(2,'0')}</p></>}
 {error&&<p className="recovery-error" role="alert">{error}</p>}
 <button type="submit" className="login-submit" disabled={!ready||checking||busy||stage==='verify'&&!proof||stage==='activate'&&(!remaining||!checks.every(x=>x.ok))}>{busy?c.busy:stage==='verify'?c.verifyBtn:c.activateBtn}<span className="login-submit-arrow" aria-hidden="true"><ArrowRight size={18}/></span></button></form>}
 {stage==='invalid'&&<>{error&&<p className="recovery-error" role="alert">{error}</p>}<a href="/login" className="login-submit recovery-submit-link">{c.back}<span className="login-submit-arrow"><ArrowRight size={18}/></span></a></>}
 {stage==='done'&&<><div className="activation-result"><span><Check size={18} aria-hidden="true"/>{c.created}</span><span><Circle size={16} aria-hidden="true"/>{c.pending}</span></div><a href="/login" className="login-submit recovery-submit-link">{c.doneBtn}<span className="login-submit-arrow" aria-hidden="true"><ArrowRight size={18}/></span></a></>}
 </div><footer className="login-footer"><span><LockKeyhole size={14} aria-hidden="true"/>{c.privacy}</span></footer></section></main></div>;
}
