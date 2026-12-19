import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../src/app/App';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';

let profile={displayName:'Synthetic Owner',locale:'en',completedChapters:3};
let workspace={anniversary:'2024-02-14',weddingDate:'2027-06-19',role:'owner',partnerName:'Synthetic Companion'};
const accountId='1'.padStart(64,'0'),balance=167000;
let financeMode='ready',reads=0,financeReads=0,contributionReads=0,writes=0;
let hold;const gate=new Promise(r=>hold=r);let loading=true;
const summary=()=>({currency:'MYR',balanceSen:balance,targetSen:null,revision:0,state:'no_target',progressTenths:null,fillTenths:null,remainingSen:null,surplusSen:null,verifiedAt:2000000000,contributions:{youSen:balance,partnerSen:0,combinedSen:balance,unallocatedSen:0,partnerState:'connected'}});
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts={})=>{
 if(opts.method&&opts.method!=='GET'){writes++;throw Error('unexpected mutation '+url);}
 if(url==='/api/profile'){reads++;return response({authenticated:true,profile,workspace,canCreateWorkspace:true});}
 if(url==='/api/finance/summary'){
  financeReads++;if(loading)await gate;
  if(financeMode==='disabled')return response({error:'finance_not_enabled'},503);
  if(financeMode==='denied')return response({error:'not_permitted'},403);
  if(financeMode==='unavailable')return response({error:'unavailable'},503);
  return response({summary:summary()});
 }
 if(url==='/api/finance/contributions'){contributionReads++;return response({accounts:[{id:accountId,label:'Synthetic ASB',balanceSen:balance}],activity:[]});}
 if(url==='/api/finance/manage')return response({accounts:[{id:accountId,label:'Synthetic ASB',archived:0,revision:0,balanceSen:balance,openingOnly:0,createdAt:2000000000}],changes:[],openings:[],contributions:[]});
 if(url==='/api/notifications')return response({error:'notifications_not_enabled'},503);
 if(url==='/api/invitation')return response({invitation:null,serverTime:Math.floor(Date.now()/1000)});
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
const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const page=()=>q('.home-page'),fund=()=>q('.home-page>.finance-fund'),countdown=()=>q('.home-page>.home-countdown'),milestones=()=>q('.home-page>.home-milestones'),contributions=()=>q('.home-page>.home-contributions,.home-page>.contributions-skeleton');
const dialog=()=>q('dialog[open]');
const record=()=>q('.finance-fund .duet-record');
const history=()=>q('.home-contributions .duet-history');
const action=()=>q('.home-countdown a[href="#more"]');
const shown=el=>el?.getClientRects().length>0;
const nav=()=>all('.bottom-nav,.desktop-sidebar-nav').find(shown);
const rect=el=>el.getBoundingClientRect(),near=(a,b,t=1.5)=>Math.abs(a-b)<=t;
const geometry=()=>[fund(),countdown(),milestones()].filter(Boolean).map(x=>{const r=rect(x);return [r.x,r.y,r.width,r.height].map(n=>Math.round(n*100)/100);});
async function route(id,link){
 const target=link||nav()?.querySelector('a[href="#'+id+'"]');check(target,'missing route '+id);target.focus();target.click();
 await wait(()=>nav()?.querySelector('a[href="#'+id+'"]')?.getAttribute('aria-current')==='page','route '+id);
 await wait(()=>document.activeElement===q('#section-title'),'route focus '+id);
}
async function refresh(locale,mode){
 profile={...profile,locale};financeMode=mode;
 const old=reads,oldFinance=financeReads;
 document.dispatchEvent(new Event('visibilitychange'));
 await wait(()=>reads>old&&financeReads>oldFinance&&document.documentElement.lang===locale,'refresh '+locale+'/'+mode);
 await pause();
 if(mode==='ready')await wait(()=>record()&&!record().disabled,'ready controls');
 if(mode==='disabled'||mode==='denied')await wait(()=>!contributions()&&!fund()?.hasAttribute('data-skeleton'),'no contribution section '+mode);
}
function measure(width,scale,theme,locale,mode){
 const p=page(),stage=q('.home-stage'),g=q('.home-greeting'),f=fund(),c=countdown(),m=milestones(),co=contributions();
 const context=[width,scale,theme,locale,mode].join('/');
 check(p&&f&&c&&m,'missing component '+context);
 const available=stage.clientWidth-parseFloat(getComputedStyle(stage).paddingLeft)-parseFloat(getComputedStyle(stage).paddingRight);
 const two=width>=1024&&available>=48*16*scale;
 check(getComputedStyle(p).display===(two?'grid':'flex'),'composition breakpoint '+context+' available '+available);
 const expected=[g,m,c,f,...(co?[co]:[])];
 check(expected.every((x,i)=>p.children[i]===x),'mobile logical DOM order changed '+context);
 for(const el of expected){
  const r=rect(el),pr=rect(p);
  check(r.width>0&&r.left>=pr.left-1&&r.right<=pr.right+1,'card containment '+el.className+' '+context);
  check(el.scrollWidth<=el.clientWidth+1,'card overflow '+el.className+' '+context);
  if(el!==g)check(r.width<=560.5,'card max width '+context);
 }
 check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'page horizontal overflow '+context);
 const fr=rect(f),cr=rect(c),mr=rect(m),gr=rect(g);
 check(gr.bottom<=mr.top+1&&mr.bottom<=cr.top+1,'story overlap '+context);
 if(two){
  check(cr.right<=fr.left-23&&near(fr.top,gr.top),'desktop columns '+context);
  check(near(fr.width,cr.width)&&near(gr.width,fr.width),'desktop column balance '+context);
  check(near(mr.left,cr.left)&&near(mr.width,cr.width),'milestone left column '+context);
  if(co){const rr=rect(co);check(near(rr.left,fr.left)&&near(rr.width,fr.width),'desktop financial column '+context);check(rr.top>=Math.max(fr.bottom,cr.bottom)+19,'desktop row overlap '+context);}
  else check(!q('.home-page .contributions-skeleton'),'empty contribution row reserved space '+context);
 }else{
  for(let i=1;i<expected.length;i++){const a=rect(expected[i-1]),b=rect(expected[i]);check(near(a.left,b.left)&&near(b.top,a.bottom+16),'single column gap/order '+context+' '+expected[i].className);}
 }
 const links=all('.home-page a[href="#more"]');check(links.length===1&&links[0]===action(),'duplicate date action '+context);
 for(const el of all('.home-page a,.home-page button').filter(el=>shown(el)&&!el.closest('dialog'))){const r=rect(el);check(r.width>=44&&r.height>=44,'touch target '+el.textContent+' '+context);}
 for(const el of [c,m])check(getComputedStyle(el).animationName==='none','reduced motion '+context);
 if(mode==='loading'){check(f.hasAttribute('data-skeleton')&&co?.hasAttribute('data-skeleton'),'skeleton composition '+context);check(!f.querySelector('a,button')&&!co.querySelector('a,button'),'interactive skeleton '+context);}
 if(mode==='disabled'||mode==='denied')check(!co,'unavailable contributions rendered '+context);
}
let measurements=0;
async function matrix(locale,mode){
 for(const width of [320,375,390,430,768,1024,1280,1440]){
  frameElement.style.width=width+'px';await pause();check(window.innerWidth===width,'wrong iframe width');
  for(const theme of ['light','dark'])for(const scale of [1,2]){
   document.documentElement.dataset.theme=theme;document.documentElement.style.fontSize=(scale*16)+'px';
   measure(width,scale,theme,locale,mode);measurements++;
  }
  document.documentElement.style.fontSize='';
 }
}
async function toggle(hidden){
 const current=hidden?'Hide financial information':'Show financial information';
 const button=await wait(()=>q('.finance-fund button[aria-label="'+current+'"]'),'privacy control');button.click();
 const next=hidden?'Show financial information':'Hide financial information';
 await wait(()=>q('.finance-fund button[aria-label="'+next+'"]'),'privacy toggle');
 await pause();
}
async function run(){
 await wait(()=>contributions()?.hasAttribute('data-skeleton'),'initial loading skeleton');
 await matrix('en','loading');
 loading=false;hold();await wait(()=>record()&&!record().disabled,'initial ready');
 for(const locale of ['en','ms']){
  await refresh(locale,'ready');await matrix(locale,'ready');
  // Privacy mode uses existing boolean preference and does not change card geometry.
  const button=()=>q('.finance-fund .finance-icon');
  for(const width of [390,1440]){
   frameElement.style.width=width+'px';await pause();
   const before=geometry(),dates=milestones().textContent,oldFund=fund(),oldCountdown=countdown();
   button().click();await wait(()=>!record()&&q('.duet-private-pair'),'masked action');
   check(!history()&&!fund().textContent.includes('1,670.00')&&!contributions().textContent.includes('1,670.00'),'masked data/actions');
   check(milestones().textContent===dates&&fund()===oldFund&&countdown()===oldCountdown,'privacy remounted or altered independent component');
   check(JSON.stringify(geometry())===JSON.stringify(before),'privacy geometry '+locale+'/'+width+': '+JSON.stringify([before,geometry()]));
   button().click();await wait(()=>record()&&!record().disabled,'revealed actions');
  }
  await refresh(locale,'disabled');await matrix(locale,'disabled');
  await refresh(locale,'denied');await matrix(locale,'denied');
 }
 frameElement.style.width='390px';await pause();await refresh('en','ready');
 // Contextual actions are existing real routes/sheets, with no new mutations.
 check(all('.home-page a[href="#savings"]').length===1,'duplicate savings action');
 await route('savings',q('.home-page a[href="#savings"]'));await route('home');await wait(()=>record()&&!record().disabled,'home return from savings');
 await route('more',action());check(q('#more-workspace-edit'),'existing milestone settings');
 await route('home');await wait(()=>record()&&!record().disabled,'home return from dates');
 const rec=record();rec.focus();rec.click();
 await wait(()=>dialog()?.querySelector('#contribution-amount'),'existing record editor');
 check(document.activeElement===q('#contribution-editor-title'),'sheet entry focus');
 dialog().querySelector('button[aria-label="Close"]').click();await wait(()=>!dialog(),'record close');
 check(document.activeElement===rec,'record focus restored');
 const details=q('.contribution-info');
 check(details.getAttribute('aria-expanded')==='false'&&!history().getClientRects().length,'collapsed details exposed history');
 details.click();await wait(()=>details.getAttribute('aria-expanded')==='true'&&history().getClientRects().length,'contribution breakdown');
 check(q('.contribution-totals')?.textContent.includes('Unallocated history'),'missing attribution');
 const hist=history();hist.focus();hist.click();
 await wait(()=>dialog()?.textContent.includes('No contribution activity yet.'),'existing history');
 dialog().querySelector('button[aria-label="Close"]').click();await wait(()=>!dialog(),'history close');
 check(document.activeElement===hist,'history focus restored');
 hist.click();await wait(()=>dialog()?.textContent.includes('No contribution activity yet.'),'history reopen');
 // Existing cross-surface privacy event must synchronously remove sensitive editor.
 window.dispatchEvent(new CustomEvent('romantika-finance-privacy',{detail:true}));
 await wait(()=>!dialog()&&!record(),'privacy sheet removal');
 check(!q('.home-page dialog')&&!history(),'retained sensitive sheet');
 window.dispatchEvent(new CustomEvent('romantika-finance-privacy',{detail:false}));await wait(()=>record()&&!record().disabled,'privacy restore');
 await refresh('en','unavailable');await wait(()=>!record()&&fund()?.querySelector('button.duet-cta'),'stale state actions');
 check(history().disabled,'stale history enabled');
 financeMode='ready';fund().querySelector('button.duet-cta').click();await wait(()=>record()&&!record().disabled,'real retry action');
 check(contributionReads===3,'unexpected contribution read count '+contributionReads);
 check(writes===0,'unexpected production-like mutation');check(!q('.notification-bell'),'disabled notification visible');
 check(measurements===224,'matrix size '+measurements);
 result.textContent='C43_PASS';
}
run().catch(e=>{result.textContent='ERROR: '+e.message;});
