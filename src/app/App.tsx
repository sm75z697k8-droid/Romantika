import {slideBack} from './slide-back';
import { useEffect, useRef, useState } from 'react';
import { Header } from '../components/Header/Header';
import { BottomNavigation } from '../components/BottomNavigation/BottomNavigation';
import { readSection, localizedSection } from './routes';
import {shellCopy} from './shell-locale';
import {RouteFocus,focusMain} from './RouteFocus';
import { DesktopSidebar } from '../components/DesktopSidebar/DesktopSidebar';
import {PartnerActivation} from '../features/auth/PartnerActivation';
import {PasswordRecovery} from '../features/auth/PasswordRecovery';
import { LoginScreen } from '../features/auth/LoginScreen';
import './shell.css';
import {ProfileOnboarding,isProfile,type Profile} from '../features/profile/ProfileOnboarding';
import {ProfileEditor} from '../features/profile/ProfileEditor';
import {MilestoneEditor} from '../features/workspace/MilestoneEditor';
import {isWorkspace,type Workspace} from '../features/workspace/WorkspaceChapter';

import {recoveryUrl} from '../features/auth/session-navigation';
import {SessionRecovery} from '../features/auth/SessionRecovery';
import {MorePage,type MoreFocus} from '../features/more/MorePage';
import {NotificationBell} from '../features/notifications/NotificationBell';
import {clearLocalPush} from '../features/notifications/device-client';
import {ContributionSession} from '../features/finance/ContributionSession';
import {HomePage} from '../features/home/HomePage';
import {SavingsPage} from '../features/finance/SavingsPage';
import {JourneyRoute} from '../features/journey/JourneyRoute';
import {usePageGestures} from '../features/appearance/PageZoom';

type SessionGate = 'checking' | 'authorized' | 'unavailable';
const MIN_CHECK_INTERVAL = 15000;

