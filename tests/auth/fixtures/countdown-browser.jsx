import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../src/app/App';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';

// Synthetic, deterministic civil date while preserving real timer/Date.now behavior.
const NativeDate=Date;
let clock=NativeDate.parse('2026-12-11T15:59:59.000Z');
window.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[clock]));}};
let profile={displayName:'Synthetic Owner',locale:'en',completedChapters:3};
let workspace={anniversary:'2024-02-14',weddingDate:'2026-12-12',role:'owner',partnerName:'Synthetic Companion'};
let reads=0,patches=0,unavailable=false;
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts={})=>{
 if(url==='/api/profile'&&(!opts.method||opts.method==='GET')){reads++;return unavailable?response({error:'unavailable'},503):response({authenticated:true,profile,workspace,canCreateWorkspace:workspace.role==='owner'});}
 if(url==='/api/workspace'&&opts.method==='PATCH'){
  const body=JSON.parse(opts.body);check(Object.keys(body).sort().join(',')==='dates,expected','unexpected fields');
  if(body.expected.weddingDate!==workspace.weddingDate||body.expected.anniversary!==workspace.anniversary)return response({error:'milestones_changed',workspace},409);
  patches++;workspace={...workspace,...body.dates};return response({workspace:{role:workspace.role,...body.dates}});
 }
 if(url==='/api/finance/summary')return response({error:'finance_not_enabled'},503);
 if(url==='/api/notifications')return response({error:'notifications_not_enabled'},503);
 if(url==='/api/invitation')return response({invitation:null,serverTime:Math.floor(NativeDate.now()/1000)});
 throw Error('unexpected request '+url);
};
const result=window.parent.document.getElementById('result');
window.addEventListener('error',e=>{result.textContent='ERROR: '+e.message;});
window.addEventListener('unhandledrejection',e=>{result.textContent='ERROR: '+String(e.reason);});
createRoot(document.getElementById('root')).render(<App/>);
const pause=()=>new Promise(r=>setTimeout(r,35));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<150;i++){const v=fn();if(v)return v;await pause();}throw Error(msg);}
const card=()=>document.querySelector('.home-countdown');
const action=()=>document.getElementById('home-countdown-dates');
const visible=el=>el?.getClientRects().length>0;
const nav=()=>[...document.querySelectorAll('.bottom-nav,.desktop-sidebar-nav')].find(visible);
async function home(){
 nav().querySelector('a[href="#home"]').click();
 await wait(()=>card(),'home return');
}
async function update(expected,fields={},locale=profile.locale){
 workspace={...workspace,...fields};profile={...profile,locale};
 const before=reads;document.dispatchEvent(new Event('visibilitychange'));
 await wait(()=>reads>before&&card()?.dataset.state===expected&&document.documentElement.lang===locale,'refresh '+expected+' '+locale);
 await pause();
}
function measure(width,locale,theme,scale,kind){
 const c=card(),r=c.getBoundingClientRect(),a=action().getBoundingClientRect();
 const context=[width,locale,theme,scale,kind].join('/');
 check(r.width>0&&r.width<=560.5,'card width '+context);
 check(a.width>=44&&a.height>=44,'touch target '+context);
 check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'page overflow '+context);
 check(c.scrollWidth<=c.clientWidth+1,'card overflow '+context);
 for(const node of c.querySelectorAll('time,.home-countdown-number,.home-countdown-message,.duet-date')){
  const b=node.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(node);
  const t=range.getBoundingClientRect();
  check(t.left>=r.left-1&&t.right<=r.right+1&&t.top>=r.top-1&&t.bottom<=r.bottom+1,'clipped content '+node.className+' '+context);
  check(b.left>=r.left-1&&b.right<=r.right+1,'overflow section '+context);
 }
 check(getComputedStyle(c).animationName==='none','reduced motion '+context);
}
async function run(){
 await wait(()=>card()?.dataset.state==='future','initial countdown');
 check(card().querySelector('.home-countdown-number strong').textContent==='1','initial days');
 check(card().textContent.includes('day to go')&&!card().textContent.includes('days to go'),'singular');
 check(card().querySelector('time').dateTime==='2026-12-12','semantic civil date');
 check(action().getAttribute('href')==='#more','existing destination');
 const fund=document.querySelector('.finance-fund');check(fund&&card().nextElementSibling===fund,'approved order');
 clock=NativeDate.parse('2026-12-11T16:00:00Z');
 // Existing clock refreshes at page restoration; pure unit tests cover exact boundary.
 window.dispatchEvent(new Event('pageshow'));
 await wait(()=>card()?.dataset.state==='today','Malaysia midnight on foreground clock');
 check(!card().querySelector('.home-countdown-number'),'today is not a negative countdown');
 window.dispatchEvent(new Event('pageshow'));
 await update('past',{weddingDate:'2026-12-11'});
 check(card().textContent.includes('planned wedding date has passed'),'past wording');
 await update('unset',{weddingDate:null});
 check(!card().querySelector('time')&&action().textContent.trim()==='Set our wedding date'&&card().dataset.state==='unset','unset');
 await update('unavailable',{weddingDate:'2027-02-29'});
 check(!card().querySelector('time')&&card().textContent.includes('Date unavailable.'),'invalid normalized date');
 await update('future',{weddingDate:'9999-12-31'});
 const full=card().querySelector('.home-countdown-number strong').textContent;check(full.length>7,'extreme duration missing');
 // Measure all five states, languages, themes and selected root text scales.
 for(const locale of ['en','ms'])for(const [kind,date] of [['future','9999-12-31'],['today','2026-12-12'],['past','2026-12-11'],['unset',null],['unavailable','2027-02-29']]){
  await update(kind,{weddingDate:date},locale);
  check(action().textContent.trim()===(kind==='unset'?(locale==='ms'?'Tetapkan tarikh perkahwinan':'Set our wedding date'):(locale==='ms'?'Urus tarikh kita':'Manage our dates')),'localized action');
  for(const width of [320,375,390,430,768,1024,1440]){
   frameElement.style.width=width+'px';await pause();
   check(window.innerWidth===width,'wrong viewport');
   for(const theme of ['light','dark'])for(const scale of [1,2]){
    document.documentElement.dataset.theme=theme;document.documentElement.style.fontSize=(16*scale)+'px';measure(width,locale,theme,scale,kind);
   }
   document.documentElement.style.fontSize='';
  }
 }
 frameElement.style.width='390px';document.documentElement.style.fontSize='';await update('future',{weddingDate:'2027-06-19'},'en');
 action().focus();action().click();await wait(()=>document.getElementById('more-workspace-edit'),'existing owner edit');
 check(document.activeElement===document.getElementById('section-title'),'C1 route focus');
 document.getElementById('more-workspace-edit').click();const input=await wait(()=>document.getElementById('edit-weddingDate'),'milestone editor');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'2027-06-20');input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
 const save=await wait(()=>document.querySelector('.milestone-form button[type="submit"]:not(:disabled)'),'save ready');save.click();
 await wait(()=>patches===1&&document.getElementById('more-workspace-edit'),'existing save');
 check(document.activeElement===document.getElementById('more-workspace-edit'),'editor focus return');
 await home();check(card().querySelector('time').dateTime==='2027-06-20','saved server date propagated');
 await update('future',{role:'partner'},'ms');
 check(action().textContent.trim()==='Urus tarikh kita'&&!card().textContent.includes('Pemilik mengurus tarikh'),'partner copy');
 action().click();
 const edit=await wait(()=>document.getElementById('more-workspace-edit'),'partner dates');
 check(edit.getAttribute('aria-label')==='Ubah tarikh kita'&&!edit.disabled,'partner edit');
 edit.click();
 const date=await wait(()=>document.getElementById('edit-anniversary'),'partner editor');
 const wedding=document.getElementById('edit-weddingDate');
 const change=(node,value)=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(node,value);
  node.dispatchEvent(new Event('input',{bubbles:true}));node.dispatchEvent(new Event('change',{bubbles:true}));
 };
 const submit=()=>document.querySelector('.milestone-form button[type="submit"]');
 check(!date.disabled&&!wedding.disabled&&submit().disabled,'partner editor controls');
 change(date,'2024-02-29');
 await wait(()=>!submit().disabled,'partner draft');
 // The other member saves a new wedding date while this anniversary draft is open.
 workspace={...workspace,weddingDate:'2027-06-21'};
 submit().click();
 const latest=await wait(()=>document.querySelector('.milestone-conflict button'),'partner conflict');
 check(date.value==='2024-02-29'&&wedding.value==='2027-06-20'&&submit().disabled&&patches===1,'stale draft retained');
 latest.click();
 const load=await wait(()=>document.querySelector('.milestone-dialog[open] .milestone-discard'),'review latest');
 load.click();
 await wait(()=>wedding.value==='2027-06-21'&&date.value==='2024-02-14'&&submit().disabled,'latest loaded');
 change(date,'2024-02-29');
 wedding.closest('.milestone-controls').querySelector('.milestone-clear').click();
 await wait(()=>!submit().disabled&&!wedding.value,'clear wedding date');
 submit().click();
 await wait(()=>patches===2&&document.getElementById('more-workspace-edit'),'partner save');
 check(workspace.anniversary==='2024-02-29'&&workspace.weddingDate===null,'both dates persisted');
 check(document.activeElement===document.getElementById('more-workspace-edit'),'partner return focus');
 check(document.querySelector('.more-milestone-notice')?.textContent.includes('Tarikh berjaya disimpan'),'Malay success');
 await home();check(card().dataset.state==='unset'&&action().textContent.trim()==='Tetapkan tarikh perkahwinan','saved change on Home');
 check(!document.querySelector('.notification-bell'),'disabled notifications exposed');
 unavailable=true;document.dispatchEvent(new Event('visibilitychange'));
 await wait(()=>!card()&&!document.querySelector('.bottom-nav'),'unverified workspace retained');
 result.textContent='C41_PASS';
}
run().catch(e=>{result.textContent='ERROR: '+e.message;});
