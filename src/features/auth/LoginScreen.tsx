import { useState } from 'react';
import { ArrowRight, ArrowLeft, Eye, EyeOff, Heart, LockKeyhole, Mail } from 'lucide-react';
import { Header } from '../../components/Header/Header';
import './login.css';

// Deliberately non-credential-collecting until server session enforcement is deployed.
export function LoginScreen() {
  const [showPassword, setShowPassword] = useState(false);
  return (
    <div className="login-page">
      <Header/>
      <main className="login-layout" aria-labelledby="login-title">
        <div className="login-editorial" aria-hidden="true">
          <img src="/brand/monogram-dark.svg" alt="" width="76" height="68"/>
          <div className="login-wordmark">Romantika</div>
          <p>A future we build together.</p>
          <div className="login-editorial-quote">Every little step<br/>brings us closer.</div>
        </div>
        <section className="login-form-column">
          <div className="login-mobile-brand">
            <div className="login-mark" aria-hidden="true"/>
            <div className="login-wordmark">Romantika</div>
            <p>A future we build together.</p>
          </div>
          <div className="login-intro">
            <h1 id="login-title">Welcome back, love.</h1>
            <p>Your next chapter awaits.</p>
          </div>
          <div className="login-preview-note" role="note" id="login-preview-note">Design preview · Sign-in is not connected yet. Please do not enter credentials.</div>
          <form className="login-form" onSubmit={event=>event.preventDefault()} aria-describedby="login-preview-note">
            <label htmlFor="login-email">Email address</label>
            <div className="login-field"><Mail size={19} strokeWidth={1.6} aria-hidden="true"/><input id="login-email" type="email" autoComplete="username" placeholder="Enter your email" disabled/></div>
            <label htmlFor="login-password">Password</label>
            <div className="login-field"><LockKeyhole size={19} strokeWidth={1.6} aria-hidden="true"/><input id="login-password" type={showPassword?'text':'password'} autoComplete="current-password" placeholder="Enter your password" disabled/><button type="button" className="login-eye" onClick={()=>setShowPassword(v=>!v)} aria-label={showPassword?'Hide password':'Show password'} aria-pressed={showPassword}>{showPassword?<EyeOff size={19}/>:<Eye size={19}/>}</button></div>
            <button className="login-forgot" type="button" disabled>Forgot password?</button>
            <button className="login-submit" type="submit" disabled><span>Sign in</span><ArrowRight size={19} aria-hidden="true"/></button>
          </form>
          <div className="login-invite"><span>Received an invitation?</span><button type="button" disabled>Activate your account</button></div>
          <footer className="login-footer"><span><Heart size={14} aria-hidden="true"/> A private space for two.</span><a href="#home"><ArrowLeft size={14} aria-hidden="true"/> Return to app preview</a></footer>
        </section>
      </main>
    </div>
  );
}
