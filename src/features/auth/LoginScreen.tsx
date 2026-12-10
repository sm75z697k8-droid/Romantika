import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Heart, LockKeyhole, Mail, Info, ShieldCheck } from 'lucide-react';
import { Header } from '../../components/Header/Header';
import './login.css';
import {localPushProof,clearLocalPush} from '../notifications/device-client';
import {returnUrl} from './session-navigation';

export function LoginScreen() {
  const recovery=new URLSearchParams(window.location.search).get('session')==='ended';
  const [statusAttempt,setStatusAttempt]=useState(0);
  const [activationHelp,setActivationHelp]=useState(false);
  const [ready,setReady]=useState(false);
  const [checking,setChecking]=useState(true);
  const [busy,setBusy]=useState(false);
  const submitting=useRef(false);
  const [visible,setVisible]=useState(false);
  const [message,setMessage]=useState('');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  useEffect(()=>{
    setChecking(true);setReady(false);
    const controller=new AbortController();
    fetch('/api/auth/status',{cache:'no-store',credentials:'same-origin',signal:controller.signal})
      .then(async r=>{if(!r.ok)throw Error();const data=await r.json();setReady(data.ready===true);})
      .catch(()=>{if(!controller.signal.aborted)setReady(false);}).finally(()=>{if(!controller.signal.aborted)setChecking(false);});
    return ()=>controller.abort();
  },[statusAttempt]);
  async function signIn(event:FormEvent<HTMLFormElement>){
    event.preventDefault();if(!ready||submitting.current)return;
    submitting.current=true;
    setBusy(true);setMessage('');
    try{
      const pushSubscription=await Promise.race([localPushProof(),new Promise<null>(resolve=>window.setTimeout(()=>resolve(null),750))]);
      const r=await fetch('/api/auth/login',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({email,password,...(pushSubscription?{pushSubscription}:{})})});
      if(r.ok){setPassword('');await Promise.race([clearLocalPush(),new Promise<void>(resolve=>window.setTimeout(resolve,750))]);window.location.replace(returnUrl());return;}
      let reference='';
      if(r.status>=500){try{const data=await r.json();if(typeof data.reference==='string'&&/^AUTH-[A-Z]+$/.test(data.reference))reference=' ('+data.reference+')';}catch{/* generic failure */}}
      setMessage(r.status===429?'Too many attempts. Try again later.':r.status===401?'Unable to sign in. Check your email and password.':'Sign-in is unavailable. Please try again.'+reference);
    }catch{setMessage('Unable to connect. Please try again.');}
    finally{setPassword('');setBusy(false);submitting.current=false;}
  }
  return (
    <div className="login-page">
      <Header locale="en" pageTitle="Sign in"/>
      <main className="login-layout" aria-labelledby="login-title">
        <div className="login-editorial">
          <div className="login-editorial-brand">
            <div className="login-wordmark">Romantika</div>
            <p>A future we build together.</p>
          </div>
          <div className="login-editorial-quote">
            <Heart size={22} strokeWidth={1.2} aria-hidden="true"/>
            <p>Every little step<br/>brings us closer.</p>
          </div>
        </div>
        <section className="login-form-column">
          <div className="login-mobile-brand">
            <div className="login-wordmark">Romantika</div>
            <p>A future we build together.</p>
          </div>
          {recovery&&<div className="login-recovery-notice" id="login-recovery-notice" role="status"><ShieldCheck size={22} aria-hidden="true"/><span><strong>Your session has ended.</strong><span>Sign in again to continue securely.</span></span></div>}
          <div className="login-intro">
            <p className="login-eyebrow">Our private space</p>
            <h1 id="login-title">Welcome back, love.</h1>
            <p className="login-subtitle">{/^#invite=[0-9a-f]{64}$/.test(window.location.hash)?"Sign in with your approved account to accept your invitation.":"Your next chapter awaits."}</p>
          </div>
          {(!ready||message)&&<div className="login-preview-note" role={message?"alert":"status"} id="login-preview-note">
            <Info size={16} strokeWidth={1.7} aria-hidden="true"/>
            <span>{message||(checking?"Checking secure sign-in…":"Account access is not ready yet. Sign-in is disabled.")}</span>
          </div>}
          {!ready&&!checking&&<button type="button" className="login-status-retry" onClick={()=>setStatusAttempt(n=>n+1)}>Try secure connection again</button>}
          <form className="login-form" onSubmit={signIn} aria-busy={busy} aria-describedby={[recovery?"login-recovery-notice":"",!ready||message?"login-preview-note":""].filter(Boolean).join(" ")||undefined}>
            <div className="login-field-group">
              <label htmlFor="login-email">Email address</label>
              <div className="login-field"><Mail size={19} strokeWidth={1.45} aria-hidden="true"/><input id="login-email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="username" placeholder="Enter your email" value={email} onChange={e=>setEmail(e.target.value)} required maxLength={254} disabled={!ready||busy}/></div>
            </div>
            <div className="login-field-group">
              <label htmlFor="login-password">Password</label>
              <div className="login-field"><LockKeyhole size={19} strokeWidth={1.45} aria-hidden="true"/><input id="login-password" type={visible?"text":"password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={1024} disabled={!ready||busy}/><button type="button" className="login-eye" aria-label={visible?"Hide password":"Show password"} aria-pressed={visible} disabled={!ready||busy} onClick={()=>setVisible(v=>!v)}>{visible?<EyeOff size={19} strokeWidth={1.45}/>:<Eye size={19} strokeWidth={1.45}/>}</button></div>
            </div>
            <a className="login-forgot recovery-entry" href="/recover">Forgot password?</a>
            <button className="login-submit" type="submit" disabled={!ready||busy}><span>{busy?"Signing in…":recovery?"Sign in again":"Sign in"}</span><span className="login-submit-arrow" aria-hidden="true"><ArrowRight size={18} strokeWidth={1.65}/></span></button>
          </form>
          <div className="login-invite"><span>Received an invitation?</span><button type="button" aria-expanded={activationHelp} aria-controls={activationHelp?"activation-help":undefined} onClick={()=>setActivationHelp(v=>!v)}>Account activation help</button></div>
          {activationHelp&&<div className="login-preview-note" id="activation-help"><Info size={16} aria-hidden="true"/><span>Romantika is invitation-only. Ask the workspace owner to arrange your account invitation email. Open that email to activate your own account, then sign in and accept the separate workspace invitation. Never share your password. <a href="/activate">Account activation information</a></span></div>}
          <footer className="login-footer"><span><Heart size={14} strokeWidth={1.5} aria-hidden="true"/> A private space for two.</span></footer>
        </section>
      </main>
    </div>
  );
}
