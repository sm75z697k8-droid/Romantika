import {useEffect,useRef} from 'react';
import {ShieldCheck,WifiOff,RefreshCw,ArrowRight,LockKeyhole} from 'lucide-react';
import {Header} from '../../components/Header/Header';
import type {Locale} from '../profile/ProfileOnboarding';
import {recoveryUrl} from './session-navigation';
import './login.css';
export function SessionRecovery({checking,locale,onRetry}:{checking:boolean;locale:Locale;onRetry:()=>void}){
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{if(!checking)heading.current?.focus({preventScroll:true});},[checking]);
 const ms=locale==='ms';
 return <div className="login-page secure-recovery" lang={locale}><Header locale={locale} pageTitle={ms?'Sambungan selamat':'Secure connection'}/><main className="secure-recovery-main" aria-labelledby="secure-recovery-title" aria-busy={checking}>
 <div className="login-wordmark">Romantika</div>
 <div className="secure-recovery-emblem" aria-hidden="true">{checking?<ShieldCheck size={32}/>:<WifiOff size={32}/>}</div>
 <p className="login-eyebrow">{ms?'PRIVASI DIUTAMAKAN':'PRIVATE BY DESIGN'}</p>
 <h1 ref={heading} tabIndex={-1} id="secure-recovery-title">{checking?(ms?'Melindungi ruang kita.':'Keeping our space protected.'):(ms?'Terpisah seketika.':'A moment apart.')}</h1>
 <p role="status">{checking?(ms?'Sedang mengesahkan sesi anda.':'Verifying your secure session.'):(ms?'Sambungan selamat tidak dapat disahkan. Cuba lagi.':'We couldn’t verify your secure connection. Please try again.')}</p>
 {checking?<div className="secure-recovery-progress" aria-hidden="true"><span/></div>:<><button type="button" className="login-submit" onClick={onRetry}><span>{ms?'Cuba lagi':'Try again'}</span><span className="login-submit-arrow" aria-hidden="true"><RefreshCw size={18}/></span></button><a className="secure-recovery-link" href={recoveryUrl()}>{ms?'Kembali ke log masuk':'Return to sign in'}<ArrowRight size={15} aria-hidden="true"/></a></>}
 <footer><LockKeyhole size={14} aria-hidden="true"/>{ms?'Masa depan yang kita bina bersama.':'A future we build together.'}</footer>
 </main></div>;
}
