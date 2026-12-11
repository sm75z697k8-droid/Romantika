import {useEffect,useState,type FocusEvent} from 'react';
import {Sunrise,Sun,Sunset,MoonStar} from 'lucide-react';
import type {Profile} from '../profile/ProfileOnboarding';
import {homeGreeting} from './greeting.mjs';
import {WeddingCountdown} from './WeddingCountdown';
import {RelationshipMilestones} from './RelationshipMilestones';
import './home.css';
import {ContributionSection} from '../finance/ContributionSection';
import {WeddingFundCard} from '../finance/WeddingFundCard';
import {useBalancePrivacy,useFinanceSummary} from '../finance/useFinance';

import type {Workspace} from '../workspace/WorkspaceChapter';
const periodIcons={morning:Sunrise,afternoon:Sun,evening:Sunset,night:MoonStar};

// Native tab scrolling only knows the viewport, not Romantika's sticky
// header and floating dock. Correct the settled keyboard focus position
// without changing pointer scroll, tab order, or modal focus handling.
function revealHomeFocus(event:FocusEvent<HTMLDivElement>){
 const target=event.target;
 if(!(target instanceof HTMLElement)||!target.matches(':focus-visible')||target.closest('dialog'))return;
 requestAnimationFrame(()=>{
  if(!target.isConnected||document.activeElement!==target||!target.matches(':focus-visible'))return;
  const header=document.querySelector('.app-header')?.getBoundingClientRect();
  const dock=document.querySelector('.bottom-nav')?.getBoundingClientRect();
  const scrim=document.querySelector('.bottom-page-scrim')?.getBoundingClientRect();
  const top=(header?.bottom??0)+8;
  const bottom=Math.min(window.innerHeight,dock?.height?dock.top:window.innerHeight,scrim?.height?scrim.top:window.innerHeight)-8;
  if(bottom<=top)return;
  const r=target.getBoundingClientRect();
  const delta=r.top<top||r.height>bottom-top?r.top-top:r.bottom>bottom?r.bottom-bottom:0;
  if(Math.abs(delta)>1)window.scrollBy({top:delta,behavior:'instant'});
 });
}

export function HomePage({profile,workspace}:{profile:Profile;workspace:Workspace}){
 const {view,refresh}=useFinanceSummary();
 const {hidden,toggle}=useBalancePrivacy();
 const [now,setNow]=useState(()=>new Date());
 useEffect(()=>{
  let timer:number|undefined;
  function stop(){if(timer!==undefined){window.clearTimeout(timer);timer=undefined;}}
  function update(){
   stop();
   if(document.visibilityState!=='visible')return;
   const current=new Date();
   setNow(current);
   timer=window.setTimeout(update,60000-current.getTime()%60000+20);
  }
  update();
  document.addEventListener('visibilitychange',update);
  window.addEventListener('pageshow',update);
  return()=>{stop();document.removeEventListener('visibilitychange',update);window.removeEventListener('pageshow',update);};
 },[]);
 const greeting=homeGreeting(now,profile.locale,profile.displayName,Boolean(workspace.partnerName?.trim()));
 const PeriodIcon=periodIcons[greeting.period];
 return <div className="home-page" lang={profile.locale} onFocusCapture={revealHomeFocus}>
  <header className="home-greeting">
   <div className="home-date"><PeriodIcon size={16} strokeWidth={1.7} aria-hidden="true"/><time dateTime={greeting.dateTime}>{greeting.date}</time></div>
   <h1 id="section-title" tabIndex={-1}><span className="home-salutation">{greeting.greeting}{greeting.name?',':'.'}</span>{greeting.name&&<> <span className="home-name">{greeting.name}.</span></>}</h1>
   <p>{greeting.note}</p>
  </header>
  <WeddingCountdown anniversary={workspace.anniversary} weddingDate={workspace.weddingDate} today={greeting.dateTime} locale={profile.locale} role={workspace.role}/>
  <WeddingFundCard view={view} locale={profile.locale} hidden={hidden} onToggle={toggle} onRefresh={()=>void refresh()} home/>
  <ContributionSection view={view} locale={profile.locale} hidden={hidden} refresh={refresh} name={profile.displayName} partnerName={workspace.partnerName} role={workspace.role}/>
  <RelationshipMilestones anniversary={workspace.anniversary} weddingDate={workspace.weddingDate} today={greeting.dateTime} locale={profile.locale} partnerName={workspace.partnerName}/>
 </div>;
}
