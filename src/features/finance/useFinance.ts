import {useCallback,useEffect,useRef,useState} from 'react';
import {recoveryUrl} from '../auth/session-navigation';
import {canKeepSummary,initialPrivacy,isSummary,type FinanceSummary} from './finance-state.mjs';
export type FinanceView={status:'loading'|'ready'|'updating'|'offline'|'unavailable'|'expired'|'disabled'|'denied';summary:FinanceSummary|null;receivedAt:number};
const empty=(status:FinanceView['status']):FinanceView=>({status,summary:null,receivedAt:0});
export function useBalancePrivacy(){
 const [hidden,setHidden]=useState(()=>{try{return initialPrivacy(window.localStorage);}catch{return true;}});
 const toggle=()=>{const next=!hidden;setHidden(next);try{window.localStorage.setItem('romantika.finance.hidden',String(next));}catch{/* default hidden next visit */}window.dispatchEvent(new CustomEvent('romantika-finance-privacy',{detail:next}));};
 useEffect(()=>{const sync=(e:StorageEvent)=>{if(e.key==='romantika.finance.hidden'||e.key===null)setHidden(e.newValue!=='false');};const local=(e:Event)=>setHidden((e as CustomEvent<boolean>).detail!==false);window.addEventListener('storage',sync);window.addEventListener('romantika-finance-privacy',local);return()=>{window.removeEventListener('storage',sync);window.removeEventListener('romantika-finance-privacy',local);};},[]);
 return {hidden,toggle};
}
export function useFinanceSummary(){
 const [view,setView]=useState<FinanceView>(()=>empty('loading'));
 const current=useRef(view),active=useRef(false),pending=useRef<AbortController|null>(null),expiry=useRef<number|undefined>(undefined);
 const publish=useCallback((next:FinanceView)=>{current.current=next;setView(next);},[]);
 const clear=useCallback((status:FinanceView['status'])=>{pending.current?.abort();pending.current=null;window.clearTimeout(expiry.current);publish(empty(status));},[publish]);
 const refresh=useCallback(async()=>{
  if(!active.current||document.visibilityState!=='visible')return;
  pending.current?.abort();pending.current=null;
  const old=current.current,keep=!!old.summary&&canKeepSummary(old.receivedAt,Date.now());
  if(!navigator.onLine){publish(keep?{...old,status:'offline'}:empty('offline'));return;}
  const controller=new AbortController();pending.current=controller;
  publish(keep?{...old,status:'updating'}:empty('loading'));
  const timer=window.setTimeout(()=>controller.abort(),15000);
  try{
   const r=await fetch('/api/finance/summary',{credentials:'same-origin',cache:'no-store',signal:controller.signal});
   if(!active.current||pending.current!==controller)return;
   if(r.status===401){clear('denied');window.location.replace(recoveryUrl());return;}
   if(r.status===403){clear('denied');return;}
   const data=await r.json();
   if(!active.current||pending.current!==controller)return;
   if(r.status===503&&data.error==='finance_not_enabled'){clear('disabled');return;}
   if(!r.ok||!isSummary(data.summary))throw Error();
   const receivedAt=Date.now();
   publish({status:'ready',summary:data.summary,receivedAt});
   window.clearTimeout(expiry.current);
   expiry.current=window.setTimeout(()=>{if(active.current&&current.current.receivedAt===receivedAt){publish(empty(navigator.onLine?'expired':'offline'));}},120000);
  }catch{
   if(active.current&&pending.current===controller){
    const previous=current.current;
    const status=navigator.onLine?'unavailable':'offline';
    publish(previous.summary&&canKeepSummary(previous.receivedAt,Date.now())?{...previous,status}:empty(status));
   }
  }finally{window.clearTimeout(timer);if(pending.current===controller)pending.current=null;}
 },[clear,publish]);
 useEffect(()=>{
  active.current=true;
  const visible=()=>{if(document.visibilityState==='visible')void refresh();else clear('loading');};
  const pagehide=()=>clear('loading');
  const pageshow=()=>{void refresh();};
  const offline=()=>{pending.current?.abort();pending.current=null;const old=current.current;publish(old.summary&&canKeepSummary(old.receivedAt,Date.now())?{...old,status:'offline'}:empty('offline'));};
  const online=()=>{void refresh();};
  void refresh();
  document.addEventListener('visibilitychange',visible);window.addEventListener('pagehide',pagehide);window.addEventListener('pageshow',pageshow);window.addEventListener('online',online);window.addEventListener('offline',offline);
  return()=>{active.current=false;pending.current?.abort();pending.current=null;window.clearTimeout(expiry.current);current.current=empty('loading');document.removeEventListener('visibilitychange',visible);window.removeEventListener('pagehide',pagehide);window.removeEventListener('pageshow',pageshow);window.removeEventListener('online',online);window.removeEventListener('offline',offline);};
 },[refresh,clear,publish]);
 return {view,refresh,clear};
}
