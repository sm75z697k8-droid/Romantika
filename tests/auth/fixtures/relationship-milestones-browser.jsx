import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../src/app/App';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
const NativeDate=Date;
let clock=NativeDate.parse('2026-12-11T15:59:59Z');
window.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[clock]));}};
let profile={displayName:'Synthetic Owner',locale:'en',completedChapters:3};
let workspace={anniversary:'2026-12-10',weddingDate:'2026-12-12',role:'owner',partnerName:'Synthetic Companion'};
let reads=0,patches=0,unavailable=false,finance=false;
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts={})=>{
 if(url==='/api/profile'&&(!opts.method||opts.method==='GET')){reads++;return unavailable?response({error:'unavailable'},503):response({authenticated:true,profile,workspace,canCreateWorkspace:true});}
 if(url==='/api/workspace'&&opts.method==='PATCH'){
  const body=JSON.parse(opts.body);
  if(workspace.role!=='owner'||body.expected.anniversary!==workspace.anniversary||body.expected.weddingDate!==workspace.weddingDate)throw Error('unexpected milestone write');
  patches++;workspace={...workspace,...body.dates};return response({workspace});
 }
 if(url==='/api/finance/summary')return finance?response({summary:{currency:'MYR',balanceSen:167000,targetSen:null,revision:0,state:'no_target',progressTenths:null,fillTenths:null,remainingSen:null,surplusSen:null,verifiedAt:2000000000,contributions:{youSen:167000,partnerSen:0,combinedSen:167000,unallocatedSen:0,partnerState:'connected'}}}):response({error:'finance_not_enabled'},503);
 if(url==='/api/notifications')return response({error:'notifications_not_enabled'},503);
 if(url==='/api/invitation')return response({invitation:null,serverTime:Math.floor(NativeDate.now()/1000)});
 throw Error('unexpected request '+url);
};
localStorage.setItem('romantika.finance.hidden','false');
const result=window.parent.document.getElementById('result');
window.addEventListener('error',e=>{result.textContent='ERROR: '+e.message;});
window.addEventListener('unhandledrejection',e=>{result.textContent='ERROR: '+String(e.reason);});
createRoot(document.getElementById('root')).render(<App/>);
const pause=()=>new Promise(r=>setTimeout(r,35));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<150;i++){const v=fn();if(v)return v;await pause();}throw Error(msg);}
const card=()=>document.querySelector('.home-milestones');
const row=key=>document.querySelector('[data-milestone="'+key+'"]');
const duration=()=>row('anniversary')?.querySelector('.home-milestone-duration');
const action=()=>document.querySelector('.home-countdown a[href="#more"]');
const visible=el=>el?.getClientRects().length>0;
const nav=()=>[...document.querySelectorAll('.bottom-nav,.desktop-sidebar-nav')].find(visible);
async function route(id){nav().querySelector('a[href="#'+id+'"]').click();await wait(()=>nav()?.querySelector('a[href="#'+id+'"]')?.getAttribute('aria-current')==='page','route '+id);}
async function update(fields,locale,start,wedding,connection){
 workspace={...workspace,...fields};profile={...profile,locale};
 const before=reads;document.dispatchEvent(new Event('visibilitychange'));
 await wait(()=>reads>before&&row('anniversary')?.dataset.state===start&&row('wedding')?.dataset.state===wedding&&card()?.dataset.connection===connection&&document.documentElement.lang===locale,'refresh '+[locale,start,wedding,connection].join('/'));
 await pause();
}
function measure(width,locale,theme,scale,name){
 const c=card(),r=c.getBoundingClientRect(),context=[width,locale,theme,scale,name].join('/');
 check(r.width>0&&r.width<=560.5,'card width '+context);
 check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'page overflow '+context);
 check(c.scrollWidth<=c.clientWidth+1,'card overflow '+context);
 check(document.querySelectorAll('.home-page [data-milestone]').length===2&&c.querySelector('h2')&&row('wedding').querySelector('a'),'two unique milestone regions '+context);
 for(const node of c.querySelectorAll('h2,h3,time,p,.home-milestone-footer')){
  const b=node.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(node);const t=range.getBoundingClientRect();
  check(t.left>=r.left-1&&t.right<=r.right+1&&t.top>=r.top-1&&t.bottom<=r.bottom+1,'clipped text '+node.className+' '+context);
  check(b.left>=r.left-1&&b.right<=r.right+1,'overflow element '+context);
 }
 if(action()){const a=action().getBoundingClientRect();check(a.width>=44&&a.height>=44,'touch target '+context);}
 check(getComputedStyle(c).animationName==='none','reduced motion '+context);
}
const cases=[
 {name:'connected',anniversary:'1900-01-01',weddingDate:'9999-12-31',role:'owner',partnerName:'Synthetic Companion',start:'saved',wedding:'future',connection:'connected'},
 {name:'unconnected today',anniversary:'2026-12-12',weddingDate:'2026-12-12',role:'owner',partnerName:null,start:'saved',wedding:'today',connection:'unconnected'},
 {name:'past partner',anniversary:'2026-12-10',weddingDate:'2026-12-11',role:'partner',partnerName:'Synthetic Owner',start:'saved',wedding:'past',connection:'connected'},
 {name:'unset owner',anniversary:null,weddingDate:null,role:'owner',partnerName:null,start:'unset',wedding:'unset',connection:'unconnected'},
 {name:'unset partner',anniversary:null,weddingDate:null,role:'partner',partnerName:'Synthetic Owner',start:'unset',wedding:'unset',connection:'connected'},
 {name:'invalid unknown',anniversary:'2027-02-29',weddingDate:'2027-02-29',role:'owner',partnerName:undefined,start:'unavailable',wedding:'unavailable',connection:'unknown'}
];
async function run(){
 await wait(()=>duration(),'initial milestone');
 check(duration().textContent==='1 day together','singular');
 check(document.querySelectorAll('[data-milestone] time').length===2,'saved dates');
 check(document.querySelector('.home-countdown')&&document.querySelector('.finance-fund'),'approved components');
 clock=NativeDate.parse('2026-12-11T16:00:00Z');window.dispatchEvent(new Event('pageshow'));
 await wait(()=>duration()?.textContent==='2 days together','shared Malaysia clock');
 check(row('wedding').dataset.state==='today','wedding today');
 for(const locale of ['en','ms'])for(const sample of cases){
  const {name,start,wedding,connection,...fields}=sample;
  await update(fields,locale,start,wedding,connection);
  check(card().getAttribute('aria-label')===(locale==='ms'?'Detik penting kita':'Our little milestones'),'localized heading');
  check(!!duration()===(start==='saved'),'missing or false duration');
  check(!!row('anniversary').querySelector('time')===(start==='saved'),'semantic start date');
  check(!!row('wedding').querySelector('time')===['future','today','past'].includes(wedding),'semantic planned date');
  if(name==='unconnected today')check(duration().textContent===(locale==='ms'?'0 hari bersama':'0 days together'),'zero is valid');
  if(name==='past partner')check(row('wedding').textContent.includes(locale==='ms'?'Tarikh sasaran perkahwinan telah berlalu':'planned wedding date has passed'),'past is not a confirmed marriage');
  check(document.querySelectorAll('.home-page a[href="#more"]').length===1,'duplicate milestone action');
  if(name==='unset owner'||name==='unset partner')check(action()?.textContent.trim()===(locale==='ms'?(fields.role==='owner'?'Tetapkan tarikh perkahwinan':'Lihat tarikh kita'):(fields.role==='owner'?'Set our wedding date':'View our dates')),'role action');
  for(const width of [320,375,390,430,768,1024,1440]){
   frameElement.style.width=width+'px';await pause();check(window.innerWidth===width,'wrong viewport');
   for(const theme of ['light','dark'])for(const scale of [1,2]){
    document.documentElement.dataset.theme=theme;document.documentElement.style.fontSize=(16*scale)+'px';measure(width,locale,theme,scale,name);
   }
   document.documentElement.style.fontSize='';
  }
 }
 frameElement.style.width='390px';document.documentElement.style.fontSize='';
 await update({anniversary:null,weddingDate:'2027-06-19',role:'owner',partnerName:null},'en','unset','future','unconnected');
 action().focus();action().click();await wait(()=>document.getElementById('more-workspace-edit'),'existing owner editor');
 check(document.activeElement===document.getElementById('section-title'),'route focus');
 document.getElementById('more-workspace-edit').click();const input=await wait(()=>document.getElementById('edit-anniversary'),'existing anniversary input');
 Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'2026-12-10');input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
 const save=await wait(()=>document.querySelector('.milestone-form button[type="submit"]:not(:disabled)'),'save enabled');save.click();
 await wait(()=>patches===1&&document.getElementById('more-workspace-edit'),'saved');
 check(document.activeElement===document.getElementById('more-workspace-edit'),'return focus');
 await route('home');await wait(()=>duration()?.textContent==='2 days together','saved anniversary reflected');
 await update({anniversary:null,role:'partner',partnerName:'Synthetic Owner'},'ms','unset','future','connected');
 action().click();await wait(()=>document.querySelector('.more-milestones'),'partner settings');check(!document.getElementById('more-workspace-edit'),'partner edit exposed');
 // Remount Home with a synthetic authorized finance summary to exercise real privacy toggle.
 finance=true;workspace={...workspace,anniversary:'2026-12-10',role:'owner'};
 profile={...profile,locale:'en'};
 const before=reads;document.dispatchEvent(new Event('visibilitychange'));await wait(()=>reads>before&&document.documentElement.lang==='en','refresh owner');
 await route('home');await wait(()=>duration()?.textContent==='2 days together'&&document.querySelector('.home-contributions'),'finance and milestones');
 const original=card().textContent;
 const hide=await wait(()=>document.querySelector('[aria-label="Hide financial information"]'),'privacy action');hide.click();
 await wait(()=>document.querySelector('[aria-label="Show financial information"]'),'masked');
 check(card().textContent===original,'finance privacy changed milestones');check(!document.querySelector('.finance-fund').textContent.includes('1,670.00'),'masked amount leaked');
 check(patches===1,'unexpected data write');check(!document.querySelector('.notification-bell'),'disabled notifications visible');
 unavailable=true;document.dispatchEvent(new Event('visibilitychange'));await wait(()=>!card()&&!document.querySelector('.home-countdown'),'workspace dates retained after failure');
 result.textContent='C42_PASS';
}
run().catch(e=>{result.textContent='ERROR: '+e.message;});
