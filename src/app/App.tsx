import { useEffect, useRef, useState } from 'react';
import { Header } from '../components/Header/Header';
import { BottomNavigation } from '../components/BottomNavigation/BottomNavigation';
import { readSection, sections } from './routes';
import { DesktopSidebar } from '../components/DesktopSidebar/DesktopSidebar';
import { LoginScreen } from '../features/auth/LoginScreen';
import './shell.css';
import {ProfileOnboarding,isProfile,type Profile} from '../features/profile/ProfileOnboarding';
import {isWorkspace,formatMilestone,type Workspace} from '../features/workspace/WorkspaceChapter';

type SessionGate = 'checking' | 'authorized' | 'unavailable';
const MIN_CHECK_INTERVAL = 15000;

export function App(){
  const login=window.location.pathname==='/login';
  const [active,setActive]=useState(readSection);
  const [gate,setGate]=useState<SessionGate>('checking');
  const [problem,setProblem]=useState('');
  const [busy,setBusy]=useState(false);
  const [profile,setProfile]=useState<Profile|null>(null);
  const [profileFlow,setProfileFlow]=useState<'workspace'|'workspace-edit'|'previous'|'edit'|'invitation'|null>(null);
  const [recipientFlow,setRecipientFlow]=useState(false);
  const [inviteToken,setInviteToken]=useState(()=>/^#invite=[0-9a-f]{64}$/.test(window.location.hash)?window.location.hash.slice(8):'');
  const [canCreateWorkspace,setCanCreateWorkspace]=useState(false);
  const [workspace,setWorkspace]=useState<Workspace|null>(null);
  const profileRevision=useRef(0);
  const signingOut=useRef(false);
  const retryCheck=useRef<()=>void>(()=>{});
  const refreshCheck=useRef<()=>void>(()=>{});
  const lastActivity=useRef(Date.now());
  const [lastSynced,setLastSynced]=useState<number|null>(null);
  const [syncing,setSyncing]=useState(false);
  useEffect(()=>{
    if(login)return;
    let disposed=false;
    let pending:AbortController|null=null;
    let lastVerified=0;
    async function verify({force=false,block=false}={}){
      if(disposed||signingOut.current)return;
      // Keep the shell mounted during normal hash navigation. Initial entry and
      // restored history documents must still pass a blocking check.
      if(block){
        setGate('checking');
        pending?.abort();
        pending=null;
      }
      if(pending||(!force&&Date.now()-lastVerified<MIN_CHECK_INTERVAL))return;
      const revision=profileRevision.current;
      const controller=new AbortController();
      pending=controller;setSyncing(true);
      const timeout=window.setTimeout(()=>controller.abort(),15000);
      try{
        const r=await fetch('/api/profile',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
        if(disposed||signingOut.current||pending!==controller)return;
        if(r.status===401){setGate('checking');window.location.replace('/login'+(/^#invite=[0-9a-f]{64}$/.test(window.location.hash)?window.location.hash:''));return;}
        if(!r.ok)throw Error();
        const data=await r.json();
        if(disposed||signingOut.current||pending!==controller)return;
        if(data.authenticated!==true){setGate('checking');window.location.replace('/login');return;}
        if(data.profile!==null&&!isProfile(data.profile))throw Error();
        if(data.workspace!==null&&!isWorkspace(data.workspace))throw Error();
        if(typeof data.canCreateWorkspace!=='boolean')throw Error();
        if(revision===profileRevision.current){setProfile(data.profile);setWorkspace(data.workspace);setCanCreateWorkspace(data.canCreateWorkspace);if(!data.workspace&&!data.canCreateWorkspace)setRecipientFlow(true);}
        lastVerified=Date.now();setLastSynced(lastVerified);
        setGate('authorized');
      }catch{
        if(!disposed&&!signingOut.current&&pending===controller){
          lastVerified=0;
          setProblem('Secure connection unavailable. Try again.');
          setGate('unavailable');
        }
      }finally{
        window.clearTimeout(timeout);
        if(pending===controller){pending=null;if(!disposed)setSyncing(false);}
      }
    }
    retryCheck.current=()=>{void verify({force:true,block:true});};
    refreshCheck.current=()=>{void verify({force:true});};
    const onHash=()=>{setActive(readSection());window.scrollTo(0,0);void verify();};
    const onVisible=()=>{if(document.visibilityState==='visible')void verify({force:true});};
    const onPage=(event:PageTransitionEvent)=>{if(event.persisted)void verify({force:true,block:true});};
    void verify({force:true,block:true});
    window.addEventListener('hashchange',onHash);
    window.addEventListener('pageshow',onPage);
    document.addEventListener('visibilitychange',onVisible);
    return ()=>{
      disposed=true;pending?.abort();retryCheck.current=()=>{};refreshCheck.current=()=>{};
      window.removeEventListener('hashchange',onHash);
      window.removeEventListener('pageshow',onPage);
      document.removeEventListener('visibilitychange',onVisible);
    };
  },[login]);
  // Poll only the visible, recently interacted-with settings page. Idle sessions are not kept alive indefinitely.
  useEffect(()=>{
    if(login||gate!=='authorized'||active!=='more'||profileFlow||!workspace)return;
    const touch=()=>{lastActivity.current=Date.now();};touch();
    const timer=window.setInterval(()=>{if(document.visibilityState==='visible'&&Date.now()-lastActivity.current<120000)refreshCheck.current();},30000);
    window.addEventListener('pointerdown',touch);window.addEventListener('keydown',touch);
    return()=>{clearInterval(timer);window.removeEventListener('pointerdown',touch);window.removeEventListener('keydown',touch);};
  },[login,gate,active,profileFlow,!!workspace]);
  const section=sections.find(x=>x.id===active)!;
  useEffect(()=>{document.title=(login?'Sign in':section.label)+' · Romantika';},[login,section.label]);
  async function signOut(switchToken=''){
    if(signingOut.current)return;
    signingOut.current=true;setBusy(true);setProblem('');
    try{
      const r=await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store'});
      if(!r.ok)throw Error();
      setGate('checking');window.location.replace('/login'+(/^[0-9a-f]{64}$/.test(switchToken)?'#invite='+switchToken:''));
    }catch{
      signingOut.current=false;
      setProblem('Sign-out could not be confirmed. Please try again.');
      setBusy(false);
    }
  }
  if(login)return <LoginScreen/>;
  if(gate!=='authorized')return <main className="preview-stage" aria-live="polite">
    <h1>{gate==='checking'?'Opening our space…':'Connection unavailable'}</h1>
    <p>{gate==='checking'?'Checking your session.':problem}</p>
    {gate==='unavailable'&&<div className="session-recovery"><button className="session-signout" onClick={()=>retryCheck.current()}>Try again</button><a href="/login">Return to sign in</a></div>}
  </main>;
  const joining=!!inviteToken||recipientFlow||(!workspace&&!canCreateWorkspace);
  const invitationMode=!!profile&&(joining||!!workspace&&(profileFlow==='invitation'||(!profileFlow&&profile.completedChapters<3)));
  if(!profile||!workspace||profileFlow||invitationMode)return <ProfileOnboarding onJoined={(saved,space)=>{profileRevision.current++;setProfile(saved);setWorkspace(space);setRecipientFlow(false);setInviteToken('');setProfileFlow(null);window.history.replaceState(null,'','/app');setActive('home');window.scrollTo(0,0);}} onSwitchAccount={value=>void signOut(value)} invitationMode={invitationMode} joining={joining} inviteToken={inviteToken} onInvitationFinish={()=>{profileRevision.current++;setProfile(p=>p?{...p,completedChapters:3}:p);setProfileFlow(null);refreshCheck.current();window.scrollTo(0,0);}} onInvitationCancel={()=>{window.history.replaceState(null,'','/app');setInviteToken('');setRecipientFlow(!workspace&&!canCreateWorkspace);setProfileFlow(null);window.scrollTo(0,0);}} initial={profile} editing={profileFlow==='edit'} workspaceMode={!!profile&&profileFlow!=='edit'&&profileFlow!=='previous'&&(!workspace||profileFlow==='workspace'||profileFlow==='workspace-edit')} workspaceEditing={profileFlow==='workspace-edit'} workspace={workspace} onSaved={saved=>{profileRevision.current++;setProfile(saved);setProfileFlow(mode=>mode==='edit'?'edit':joining?'invitation':'workspace');}} onWorkspaceSaved={saved=>{profileRevision.current++;setWorkspace(previous=>({...saved,partnerName:previous?.partnerName??null}));setProfile(p=>p?{...p,completedChapters:Math.max(2,p.completedChapters)}:p);setProfileFlow(mode=>mode==='workspace-edit'?'workspace-edit':'invitation');}} onWorkspaceBack={()=>{setProfileFlow(profileFlow==='workspace-edit'?null:'previous');window.scrollTo(0,0);}} onFinish={()=>{setProfileFlow(null);window.scrollTo(0,0);}} onSignOut={()=>void signOut()} signingOut={busy} signOutError={problem}/>;
  return <div className="app-shell">
    <Header/><DesktopSidebar active={active}/>
    <main className="preview-stage" id="main-content" aria-labelledby="section-title">
      <div className="section-preview" key={active}>
        <small>Phase 3.4 · {section.label}</small><h1 id="section-title">{section.title}</h1>
        <p>{section.description}</p><div className="preview-note">{section.phase} · Feature not built yet</div>
        {active==='more'&&<><div className="profile-summary"><span>{profile.displayName}<br/><small>{profile.locale==='ms'?'Bahasa Melayu':'English'} · Chapter {profile.completedChapters} saved</small></span><button onClick={()=>{setProfileFlow('edit');window.scrollTo(0,0);}}>Edit profile</button></div><div className="profile-summary workspace-summary"><span>Our space<br/><small>Anniversary: {formatMilestone(workspace.anniversary,profile.locale)}<br/>Wedding: {formatMilestone(workspace.weddingDate,profile.locale)}</small></span>{workspace.role==='owner'&&<button onClick={()=>{setProfileFlow('workspace-edit');window.scrollTo(0,0);}}>Edit dates</button>}</div><div className="profile-summary couple-sync"><span><small>{profile.locale==='ms'?'RUANG PERIBADI KITA':'OUR PRIVATE SPACE'}</small><strong>{workspace.partnerName?(profile.locale==='ms'?'Bersama':'Better, together.'):(profile.locale==='ms'?'Belum disambungkan':'Waiting to connect.')}</strong><span className="couple-sync-names">{profile.displayName}{workspace.partnerName?' & '+workspace.partnerName:''}</span><small>{workspace.role==='owner'?(profile.locale==='ms'?'Pemilik ruang':'Workspace owner'):(profile.locale==='ms'?'Pasangan':'Partner')}{lastSynced?' · '+(profile.locale==='ms'?'Disemak':'Checked')+' '+new Intl.DateTimeFormat(profile.locale==='ms'?'ms-MY':'en-GB',{hour:'2-digit',minute:'2-digit',timeZone:'Asia/Kuala_Lumpur'}).format(new Date(lastSynced))+' MYT':''}</small></span><button disabled={syncing||busy} onClick={()=>refreshCheck.current()}>{syncing?(profile.locale==='ms'?'Menyemak…':'Checking…'):(profile.locale==='ms'?'Segar semula':'Refresh')}</button></div>{(workspace.role==='owner'||workspace.partnerName)&&<button className="session-signout" onClick={()=>{setProfileFlow('invitation');window.scrollTo(0,0);}}>{workspace.partnerName?(profile.locale==='ms'?'Lihat pasangan':'View partner'):(profile.locale==='ms'?'Urus jemputan':'Manage partner invitation')}</button>}<button className="session-signout" disabled={busy} onClick={()=>void signOut()}>{busy?'Signing out…':'Sign out'}</button>{problem&&<p role="alert">{problem}</p>}</>}
      </div>
    </main><BottomNavigation active={active}/>
  </div>;
}