export function App(){
  usePageGestures();
  const recovering=window.location.pathname==='/recover';
  const activating=window.location.pathname==='/activate';
  const login=window.location.pathname==='/login'||recovering||activating;
  const [active,setActive]=useState(readSection);
  const [gate,setGate]=useState<SessionGate>('checking');
  const [journeyEnabled,setJourneyEnabled]=useState(false);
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
  const [returnFocus,setReturnFocus]=useState<MoreFocus|null>(null);
  const returnScroll=useRef(0);
  const [milestoneNotice,setMilestoneNotice]=useState(false);
  const [profileNotice,setProfileNotice]=useState(false);
  useEffect(()=>{if(!profileNotice)return;const timer=window.setTimeout(()=>setProfileNotice(false),4500);return()=>clearTimeout(timer);},[profileNotice]);
  useEffect(()=>{if(!milestoneNotice)return;const timer=window.setTimeout(()=>setMilestoneNotice(false),4500);return()=>clearTimeout(timer);},[milestoneNotice]);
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
        if(r.status===401){setGate('checking');window.location.replace(recoveryUrl());return;}
        if(!r.ok)throw Error();
        const data=await r.json();
        if(disposed||signingOut.current||pending!==controller)return;
        if(data.authenticated!==true){setGate('checking');window.location.replace(recoveryUrl());return;}
        if(data.profile!==null&&!isProfile(data.profile))throw Error();
        if(data.workspace!==null&&!isWorkspace(data.workspace))throw Error();
        if(typeof data.canCreateWorkspace!=='boolean')throw Error();
        if(revision===profileRevision.current){setProfile(data.profile);setWorkspace(data.workspace);setCanCreateWorkspace(data.canCreateWorkspace);if(!data.workspace&&!data.canCreateWorkspace)setRecipientFlow(true);setLastSynced(Date.now());}
        setJourneyEnabled(data.journeyEnabled===true);
        lastVerified=Date.now();
        setProblem('');setGate('authorized');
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
  const locale=profile?.locale??'en',c=shellCopy[locale],section=localizedSection(active,locale);
  const localizedProblem=problem==='Secure connection unavailable. Try again.'?c.connectionError:problem==='Sign-out could not be confirmed. Please try again.'?c.signOutError:problem;
  const signOutFailed=problem==='Sign-out could not be confirmed. Please try again.';
  async function signOut(switchToken=''){
    if(signingOut.current)return;
    signingOut.current=true;setBusy(true);setProblem('');
    try{
      const r=await fetch('/api/auth/logout',{method:'POST',credentials:'same-origin',cache:'no-store'});
      if(!r.ok)throw Error();
      await Promise.race([clearLocalPush(),new Promise<void>(resolve=>window.setTimeout(resolve,750))]);
      try{window.localStorage.removeItem('romantika.finance.hidden');}catch{/* privacy defaults hidden */}
      setGate('checking');window.location.replace('/login'+(/^[0-9a-f]{64}$/.test(switchToken)?'#invite='+switchToken:''));
    }catch{
      signingOut.current=false;
      setProblem('Sign-out could not be confirmed. Please try again.');
      setBusy(false);
    }
  }
  if(activating)return <PartnerActivation/>;
  if(recovering)return <PasswordRecovery/>;
  if(login)return <LoginScreen/>;
  if(gate!=='authorized')return <SessionRecovery checking={gate==='checking'} locale={profile?.locale??'en'} onRetry={()=>retryCheck.current()}/>;
  const joining=!!inviteToken||recipientFlow||(!workspace&&!canCreateWorkspace);
  const invitationMode=!!profile&&(joining||!!workspace&&(profileFlow==='invitation'||(!profileFlow&&profile.completedChapters<3)));
  function closeMilestones(){setProfileFlow(null);setActive('more');window.history.replaceState(null,'','/app#more');refreshCheck.current();}
  if(profileFlow==='edit'&&profile&&workspace&&!joining)return <ProfileEditor profile={profile} entry={returnFocus==='language'?'language':'profile'} onClose={()=>slideBack(closeMilestones)} onSaved={saved=>{profileRevision.current++;setProfile(saved);setProfileNotice(true);closeMilestones();}}/>;
  if(profileFlow==='workspace-edit'&&profile&&workspace&&!joining)return <MilestoneEditor workspace={workspace} locale={profile.locale} onClose={()=>slideBack(closeMilestones)} onSaved={saved=>{profileRevision.current++;setWorkspace(previous=>({...saved,partnerName:previous?.partnerName??null}));setMilestoneNotice(true);closeMilestones();}}/>;
  if(!profile||!workspace||profileFlow||invitationMode)return <ProfileOnboarding settingsMode={active==='more'&&!joining&&(profileFlow==='edit'||profileFlow==='workspace-edit'||profileFlow==='invitation')} onJoined={(saved,space)=>{profileRevision.current++;setProfile(saved);setWorkspace(space);setRecipientFlow(false);setInviteToken('');setProfileFlow(null);window.history.replaceState(null,'','/app');setActive('home');window.scrollTo(0,0);}} onSwitchAccount={value=>void signOut(value)} invitationMode={invitationMode} joining={joining} inviteToken={inviteToken} onInvitationFinish={()=>{profileRevision.current++;setProfile(p=>p?{...p,completedChapters:3}:p);setProfileFlow(null);refreshCheck.current();if(active!=='more')window.scrollTo(0,0);}} onInvitationCancel={()=>{window.history.replaceState(null,'','/app');setInviteToken('');setRecipientFlow(!workspace&&!canCreateWorkspace);setProfileFlow(null);window.scrollTo(0,0);}} initial={profile} editing={profileFlow==='edit'} workspaceMode={!!profile&&profileFlow!=='edit'&&profileFlow!=='previous'&&(!workspace||profileFlow==='workspace'||profileFlow==='workspace-edit')} workspaceEditing={profileFlow==='workspace-edit'} workspace={workspace} onSaved={saved=>{profileRevision.current++;setProfile(saved);setProfileFlow(mode=>mode==='edit'?'edit':joining?'invitation':'workspace');}} onWorkspaceSaved={saved=>{profileRevision.current++;setWorkspace(previous=>({...saved,partnerName:previous?.partnerName??null}));setProfile(p=>p?{...p,completedChapters:Math.max(2,p.completedChapters)}:p);setProfileFlow(mode=>mode==='workspace-edit'?'workspace-edit':'invitation');}} onWorkspaceBack={()=>{setProfileFlow(profileFlow==='workspace-edit'?null:'previous');if(active!=='more')window.scrollTo(0,0);}} onFinish={()=>{setProfileFlow(null);if(active!=='more')window.scrollTo(0,0);}} onSignOut={()=>void signOut()} signingOut={busy} signOutError={localizedProblem}/>;
  return <ContributionSession><div className="app-shell">
    <button type="button" className="skip-to-main" onClick={()=>focusMain(true)}>{c.skip}</button>
    <Header locale={locale} pageTitle={section.label} notificationAction={<NotificationBell locale={profile.locale}/>}/><DesktopSidebar active={active} locale={locale}/>
    <main className={'preview-stage'+(active==='more'?' more-stage':active==='home'?' home-stage':active==='savings'?' finance-stage':'')} id="main-content" tabIndex={-1} aria-labelledby="section-title">
      {active==='home'?<HomePage profile={profile} workspace={workspace}/>:active==='savings'?<SavingsPage locale={profile.locale}/>:active==='journey'&&journeyEnabled?<JourneyRoute locale={profile.locale}/>:active==='more'?<MorePage profileNotice={profileNotice} milestoneNotice={milestoneNotice} profile={profile} workspace={workspace} syncing={syncing} lastSynced={lastSynced} busy={busy} problem={signOutFailed?'':localizedProblem} signOutProblem={signOutFailed?localizedProblem:''} onOpen={(destination,focus)=>{returnScroll.current=window.scrollY;setReturnFocus(focus??destination);setProfileFlow(destination);window.scrollTo(0,0);}} onRefresh={()=>{lastActivity.current=Date.now();refreshCheck.current();}} onSignOut={()=>void signOut()} returnFocus={returnFocus} returnScroll={returnScroll.current} onFocusRestored={()=>setReturnFocus(null)}/>:<div className="section-preview" key={active}>
        <span className="preview-emblem"><section.Icon size={36} strokeWidth={1.5} aria-hidden="true"/></span>
        <small className="preview-note">{section.label} · {c.unbuilt}</small>
        <h1 id="section-title" tabIndex={-1}>{section.title}</h1>
        <p>{section.description}</p>
        <a href="#more">{c.viewDates}</a>
      </div>}
      <RouteFocus active={active}/>
    </main><div className="bottom-page-scrim" aria-hidden="true"/><BottomNavigation active={active} locale={locale}/>
  </div></ContributionSession>;
}
