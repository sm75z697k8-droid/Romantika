import {useLayoutEffect,useRef} from 'react';
import type {SectionId} from './routes';

// Focus only the current authorized main region, never a modal or a background
// refresh. Skip uses the same target without changing the hash/history.
export function focusMain(scroll=false){
 if(document.querySelector('dialog[open]'))return;
 const main=document.getElementById('main-content');
 if(!main)return;
 const target=main.querySelector<HTMLElement>('#section-title')??main;
 target.focus({preventScroll:true});
 if(scroll)target.scrollIntoView({block:'start',behavior:'instant'});
}
export function RouteFocus({active}:{active:SectionId}){
 const previous=useRef(active);
 useLayoutEffect(()=>{
  if(previous.current===active)return;
  previous.current=active;
  focusMain();
 },[active]);
 return null;
}
