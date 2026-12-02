import { ArrowRight, ArrowLeft, Eye, Heart, LockKeyhole, Mail, Info } from 'lucide-react';
import { Header } from '../../components/Header/Header';
import './login.css';

// Preview only. Disabled controls have no names, values, or credential handlers.
// Do not enable them until server-side session enforcement is deployed.
export function LoginScreen() {
  return (
    <div className="login-page">
      <Header/>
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
          <div className="login-intro">
            <p className="login-eyebrow">Our private space</p>
            <h1 id="login-title">Welcome back, love.</h1>
            <p className="login-subtitle">Your next chapter awaits.</p>
          </div>
          <div className="login-preview-note" role="note" id="login-preview-note">
            <Info size={16} strokeWidth={1.7} aria-hidden="true"/>
            <span><strong>Design preview</strong> · Sign-in is disabled. Please do not enter credentials.</span>
          </div>
          <form className="login-form" onSubmit={event=>event.preventDefault()} aria-describedby="login-preview-note">
            <div className="login-field-group">
              <label htmlFor="login-email">Email address</label>
              <div className="login-field"><Mail size={19} strokeWidth={1.45} aria-hidden="true"/><input id="login-email" type="email" autoComplete="username" placeholder="Enter your email" disabled/></div>
            </div>
            <div className="login-field-group">
              <label htmlFor="login-password">Password</label>
              <div className="login-field"><LockKeyhole size={19} strokeWidth={1.45} aria-hidden="true"/><input id="login-password" type="password" autoComplete="current-password" placeholder="Enter your password" disabled/><button type="button" className="login-eye" aria-label="Show password (unavailable in preview)" disabled><Eye size={19} strokeWidth={1.45}/></button></div>
            </div>
            <button className="login-forgot" type="button" disabled>Forgot password?</button>
            <button className="login-submit" type="submit" disabled><span>Sign in</span><span className="login-submit-arrow" aria-hidden="true"><ArrowRight size={18} strokeWidth={1.65}/></span></button>
          </form>
          <div className="login-invite"><span>Received an invitation?</span><button type="button" disabled>Activate your account</button></div>
          <footer className="login-footer"><span><Heart size={14} strokeWidth={1.5} aria-hidden="true"/> A private space for two.</span><a href="#home"><ArrowLeft size={14} aria-hidden="true"/> Return to app preview</a></footer>
        </section>
      </main>
    </div>
  );
}
