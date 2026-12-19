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
const balance=167000,summary={currency:'MYR',balanceSen:balance,targetSen:null,revision:0,state:'no_target',progressTenths:null,fillTenths:null,remainingSen:null,surplusSen:null,verifiedAt:2000000000,contributions:{youSen:balance,partnerSen:0,combinedSen:balance,unallocatedSen:0,partnerState:'connected'}};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts={})=>{
 if(opts.method&&opts.method!=='GET'){writes++;throw Error('unexpected write');}
 if(url==='/api/profile'){
  profileReads++;const snapshot={authenticated:true,profile:{...profile},workspace:{...workspace},canCreateWorkspace:true};
  const pending=hold;hold=null;if(pending)await pending.promise;
  return fail?response({error:'unavailable'},503):response(snapshot);
 }
 if(url==='/api/finance/summary'){financeReads++;return deny?response({error:'not_permitted'},403):response({summary});}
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
window.audit={
 ready,counts:()=>[profileReads,financeReads,writes],
 async chronology(){
  await refresh({anniversary:'2026-12-10',weddingDate:'2026-12-09'});
  const result=[state(),wedding(),date()??null];
  await refresh({anniversary:'2024-02-14',weddingDate:'2027-06-19'});
  return result;
 },
 async sync(){
  const original='2027-06-19';
  await refresh({anniversary:'2024-02-14',weddingDate:original});
  let release;hold={promise:new Promise(r=>release=r)};
  workspace={...workspace,weddingDate:'2027-06-20'};
  const before=profileReads;document.dispatchEvent(new Event('visibilitychange'));
  await wait(()=>profileReads>before,'old request started');
  workspace={...workspace,weddingDate:'2027-06-21'};
  window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
  await wait(()=>date()==='2027-06-21','new verified snapshot');
  release();await pause(100);
  check(date()==='2027-06-21'&&q('[data-milestone="wedding"] time').dateTime===date(),'older request overwrote snapshot');
  await wait(ready,'finance ready after restore');
  fail=true;document.dispatchEvent(new Event('visibilitychange'));
  await wait(()=>!q('.home-page')&&q('#secure-recovery-title'),'unverified data retained');
  check(!document.body.textContent.includes('Synthetic Owner')&&!document.body.textContent.includes('1,670.00'),'private content remained');
  fail=false;q('.secure-recovery .login-submit').click();await wait(ready,'recovery');
  check(date()==='2027-06-21','recovery stale date');
  await refresh({weddingDate:original});
  return true;
 },
 async privacy(){
  const old=[profileReads,financeReads],milestone=q('.home-milestones').textContent,card=q('.home-countdown');
  q('.finance-fund .finance-icon').click();await wait(()=>!q('.duet-record,.duet-history,.duet-stats')&&q('.duet-private-pair'),'mask');
  check(!q('.home-page').textContent.includes('1,670.00'),'money remains visible');
  check(q('.home-milestones').textContent===milestone&&q('.home-countdown')===card,'dates changed on privacy toggle');
  check(JSON.stringify(old)===JSON.stringify([profileReads,financeReads]),'privacy triggered API reads');
  q('.finance-fund .finance-icon').click();await wait(ready,'unmask');
  deny=true;document.dispatchEvent(new Event('visibilitychange'));
  await wait(()=>!q('.home-contributions')&&!q('.finance-stable-number')&&q('.home-countdown'),'denied finance retained');
  deny=false;document.dispatchEvent(new Event('visibilitychange'));await wait(ready,'finance recovery');
  return true;
 },
 async locale(lang){await refresh({},lang);await wait(ready,'ready');},
 async prepareFocus(theme,scale){
  q('.contribution-info[aria-expanded="true"]')?.click();
  document.documentElement.dataset.theme=theme;document.documentElement.style.fontSize=scale*16+'px';
  document.getElementById('section-title').focus({preventScroll:true});window.scrollTo(0,0);await pause(80);
  return true;
 },
 focus(){
  const el=document.activeElement,r=el.getBoundingClientRect(),header=q('.app-header').getBoundingClientRect(),dock=q('.bottom-nav'),d=dock?.getBoundingClientRect();
  const visibleDock=d&&d.width>0&&d.height>0;
  const top=header.bottom,bottom=visibleDock?d.top:innerHeight;
  const inside=!!el.closest('.home-page');
  const hit=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
  return {inside,label:el.getAttribute('aria-label')||el.textContent.trim().slice(0,100),focusVisible:el.matches(':focus-visible'),top:r.top,bottom:r.bottom,limitTop:top,limitBottom:bottom,hit:!!hit&&(hit===el||el.contains(hit)),whole:r.top>=top-1&&r.bottom<=bottom+1,overflow:document.documentElement.scrollWidth>document.documentElement.clientWidth+1};
 }
};
createRoot(document.getElementById('root')).render(<App/>);
