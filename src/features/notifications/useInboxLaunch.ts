import {useEffect,useState} from 'react';
import {inboxFragment,recoveryUrl,setInboxPending} from '../auth/session-navigation';
import type {useNotifications} from './useNotifications';

type Notifications=ReturnType<typeof useNotifications>;

// Mounted only in the authenticated, completed workspace. The URL and the
// worker can request the sheet, but only the inbox endpoint can authorize it.
export function useInboxLaunch({view,refresh,busy}:Notifications,open:boolean,settings:boolean,setOpen:(value:boolean)=>void){
 const [requested,request]=useState<'cold'|'warm'|null>(()=>window.location.hash===inboxFragment?'cold':null);
 useEffect(()=>()=>setInboxPending(false),[]);
 useEffect(()=>{
  if(window.location.hash===inboxFragment){
   window.history.replaceState(window.history.state,'','#home');
  }
  const worker=navigator.serviceWorker;
  const receive=(event:MessageEvent)=>{
   const source=event.source;
   if(event.data!=='romantika:open-inbox'||event.origin!==window.location.origin||
      !source||!('scriptURL' in source)||source.scriptURL!==new URL('/sw.js',window.location.href).href)return;
   // Never stack over a contribution editor, discard confirmation or draft.
   if(busy||settings||document.querySelector('dialog[open]:not(#notification-centre)'))return;
   if(open){void refresh();return;}
   // Set synchronously, before the foreground requests can redirect to login.
   setInboxPending(true);
   request('warm');
   // If focus arrives before visibilitychange, the normal foreground read
   // will supply the fresh snapshot. No timers or polling on passive push.
   if(document.visibilityState==='visible')void refresh(true);
  };
  const cancel=()=>{setInboxPending(false);request(null);};
  worker?.addEventListener('message',receive);
  window.addEventListener('pagehide',cancel);
  window.addEventListener('hashchange',cancel);
  return()=>{
   worker?.removeEventListener('message',receive);
   window.removeEventListener('pagehide',cancel);
   window.removeEventListener('hashchange',cancel);
  };
 },[busy,open,settings,refresh]);
 useEffect(()=>{
  if(!requested||view.status==='loading'||document.visibilityState!=='visible')return;
  request(null);
  // A tap on an already-visible window may trigger only an inbox request.
  // Never redirect on a permission denial, passive refresh or cold launch.
  if(requested==='warm'&&view.sessionExpired){
   window.location.replace(recoveryUrl());
   return;
  }
  setInboxPending(false);
  if(view.status==='ready'&&!busy&&!open&&!document.querySelector('dialog[open]'))setOpen(true);
 },[requested,view,busy,open,setOpen]);
}
