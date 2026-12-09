import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';
// Keep the closing content only for its exit motion; privacy unmounts the
// entire owning component immediately. Closed panels never accept focus.
export function SavingsDisclosure({open,children,id}:{open:boolean;children:ReactNode;id:string}){
 const [render,setRender]=useState(open),[expanded,setExpanded]=useState(open);
 const panel=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  let frame=0,timer=0;
  const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(open){setRender(true);if(reduce)setExpanded(true);else frame=window.requestAnimationFrame(()=>{frame=window.requestAnimationFrame(()=>setExpanded(true));});}
  else{setExpanded(false);if(reduce)setRender(false);else timer=window.setTimeout(()=>setRender(false),240);}
  return()=>{window.cancelAnimationFrame(frame);window.clearTimeout(timer);};
 },[open]);
 return <div id={id} ref={panel} className="finance-disclosure" data-expanded={expanded} aria-hidden={!open} inert={!open}><div className="finance-disclosure-clip">{render&&<div className="finance-disclosure-content">{children}</div>}</div></div>;
}
