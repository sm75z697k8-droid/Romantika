import {useCallback,useEffect,useRef,useState} from 'react';
import {parseInbox,parsePreferences,preferencePayload,redactInbox,type Inbox,type Preferences} from './notification-state.mjs';
import {syncBadge} from './badge.mjs';
import {useBalancePrivacy} from '../finance/useFinance';
type Status='loading'|'ready'|'disabled'|'unavailable'|'denied';
type View={status:Status;inbox:Inbox|null;sessionExpired?:boolean};
const empty=(status:Status):View=>({status,inbox:null});
const url='/api/notifications';
export function useNotifications(){
 const {hidden}=useBalancePrivacy(),privacy=useRef(hidden);privacy.current=hidden;
 const [view,setView]=useState<View>(()=>empty('loading')),[busy,setBusy]=useState(false),[notice,setNotice]=useState<'saved'|'conflict'|'failed'|null>(null);
 const alive=useRef(false),current=useRef(view),pending=useRef<AbortController|null>(null),mutation=useRef<AbortController|null>(null),epoch=useRef(0),last=useRef(0),expiry=useRef<number|undefined>(undefined);
 const publish=useCallback((v:View)=>{current.current=v;setView(v);if(v.status==='ready'&&v.inbox)void syncBadge(navigator,v.inbox.unread,v.inbox.preferences.badge);else if(v.status==='denied'||v.status==='disabled')void syncBadge(navigator,0);},[]);
 const clear=useCallback((status:Status='loading')=>{epoch.current++;window.clearTimeout(expiry.current);pending.current?.abort();pending.current=null;mutation.current?.abort();mutation.current=null;setBusy(false);setNotice(null);publish(empty(status));},[publish]);
 const refresh=useCallback(async(fresh=false)=>{
  if(!alive.current||document.visibilityState!=='visible'||mutation.current)return;
  last.current=Date.now();pending.current?.abort();const c=new AbortController();pending.current=c;const generation=epoch.current;
  if(!navigator.onLine){pending.current=null;publish(empty('unavailable'));return;}
  if(fresh||!current.current.inbox)publish(empty('loading'));
  const timer=window.setTimeout(()=>c.abort(),12000);
  try{
   const r=await fetch(url,{credentials:'same-origin',cache:'no-store',signal:c.signal});
   const raw=await r.json();if(!alive.current||pending.current!==c||generation!==epoch.current)return;
   if(r.status===503&&raw.error==='notifications_not_enabled'){publish(empty('disabled'));return;}
   if(r.status===401||r.status===403){publish({...empty('denied'),sessionExpired:r.status===401});return;}
   const inbox=parseInbox(raw);if(!r.ok||!inbox)throw Error();
   last.current=Date.now();publish({status:'ready',inbox:privacy.current?redactInbox(inbox):inbox});window.clearTimeout(expiry.current);expiry.current=window.setTimeout(()=>{if(alive.current&&generation===epoch.current&&!mutation.current)publish(empty('unavailable'));},120000);
  }catch{if(alive.current&&pending.current===c&&generation===epoch.current)publish(empty('unavailable'));}
  finally{window.clearTimeout(timer);if(pending.current===c)pending.current=null;}
 },[publish]);
 useEffect(()=>{
  alive.current=true;void refresh();
  const visible=()=>{if(document.visibilityState==='visible')void refresh();else clear();};
  const hide=()=>clear(),show=()=>void refresh(),offline=()=>clear('unavailable');
  // Never keep the session alive by polling. Refresh on actual interaction
  // only, throttled, plus on foreground and opening the inbox.
  const interact=()=>{if(current.current.status!=='disabled'&&Date.now()-last.current>60000&&!pending.current&&!mutation.current)void refresh();};
  document.addEventListener('visibilitychange',visible);window.addEventListener('pagehide',hide);window.addEventListener('pageshow',show);window.addEventListener('online',show);window.addEventListener('offline',offline);window.addEventListener('pointerdown',interact);window.addEventListener('keydown',interact);
  return()=>{alive.current=false;epoch.current++;window.clearTimeout(expiry.current);pending.current?.abort();mutation.current?.abort();pending.current=null;mutation.current=null;document.removeEventListener('visibilitychange',visible);window.removeEventListener('pagehide',hide);window.removeEventListener('pageshow',show);window.removeEventListener('online',show);window.removeEventListener('offline',offline);window.removeEventListener('pointerdown',interact);window.removeEventListener('keydown',interact);};
 },[refresh,clear]);
 useEffect(()=>{if(hidden&&current.current.inbox)publish({...current.current,inbox:redactInbox(current.current.inbox)});if(!hidden&&current.current.status==='ready')void refresh();},[hidden,publish,refresh]);
 async function write(method:'PATCH'|'POST',body:unknown){
  if(!alive.current||mutation.current||current.current.status!=='ready'||document.visibilityState!=='visible')return false;
  pending.current?.abort();pending.current=null;const c=new AbortController();mutation.current=c;const generation=epoch.current;setBusy(true);setNotice(null);
  const timer=window.setTimeout(()=>c.abort(),12000);let result=false;
  try{
   const r=await fetch(url,{method,credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:c.signal});
   const raw=await r.json();if(!alive.current||generation!==epoch.current)return false;
   if(r.status===401||r.status===403){clear('denied');return false;}
   if(r.status===503&&raw.error==='notifications_not_enabled'){clear('disabled');return false;}
   if(r.status===409){setNotice('conflict');}
   else if(!r.ok||(method==='PATCH'?!parsePreferences(raw.preferences):raw.saved!==true))throw Error();
   else{result=true;setNotice('saved');if(method==='PATCH'&&raw.preferences.showAmounts===false&&current.current.inbox)publish({...current.current,inbox:redactInbox(current.current.inbox)});}
  }catch{if(alive.current&&generation===epoch.current)setNotice('failed');}
  finally{window.clearTimeout(timer);if(mutation.current===c){mutation.current=null;if(alive.current&&generation===epoch.current){publish(empty('loading'));await refresh();if(alive.current&&generation===epoch.current)setBusy(false);}}}
  return result;
 }
 return {view,hidden,busy,notice,refresh,clearNotice:()=>setNotice(null),save:(p:Preferences)=>write('PATCH',preferencePayload(p)),mark:(eventId:string,all=false)=>write('POST',{action:all?'read_through':'read',eventId})};
}
