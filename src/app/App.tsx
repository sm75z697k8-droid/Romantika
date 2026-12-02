import { useEffect, useState } from 'react';
import { Header } from '../components/Header/Header';
import { BottomNavigation } from '../components/BottomNavigation/BottomNavigation';
import { readSection, sections } from './routes';
import { DesktopSidebar } from '../components/DesktopSidebar/DesktopSidebar';
import { LoginScreen } from '../features/auth/LoginScreen';
import './shell.css';

export function App(){
  const login=window.location.pathname==='/login';
  const [active,setActive]=useState(readSection);
  const [authorized,setAuthorized]=useState(false);
  const [checking,setChecking]=useState(!login);
  const [problem,setProblem]=useState('');
  const [busy,setBusy]=useState(false);
  useEffect(()=>{
    if(login)return;
    const controller=new AbortController();let sequence=0;
    async function verify(){
      const current=++sequence;setChecking(true);setAuthorized(false);setProblem('');
      try{
        const r=await fetch('/api/auth/session',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
        if(controller.signal.aborted||current!==sequence)return;
        if(r.status===401){window.location.replace('/login');return;}
        if(!r.ok)throw Error();
        const data=await r.json();if(current!==sequence||controller.signal.aborted)return;
        if(data.authenticated!==true){window.location.replace('/login');return;}
        setAuthorized(true);
      }catch{if(!controller.signal.aborted&&current===sequence)setProblem('Secure connection unavailable. Reload to try again.');}
      finally{if(!controller.signal.aborted&&current===sequence)setChecking(false);}
    }
    const onHash=()=>{setActive(readSection());window.scrollTo(0,0);void verify();};
    const onVisible=()=>{if(document.visibilityState==='visible')void verify();};
    const onPage=(event:PageTransitionEvent)=>{if(event.persisted)void verify();};
    void verify();
    window.addEventListener('hashchange',onHash);window.addEventListener('pageshow',onPage);document.addEventListener('visibilitychange',onVisible);
    return ()=>{controller.abort();window.removeEventListener('hashchange',onHash);window.removeEventListener('pageshow',onPage);document.removeEventListener('visibilitychange',onVisible);};
  },[login]);
  const section=sections.find(x=>x.id===active)!;
  useEffect(()=>{document.title=(login?'Sign in':section.label)+' · Romantika';},[login,section.label]);
  async function signOut(){
    if(busy)return;setBusy(true);setProblem('');
    try{const r=await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store'});if(!r.ok)throw Error();setAuthorized(false);window.location.replace('/login');}
    catch{setProblem('Sign-out could not be confirmed. Please try again.');}finally{setBusy(false);}
  }
  if(login)return <LoginScreen/>;
  if(checking||!authorized)return <main className="preview-stage" aria-live="polite"><h1>{checking?'Opening our space…':'Connection unavailable'}</h1><p>{checking?'Checking your session.':problem}</p>{!checking&&<a href="/login">Return to sign in</a>}</main>;
  return <div className="app-shell">
    <Header/><DesktopSidebar active={active}/>
    <main className="preview-stage" id="main-content" aria-labelledby="section-title">
      <div className="section-preview" key={active}>
        <small>Phase 3.3 · {section.label}</small><h1 id="section-title">{section.title}</h1>
        <p>{section.description}</p><div className="preview-note">{section.phase} · Feature not built yet</div>
        {active==='more'&&<><button className="session-signout" disabled={busy} onClick={signOut}>{busy?'Signing out…':'Sign out'}</button>{problem&&<p role="alert">{problem}</p>}</>}
      </div>
    </main><BottomNavigation active={active}/>
  </div>;
}
