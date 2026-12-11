import {useLayoutEffect,useRef,type RefObject,type MouseEvent,type PointerEvent,type SyntheticEvent} from 'react';
import './sheet-motion.css';

const locked=new Set<HTMLDialogElement>();
let previousOverflow='';
function lock(node:HTMLDialogElement){
 if(locked.has(node))return;
 if(!locked.size){previousOverflow=document.body.style.overflow;document.body.style.overflow='hidden';}
 locked.add(node);
}
function unlock(node:HTMLDialogElement){
 if(!locked.delete(node))return;
 if(!locked.size)document.body.style.overflow=previousOverflow;
}
export function useRetainedSheet<T>(open:boolean,value:T):T{
 const previous=useRef(value);
 useLayoutEffect(()=>{if(open)previous.current=value;},[open,value]);
 return open?value:previous.current;
}
export function useSheetMotion({open,dialog,initial,trigger}:{open:boolean;dialog:RefObject<HTMLDialogElement|null>;initial:RefObject<HTMLElement|null>;trigger:RefObject<HTMLElement|null>}){
 const timer=useRef<number|null>(null);
 const swipe=useRef<{id:number;y:number;x:number}|null>(null);
 useLayoutEffect(()=>{
  const node=dialog.current;if(!node)return;
  const clear=()=>{if(timer.current!==null){window.clearTimeout(timer.current);timer.current=null;}};
  clear();
  // A gesture belongs to one open/close cycle, never to a reopened sheet.
  swipe.current=null;
  if(open){
   const wasClosing=node.dataset.closing==='true';
   delete node.dataset.closing;
   if(!node.open){node.showModal();lock(node);initial.current?.focus({preventScroll:true});}
   else if(wasClosing)initial.current?.focus({preventScroll:true});
  }else if(node.open){
   const finish=()=>{clear();if(node.dataset.closing!=='true')return;node.close();delete node.dataset.closing;unlock(node);if(!document.querySelector('dialog[open]'))trigger.current?.focus({preventScroll:true});};
   node.dataset.closing='true';
   if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)finish();
   else {
    const onEnd=(event:AnimationEvent)=>{if(event.target===node&&event.animationName==='romantika-sheet-out')finish();};
    node.addEventListener('animationend',onEnd);
    timer.current=window.setTimeout(finish,280);
    return()=>{clear();node.removeEventListener('animationend',onEnd);};
   }
  }
  return clear;
 },[open,dialog,initial,trigger]);
 useLayoutEffect(()=>{const node=dialog.current;return()=>{if(timer.current!==null)window.clearTimeout(timer.current);if(node){if(node.open)node.close();unlock(node);}};},[dialog]);
 return {
  blockClosing(event:SyntheticEvent<HTMLDialogElement>){if(!open||event.currentTarget.dataset.closing==='true'){event.preventDefault();event.stopPropagation();}},
  cancel(event:SyntheticEvent<HTMLDialogElement>,dismiss:()=>void){event.preventDefault();if(open&&event.currentTarget.dataset.closing!=='true')dismiss();},
  backdrop(event:MouseEvent<HTMLDialogElement>,dismiss:()=>void){if(!open||event.target!==event.currentTarget)return;const r=event.currentTarget.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dismiss();},
  pointerDown(event:PointerEvent<HTMLElement>){if(!open||event.pointerType!=='touch')return;swipe.current={id:event.pointerId,y:event.clientY,x:event.clientX};event.currentTarget.setPointerCapture(event.pointerId);},
  pointerUp(event:PointerEvent<HTMLElement>,dismiss:()=>void){const start=swipe.current;swipe.current=null;if(open&&start?.id===event.pointerId&&event.clientY-start.y>55&&Math.abs(event.clientX-start.x)<55)dismiss();},
  pointerCancel(){swipe.current=null;}
 };
}
