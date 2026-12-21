import {useLayoutEffect,useRef,useState,type KeyboardEvent,type MouseEvent,type PointerEvent,type RefObject} from 'react';

type Point={x:number;y:number};
type View=Point & {scale:number};
type Frame={center:Point;width:number;height:number;fitWidth:number;fitHeight:number;crop:number};
const initial:View={x:0,y:0,scale:1};
const limit=(value:number,max:number)=>Math.min(max,Math.max(-max,value));
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
const midpoint=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const point=(e:{clientX:number;clientY:number}):Point=>({x:e.clientX,y:e.clientY});

// Measure once per gesture. A covered preview starts at its existing crop, then
// pans across the entire source. A wide photo stays centered along any axis it fits.
function measure(surface:HTMLElement):Frame|null{
 const img=surface.querySelector<HTMLImageElement>('.journey-slide[aria-hidden=false] img, :scope > img');
 if(!img?.naturalWidth||!img.naturalHeight)return null;
 // Contained photos use the unobscured area between the header and caption.
 const {left,top,width,height}=(img.closest('[data-fit=contain]')??surface).getBoundingClientRect();
 if(!width||!height)return null;
 const fx=width/img.naturalWidth,fy=height/img.naturalHeight;
 const contain=Math.min(fx,fy),fit=img.closest('[data-fit=fill]')?Math.max(fx,fy):contain;
 return {width,height,center:{x:left+width/2,y:top+height/2},
  fitWidth:img.naturalWidth*fit,fitHeight:img.naturalHeight*fit,crop:fit/contain};
}

function anchored(frame:Frame,base:View,from:Point,to:Point,ratio:number):View{
 const scale=Math.min(4,Math.max(1,base.scale*ratio));
 if(scale<=1.01)return initial;
 const factor=scale/base.scale,{center}=frame;
 return {scale,
  x:limit(to.x-center.x-(from.x-center.x-base.x)*factor,Math.max(0,(frame.fitWidth*scale-frame.width)/2)),
  y:limit(to.y-center.y-(from.y-center.y-base.y)*factor,Math.max(0,(frame.fitHeight*scale-frame.height)/2))};
}

// Restrict WebKit's legacy page gestures to the lifetime of this album.
// Single-finger scrolling in the caption, browser text size and OS zoom stay available.
export function useAlbumTouchBoundary(album:RefObject<HTMLDivElement|null>){
 useLayoutEffect(()=>{
  const node=album.current;
  if(!node)return;
  const block=(event:Event)=>{if(event.cancelable)event.preventDefault()};
  const multi=(event:TouchEvent)=>{if(event.touches.length>1)block(event)};
  node.addEventListener('gesturestart',block,{passive:false});
  node.addEventListener('gesturechange',block,{passive:false});
  node.addEventListener('touchmove',multi,{passive:false});
  return ()=>{
   node.removeEventListener('gesturestart',block);
   node.removeEventListener('gesturechange',block);
   node.removeEventListener('touchmove',multi);
  };
 },[album]);
}

type Gesture={mode:'tap'|'swipe'|'pinch'|'pan'|'ignore';start:Point;base:View;distance:number;frame:Frame|null};
type Options={id:string;enabled:boolean;index:number;total:number;move:(delta:number)=>void;open?:()=>void};

