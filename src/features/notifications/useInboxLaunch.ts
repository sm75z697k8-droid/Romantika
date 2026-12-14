import {useEffect,useState} from 'react';
import type {useNotifications} from './useNotifications';

type Notifications=ReturnType<typeof useNotifications>;
const intent='#notifications';

// Mounted only in the authenticated, completed workspace. The URL and the
// worker can request the sheet, but only the inbox endpoint can authorize it.
export function useInboxLaunch({view,refresh,busy}:Notifications,open:boolean,settings:boolean,setOpen:(value:boolean)=>void){
 const [requested,request]=useState(()=>window.location.hash===intent);
 useEffect(()=>{
  if(window.location.hash===intent){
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
   request(true);
   // If focus arrives before visibilitychange, the normal foreground read
   // will supply the fresh snapshot. No timers or polling on passive push.
   if(document.visibilityState==='visible')void refresh(true);
  };
  const cancel=()=>request(false);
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
  request(false);
  if(view.status==='ready'&&!busy&&!open&&!document.querySelector('dialog[open]'))setOpen(true);
 },[requested,view,busy,open,setOpen]);
}
