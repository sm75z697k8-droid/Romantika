import React,{useState,useRef} from 'react';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {SettingsSheet} from '../../../src/components/SettingsEditor/SettingsEditor';
import {SavingsDisclosure} from '../../../src/features/finance/SavingsDisclosure';
import {BottomNavigation} from '../../../src/components/BottomNavigation/BottomNavigation';
import {SavingsPage} from '../../../src/features/finance/SavingsPage';
import {ContributionSession} from '../../../src/features/finance/ContributionSession';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
import '../../../src/app/shell.css';
import '../../../src/features/finance/finance.css';
const host=document.getElementById('host'),result=document.getElementById('result'),root=createRoot(host);
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const pause=(ms=25)=>new Promise(r=>setTimeout(r,ms));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<100;i++){if(fn())return;await pause();}throw Error(msg);}
let control,actions=0,dismissals=0;
function Fixture(){
 const [a,A]=useState(false),[b,B]=useState(false),[mount,M]=useState(true),[disclose,D]=useState(false),[tab,T]=useState('home');
 const t1=useRef(null),t2=useRef(null);
 control={A,B,M,D,T};
 return <><button id="launch" ref={t1} onClick={()=>A(true)}>Launch</button>
 {mount&&<SettingsSheet open={a} title="Parent sheet" closeText="Close parent" onClose={()=>{dismissals++;A(false);}} trigger={t1} id="parent-heading"><button id="child-launch" ref={t2} onClick={()=>B(true)}>Nested</button><button id="danger" onClick={()=>actions++}>Action</button><input id="inside" aria-label="Synthetic input"/></SettingsSheet>}
 {mount&&<SettingsSheet open={b} title="Child sheet" closeText="Close child" onClose={()=>B(false)} trigger={t2} id="child-heading"><button id="child-action">Child action</button></SettingsSheet>}
 <button id="disclose" onClick={()=>D(v=>!v)}>Disclosure</button><SavingsDisclosure open={disclose} id="panel"><button id="panel-action">Panel action</button></SavingsDisclosure>
 <BottomNavigation active={tab}/></>;
}
const el=id=>document.getElementById(id);
const dialog=id=>el(id)?.closest('dialog');
const set=(key,value)=>flushSync(()=>control[key](value));
const errors=[];
async function scenario(name,fn){try{await fn();}catch(e){errors.push(name+': '+e.message);}}
async function reset(){set('B',false);set('A',false);await pause(320);set('M',false);set('M',true);actions=0;dismissals=0;}
async function run(){
 flushSync(()=>root.render(<Fixture/>));document.body.style.overflow='auto';
 await scenario('normal close and focus',async()=>{
  el('launch').focus();el('launch').click();await wait(()=>dialog('parent-heading')?.open,'open');
  check(document.activeElement===el('parent-heading'),'entry focus');check(document.body.style.overflow==='hidden','scroll lock');
  set('A',false);await wait(()=>!dialog('parent-heading').open,'close');check(document.activeElement===el('launch'),'return focus');check(document.body.style.overflow==='auto','scroll restore');
 });
 await reset();
 await scenario('native cancel and backdrop',async()=>{
  set('A',true);const first=dialog('parent-heading'),cancel=new Event('cancel',{cancelable:true});
  first.dispatchEvent(cancel);check(cancel.defaultPrevented&&dismissals===1,'native cancel did not call dismissal once');await wait(()=>!first.open,'cancel close');
  set('A',true);await pause(reduce?20:300);const d=dialog('parent-heading'),rect=d.getBoundingClientRect();
  d.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:rect.left-10,clientY:rect.top-10}));await wait(()=>!d.open,'backdrop close');check(dismissals===2,'backdrop dismissal count');
 });
 await reset();
 await scenario('closing blocks activation',async()=>{
  set('A',true);el('danger').focus();set('A',false);
  if(!reduce){check(dialog('parent-heading').open,'exit retained');el('danger').click();check(actions===0,'action executed during exit');}
  await wait(()=>!dialog('parent-heading').open,'close');
 });
 await reset();
 await scenario('rapid reopen',async()=>{
  el('launch').focus();set('A',true);set('A',false);set('A',true);
  await pause(330);check(dialog('parent-heading').open,'old close timer closed reopened sheet');check(!dialog('parent-heading').hasAttribute('data-closing'),'closing marker retained');check(document.activeElement===el('parent-heading'),'reopen focus');
 });
 await reset();
 await scenario('stacked focus and scroll lock',async()=>{
  el('launch').focus();set('A',true);el('child-launch').focus();set('B',true);check(document.activeElement===el('child-heading'),'child entry focus');
  set('B',false);await wait(()=>!dialog('child-heading').open,'child close');check(document.activeElement===el('child-launch'),'child trigger focus');check(dialog('parent-heading').open&&document.body.style.overflow==='hidden','parent lock lost');
  set('A',false);await wait(()=>!dialog('parent-heading').open,'parent close');check(document.activeElement===el('launch')&&document.body.style.overflow==='auto','final focus/lock');
 });
 await reset();
 await scenario('closing escape cannot dismiss again',async()=>{
  set('A',true);set('A',false);if(!reduce){const d=dialog('parent-heading');const e=new Event('cancel',{cancelable:true,bubbles:false});d.dispatchEvent(e);check(e.defaultPrevented,'native cancel not prevented');check(dismissals===0,'dismiss callback repeated during exit');}
  await wait(()=>!dialog('parent-heading').open,'cancel close');
 });
 await reset();
 await scenario('gesture does not survive closed sheet',async()=>{
  set('A',true);const handle=dialog('parent-heading').querySelector('.romantika-sheet-handle');
  handle.setPointerCapture=()=>{};
  const pointer=(type,y)=>handle.dispatchEvent(new PointerEvent(type,{bubbles:true,pointerType:'touch',pointerId:7,clientX:10,clientY:y}));
  pointer('pointerdown',10);set('A',false);set('A',true);
  pointer('pointerup',100);await pause();
  check(dialog('parent-heading').open&&!dialog('parent-heading').hasAttribute('data-closing'),'stale gesture dismissed reopened sheet');
  pointer('pointerdown',10);pointer('pointercancel',30);pointer('pointerup',100);await pause();check(dismissals===0,'cancelled gesture dismissed sheet');
  pointer('pointerdown',10);pointer('pointerup',100);await wait(()=>!dialog('parent-heading').open,'valid downward gesture did not dismiss');
 });
 await reset();
 await scenario('unmount cancels exit and restores lock',async()=>{
  set('A',true);set('B',true);set('M',false);await pause(320);check(!document.querySelector('dialog[open]'),'dialog retained');check(document.body.style.overflow==='auto','scroll lock leaked');set('A',false);set('B',false);set('M',true);
 });
 await scenario('disclosure rapid reversal and reduced motion',async()=>{
  set('D',true);await wait(()=>el('panel').dataset.expanded==='true','expand');set('D',false);
  check(el('panel').inert&&el('panel').getAttribute('aria-hidden')==='true','closing not inert');set('D',true);await pause(330);check(el('panel-action')&&!el('panel').inert&&el('panel').dataset.expanded==='true','stale close');
  set('D',false);await wait(()=>!el('panel-action'),'retained content');
 });
 await scenario('dock retargets without accumulated animations',async()=>{
  for(const tab of ['savings','more','wedding','journey','home'])set('T',tab);
  check(document.querySelector('.bottom-nav-link[aria-current="page"]').getAttribute('href')==='#home','active link');
  const bubble=document.querySelector('.bottom-nav-track [data-glass-highlight]');check(bubble.getAnimations().length<=(reduce?0:1),'accumulated dock animations');await wait(()=>bubble.getAnimations().every(a=>a.playState==='finished'||a.playState==='idle'),'dock animation did not settle');
  const track=bubble.closest('.bottom-nav-track');
  check(track.querySelectorAll('[data-glass-highlight]').length===1 && bubble.closest('a').getAttribute('href')==='#home','one highlight on the final link');
  check(track.querySelectorAll('canvas').length<=1,'duplicate lenses');
  await wait(()=>!track.hasAttribute('data-glass-moving'),'lens did not settle');
  check(bubble.getAnimations().length<=1,'animation retained across transitions');
  // Reproduce the gap between arriving and the renderer stopping, even without WebGL.
  const lens=track.querySelector('canvas');
  if(lens){
   const resting=()=>[getComputedStyle(bubble).opacity,getComputedStyle(bubble).background,bubble.getBoundingClientRect().width,bubble.getBoundingClientRect().height].join('|');
   const final=resting();
   try{
    delete track.dataset.arrived;
    track.dataset.glassMoving='';
    track.dataset.glassTraveling='';
    check(getComputedStyle(lens).opacity==='1' && getComputedStyle(bubble).opacity==='0','lens visible during travel');
    delete track.dataset.glassTraveling;
    check(getComputedStyle(lens).opacity==='0' && getComputedStyle(bubble).opacity==='1' && resting()===final,'static pill at arrival');
    await Promise.resolve();
    track.dataset.glassTraveling='';
    check(getComputedStyle(lens).opacity==='0' && resting()===final,'no second lens when the spring overshoots');
   }finally{
    delete track.dataset.glassTraveling;
    delete track.dataset.glassMoving;
   }
  }
 });
 // Actual Savings page, no backend writes. Simulate keyboard viewport events,
 // not a real OS keyboard; document focus is provided by real DOM elements.
 await scenario('keyboard blur and viewport reset',async()=>{
  const response=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
  window.fetch=async url=>{if(url==='/api/finance/summary')return response({summary:{currency:'MYR',balanceSen:null,targetSen:null,revision:0,state:'unconfigured',progressTenths:null,fillTenths:null,remainingSen:null,surplusSen:null,verifiedAt:2000000000}});if(url==='/api/finance/manage')return response({accounts:[],changes:[],openings:[],contributions:[]});throw Error('unexpected request '+url)};
  localStorage.setItem('romantika.finance.hidden','false');
  let height=window.innerHeight;
  const viewport=new EventTarget();Object.defineProperty(viewport,'height',{get:()=>height});
  Object.defineProperty(window,'visualViewport',{configurable:true,value:viewport});
  flushSync(()=>root.render(<ContributionSession><SavingsPage locale="en"/></ContributionSession>));
  await wait(()=>[...host.querySelectorAll('button')].some(x=>x.textContent==='Begin our savings plan'),'setup');
  [...host.querySelectorAll('button')].find(x=>x.textContent==='Begin our savings plan').click();
  await wait(()=>el('wizard-target'),'target input');
  const input=el('wizard-target');input.focus();height=window.innerHeight-280;viewport.dispatchEvent(new Event('resize'));check(document.documentElement.classList.contains('finance-keyboard'),'keyboard not detected');
  const events=[];const trace=e=>events.push(e.type+':'+(e.target.id||e.target.tagName)+':'+(document.activeElement?.id||document.activeElement?.tagName));
  document.addEventListener('blur',trace,true);document.addEventListener('focusout',trace,true);
  check(document.hasFocus(),'test browser document is not focused');
  check(document.activeElement===input,'input never acquired focus');
  input.blur();
  await wait(()=>document.activeElement!==input,'input never lost focus');
  try{await wait(()=>!document.documentElement.classList.contains('finance-keyboard'),'keyboard flag stuck after blur');}catch(e){throw Error(e.message+'; focus='+document.activeElement?.tagName+'; events='+events.join(',')+'; document focused='+document.hasFocus());}
  document.removeEventListener('blur',trace,true);document.removeEventListener('focusout',trace,true);
  input.focus();viewport.dispatchEvent(new Event('resize'));check(document.documentElement.classList.contains('finance-keyboard'),'keyboard reentry');
  height=window.innerHeight;viewport.dispatchEvent(new Event('resize'));check(!document.documentElement.classList.contains('finance-keyboard'),'resize recovery');
  flushSync(()=>root.render(null));check(!document.documentElement.classList.contains('finance-keyboard'),'unmount cleanup');
 });
 result.textContent=errors.length?errors.join(' | '):'C3_PASS';
}
run().catch(e=>{result.textContent='ERROR: '+e.message;});