export function usePhotoGestures<T extends HTMLElement>(surface:RefObject<T|null>,{id,enabled,index,total,move,open}:Options){
 const fingers=useRef(new Map<number,Point>()),gesture=useRef<Gesture|null>(null),view=useRef(initial);
 const pending=useRef<{at:Point;timer:number}|null>(null);
 const suppress=useRef(false),touch=useRef(false),secondTap=useRef(false);
 const [zoomed,setZoomed]=useState(false);

 function clearTap(){
  if(pending.current)window.clearTimeout(pending.current.timer);
  pending.current=null;
 }
 function clearSwipe(node:T){
  delete node.dataset.dragging;
  node.style.removeProperty('--drag-x');
 }
 function apply(node:T,next:View,frame:Frame|null){
  const wasZoomed=view.current.scale>1;
  view.current=next;
  if(next.scale===1||!frame)node.style.removeProperty('--photo-transform');
  else node.style.setProperty('--photo-transform',
   'translate3d('+next.x+'px,'+next.y+'px,0) scale('+next.scale*frame.crop+')');
  // React updates the accessible controls only when entering/leaving zoom.
  if(wasZoomed!==(next.scale>1))setZoomed(next.scale>1);
 }
 function toggle(at?:Point){
  const node=surface.current;
  if(!node)return;
  clearTap();
  const frame=measure(node);
  if(!frame)return;
  const focus=at??frame.center;
  apply(node,view.current.scale>1?initial:anchored(frame,initial,focus,focus,2),frame);
 }

 useLayoutEffect(()=>{
  const node=surface.current;
  setZoomed(false);
  if(!node||!enabled)return;
  function reset(){
   if(!node)return;
   fingers.current.clear();gesture.current=null;suppress.current=true;
   clearTap();clearSwipe(node);apply(node,initial,null);
  }
  let width=node.clientWidth,height=node.clientHeight;
  const observer=new ResizeObserver(()=>{
   if(width!==node.clientWidth||height!==node.clientHeight){
    width=node.clientWidth;height=node.clientHeight;reset();
   }
  });
  observer.observe(node);
  window.addEventListener('blur',reset);
  return ()=>{
   observer.disconnect();window.removeEventListener('blur',reset);
   clearTap();clearSwipe(node);fingers.current.clear();gesture.current=null;
   view.current=initial;node.style.removeProperty('--photo-transform');
  };
 },[id,enabled,surface]);

 function down(e:PointerEvent<T>){
  const points=fingers.current,node=e.currentTarget;
  if(!enabled||e.button!==0||points.size>=2)return;
  const p=point(e);
  if(!points.size){
   if(!e.isPrimary){suppress.current=true;return}
   touch.current=e.pointerType==='touch';
   secondTap.current=!!pending.current&&distance(pending.current.at,p)<36;
   clearTap();suppress.current=false;
   gesture.current={mode:view.current.scale>1?'pan':'tap',start:p,base:view.current,distance:0,frame:measure(node)};
  }else{
   const first=points.values().next().value!;
   suppress.current=true;clearSwipe(node);
   gesture.current={mode:'pinch',start:midpoint(first,p),base:view.current,
    distance:Math.max(1,distance(first,p)),frame:measure(node)};
  }
  points.set(e.pointerId,p);
  if(e.isTrusted&&!node.hasPointerCapture(e.pointerId))node.setPointerCapture(e.pointerId);
 }

 function track(e:PointerEvent<T>){
  const g=gesture.current,points=fingers.current,node=e.currentTarget;
  if(!g||!points.has(e.pointerId))return;
  const p=point(e);
  points.set(e.pointerId,p);
  if(g.mode==='pinch'){
   const [a,b]=points.values();
   if(g.frame)apply(node,anchored(g.frame,g.base,g.start,midpoint(a,b),distance(a,b)/g.distance),g.frame);
   return;
  }
  const dx=p.x-g.start.x,dy=p.y-g.start.y;
  if(!suppress.current&&Math.max(Math.abs(dx),Math.abs(dy))<6)return;
  suppress.current=true;
  if(g.mode==='pan'){
   if(g.frame)apply(node,anchored(g.frame,g.base,g.start,p,1),g.frame);
   return;
  }
  if(g.mode==='tap')g.mode=Math.abs(dx)>Math.abs(dy)?'swipe':'ignore';
  if(g.mode!=='swipe'||!open)return;
  const edge=(index===0&&dx>0)||(index===total-1&&dx<0);
  node.dataset.dragging='true';
  node.style.setProperty('--drag-x',(edge?dx*.15:dx)+'px');
 }

 function end(e:PointerEvent<T>){
  const g=gesture.current,points=fingers.current,node=e.currentTarget;
  if(!g||!points.delete(e.pointerId))return;
  clearSwipe(node);
  if(points.size){
   // Lifting one finger after a pinch continues the pan, never a new swipe.
   gesture.current={...g,mode:'pan',start:points.values().next().value!,base:view.current};
   return;
  }
  gesture.current=null;
  const dx=e.clientX-g.start.x;
  if(g.mode==='swipe'&&Math.abs(dx)>Math.min(56,node.clientWidth*.16))move(dx<0?1:-1);
 }

 function cancel(e:PointerEvent<T>){
  if(!fingers.current.has(e.pointerId))return;
  fingers.current.clear();gesture.current=null;suppress.current=true;
  clearSwipe(e.currentTarget);clearTap();
 }

 function click(e:MouseEvent<T>){
  if(e.detail&&(suppress.current||fingers.current.size))return;
  const single=()=>{if(open){if(view.current.scale>1)toggle();else open()}};
  if(!e.detail||!touch.current){
   if(!open&&e.detail===2)toggle(point(e));else single();
   return;
  }
  if(secondTap.current){secondTap.current=false;toggle(point(e));return}
  // Hold a touch tap briefly to distinguish a double tap. Keyboard is immediate.
  const node=e.currentTarget;
  pending.current={at:point(e),timer:window.setTimeout(()=>{
   pending.current=null;
   if(node.isConnected&&!document.querySelector('dialog[open]'))single();
  },260)};
 }

 function key(e:KeyboardEvent){
  if(e.altKey||e.ctrlKey||e.metaKey||(e.shiftKey&&e.key!=='+'))return false;
  if(e.key==='+'||e.key==='='||e.key==='-'||e.key==='0'){
   if((e.key==='+'||e.key==='=')===(view.current.scale===1))toggle();
   return true;
  }
  if(view.current.scale===1||!surface.current)return false;
  const d={x:e.key==='ArrowLeft'?48:e.key==='ArrowRight'?-48:0,
   y:e.key==='ArrowUp'?48:e.key==='ArrowDown'?-48:0};
  if(!d.x&&!d.y)return false;
  const node=surface.current,frame=measure(node);
  if(frame)apply(node,anchored(frame,view.current,{x:0,y:0},d,1),frame);
  return true;
 }
 return {zoomed,toggle,key,events:{onPointerDown:down,onPointerMove:track,onPointerUp:end,
  onPointerCancel:cancel,onLostPointerCapture:cancel,onClick:click}};
}
