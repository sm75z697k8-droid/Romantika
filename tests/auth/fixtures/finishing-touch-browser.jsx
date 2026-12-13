import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../src/app/App';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
const NativeDate=Date;
let clock=NativeDate.parse('2026-12-11T15:59:59Z');
window.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[clock]));}};
let profile={displayName:'Synthetic Owner With A Very Long Display Name',locale:'en',completedChapters:3};
let workspace={anniversary:'2024-02-14',weddingDate:'2027-06-19',role:'owner',partnerName:'Synthetic Companion With A Long Name'};
let profileReads=0,financeReads=0,writes=0,hold=null,fail=false,deny=false;
const balance=167000;let financeHold=null,financeFail=false;let summary={currency:'MYR',balanceSen:balance,targetSen:null,revision:0,state:'no_target',progressTenths:null,fillTenths:null,remainingSen:null,surplusSen:null,verifiedAt:2000000000,contributions:{youSen:balance,partnerSen:0,combinedSen:balance,unallocatedSen:0,partnerState:'connected'}};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts={})=>{
 if(opts.method&&opts.method!=='GET'){writes++;throw Error('unexpected write');}
 if(url==='/api/profile'){
  profileReads++;const snapshot={authenticated:true,profile:{...profile},workspace:{...workspace},canCreateWorkspace:true};
  const pending=hold;hold=null;if(pending)await pending.promise;
  return fail?response({error:'unavailable'},503):response(snapshot);
 }
 if(url==='/api/finance/summary'){financeReads++;const snapshot=structuredClone(summary),pending=financeHold;financeHold=null;if(pending)await pending.promise;return deny?response({error:'not_permitted'},403):financeFail?response({error:'unavailable'},503):response({summary:snapshot});}
 if(url==='/api/notifications')return response({error:'notifications_not_enabled'},503);
 if(url==='/api/invitation')return response({invitation:null,serverTime:Math.floor(NativeDate.now()/1000)});
 throw Error('unexpected request '+url);
};
localStorage.setItem('romantika.finance.hidden','false');
const pause=ms=>new Promise(r=>setTimeout(r,ms??25));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<160;i++){if(fn())return;await pause();}throw Error(msg);}
const q=s=>document.querySelector(s);
const ready=()=>!!q('.home-page .duet-record:not(:disabled)');
const state=()=>q('.home-countdown')?.dataset.state;
const wedding=()=>q('[data-milestone="wedding"]')?.dataset.state;
const begin=()=>q('[data-milestone="anniversary"]')?.dataset.state;
const date=()=>q('.home-countdown time')?.dateTime;
async function refresh(fields={},locale=profile.locale){
 workspace={...workspace,...fields};profile={...profile,locale};
 const before=profileReads;document.dispatchEvent(new Event('visibilitychange'));
 await wait(()=>profileReads>before&&document.documentElement.lang===locale,'refresh');
 await pause(60);
}

const all=s=>[...document.querySelectorAll(s)];
const rect=el=>{const r=el.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(x=>Math.round(x*100)/100);};
const geometry=()=>all('.home-page>header,.home-page>.home-milestones,.home-page>.home-countdown,.home-page>.finance-fund').map(rect);
const record=()=>q('.duet-record');
const fund=()=>q('.home-page>.finance-fund');
const trigger=()=>document.dispatchEvent(new Event('visibilitychange'));
const mask=async hidden=>{
 const before=geometry(),reads=[profileReads,financeReads];
 q('.finance-fund .finance-icon').click();
 await wait(()=>q('.finance-fund .finance-icon')?.getAttribute('aria-pressed')===String(hidden),'privacy toggle');
 await pause(40);
 check(JSON.stringify(before)===JSON.stringify(geometry()),'privacy geometry');
 check(JSON.stringify(reads)===JSON.stringify([profileReads,financeReads]),'privacy initiated network read');
 if(hidden){check(!q('.home-page').textContent.includes('1,670.00')&&!q('.home-page').textContent.includes('30,000.00')&&!q('.home-page').textContent.includes('28,330.00')&&!q('[role="progressbar"]')&&!record()&&!q('.duet-history,.duet-stats'),'masked details');}
};
window.r4={ready,async run(){
 const failures=[],metrics=[];let scenarios=0;
 for(const locale of ['en','ms'])for(const theme of ['light','dark']){
  try{
   document.documentElement.dataset.theme=theme;
   profile={...profile,locale};summary={...summary,targetSen:null,state:'no_target',progressTenths:null,fillTenths:null,remainingSen:null,surplusSen:null};
   trigger();await wait(()=>ready()&&document.documentElement.lang===locale&&q('.duet-goal-note'),'compact initial');
   const dateText=q('.home-milestones').textContent,originalFund=fund(),originalCountdown=q('.home-countdown'),before=geometry();
   let release;financeHold={promise:new Promise(r=>release=r)};const oldReads=financeReads;
   trigger();await wait(()=>financeReads>oldReads&&record()?.disabled,'delayed refresh');
   check(fund()===originalFund&&q('.home-countdown')===originalCountdown&&!q('.home-page [data-skeleton]'),'refresh replaced verified content');
   await mask(true);
   summary={...summary,targetSen:3000000,state:'in_progress',progressTenths:'56',fillTenths:56,remainingSen:2833000,surplusSen:0};
   window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
   await wait(()=>q('.finance-freshness')?.textContent.includes(locale==='en'?'Verified':'Disahkan'),'configured snapshot');release();await pause(100);
   check(q('.duet-goal-note')&&!record()&&!q('[role="progressbar"]'),'older snapshot or mask overwritten');
   check(q('.home-milestones').textContent===dateText,'finance changed dates');
   await mask(false);await wait(ready,'configured ready');
   check(q('.duet-stats').textContent.includes('30,000.00')&&q('[role="progressbar"]')?.getAttribute('aria-valuenow')==='5.6','verified configured values');
   financeFail=true;trigger();await wait(()=>!record()&&fund().querySelector('button.duet-cta'),'stale retry');
   check(!q('.home-page [data-skeleton]'),'stale replaced with skeleton');
   financeFail=false;fund().querySelector('button.duet-cta').click();await wait(ready,'recovered');
   deny=true;trigger();await wait(()=>!q('.home-contributions')&&!q('.finance-stable-number'),'denial removes finance');
   deny=false;trigger();await wait(ready,'denial recovery');
   check(q('.home-milestones').textContent===dateText,'recovery changed dates');
   check(!q('.notification-bell'),'notification present');
   metrics.push({locale,theme,compactFundHeight:before[3]?.[3],configuredFundHeight:rect(fund())[3]});
   scenarios++;
  }catch(e){failures.push(locale+'/'+theme+': '+e.message);break;}
 }
 return {scenarios,writes,failures,metrics};
}};
createRoot(document.getElementById('root')).render(<App/>);
