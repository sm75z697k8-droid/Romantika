import {useEffect,useState} from 'react';
import type {Profile} from '../profile/ProfileOnboarding';
import {homeGreeting} from './greeting.mjs';
import './home.css';

export function HomePage({profile}:{profile:Profile}){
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
 const greeting=homeGreeting(now,profile.locale,profile.displayName);
 return <div className="home-page" lang={profile.locale}>
  <header className="home-greeting">
   <time className="home-date" dateTime={greeting.dateTime}>{greeting.date}</time>
   <h1 id="section-title" tabIndex={-1}>{greeting.greeting}{greeting.name?<>, <span>{greeting.name}.</span></>:'.'}</h1>
   <p>{greeting.note}</p>
   <div className="home-greeting-rule" aria-hidden="true"/>
  </header>
 </div>;
}
