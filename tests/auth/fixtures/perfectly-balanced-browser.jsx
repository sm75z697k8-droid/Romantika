import React from 'react';
import {createRoot} from 'react-dom/client';
import {SavingsPage} from '../../../src/features/finance/SavingsPage';
import {ContributionSession} from '../../../src/features/finance/ContributionSession';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
const root=createRoot(document.getElementById('root')),now=2000000000,id='1'.padStart(64,'0'),archive='2'.padStart(64,'0');
let balance=167000,summaryReads=0,manageReads=0,writes=0,deny=false,fail=false,summaryHold=null,manageHold=null,label='Synthetic account';
const gate=()=>{let release;const promise=new Promise(r=>release=r);return {promise,release}};
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
const summary=()=>({currency:'MYR',balanceSen:balance,targetSen:3000000,revision:1,state:'in_progress',progressTenths:String(Math.round(balance/3000)),fillTenths:Math.round(balance/3000),remainingSen:3000000-balance,surplusSen:0,verifiedAt:now+summaryReads,contributions:{youSen:balance,partnerSen:0,combinedSen:balance,unallocatedSen:0,partnerState:'connected'}});
window.fetch=async(url,opts={})=>{
 if(opts.method&&opts.method!=='GET'){writes++;throw Error('unexpected write');}
 if(url==='/api/finance/summary'){summaryReads++;const snap=summary(),pending=summaryHold;summaryHold=null;if(pending)await pending.promise;return deny?response({error:'not_permitted'},403):fail?response({error:'unavailable'},503):response({summary:snap});}
 if(url==='/api/finance/manage'){manageReads++;const snap={accounts:[{id,label,archived:0,revision:0,balanceSen:balance,openingOnly:0,createdAt:now},{id:archive,label:'Synthetic archived',archived:1,revision:1,balanceSen:0,openingOnly:1,createdAt:now}],changes:[],openings:[{id:'opening',accountId:id,amountSen:balance,createdAt:now,actor:'you'}],contributions:[]};const pending=manageHold;manageHold=null;if(pending)await pending.promise;return response(snap);}
 if(url==='/api/finance/contributions')return response({accounts:[{id,label,balanceSen:balance}],activity:[]});
 throw Error('unexpected request '+url);
};
localStorage.setItem('romantika.finance.hidden','false');
const q=s=>document.querySelector(s),pause=ms=>new Promise(r=>setTimeout(r,ms??25));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<160;i++){if(fn())return;await pause();}throw Error(msg);}
const render=(locale,key)=>root.render(<ContributionSession key={key}><SavingsPage locale={locale}/></ContributionSession>);
const refresh=()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}));
const card=()=>q('.savings-balance-card:not([data-skeleton])'),eye=()=>card()?.querySelector('[aria-pressed]'),record=()=>q('.finance-record-action');
const ready=()=>!!q('.finance-management')&&!record()?.disabled;
const protectedDOM=()=>!q('.finance-management,.savings-goal-panel,.finance-history,.finance-account-row,.finance-record-action,[role="progressbar"]')&&!document.body.textContent.includes('Synthetic archived')&&!document.body.textContent.includes('30,000.00');
const checkSkeleton=el=>{check(el?.getAttribute('role')==='status'&&!!el.getAttribute('aria-label'),'loading status');check(!el.querySelector('button,input,a,[role="progressbar"]')&&!el.textContent.trim(),'fake loading content');};
window.s4={ready:()=>true,async run(){
 const failures=[],metrics=[];let scenarios=0;
 for(const locale of ['en','ms'])for(const theme of ['light','dark']){
  try{
   document.documentElement.dataset.theme=theme;balance=167000;label='Synthetic account';deny=false;fail=false;
   const first=gate(),second=gate();summaryHold=first;manageHold=second;const read=summaryReads;
   render(locale,locale+theme);await wait(()=>summaryReads>read&&q('.savings-overview-skeleton'),'initial loading');
   for(const el of document.querySelectorAll('[data-skeleton]'))checkSkeleton(el);
   check(!q('.finance-management'),'premature account data');first.release();
   await wait(()=>card()&&q('.treasury-placeholder')&&q('.savings-goal-panel'),'management loading');
   const loadingHeight=q('.treasury-placeholder').getBoundingClientRect().height;second.release();
   await wait(ready,'ready');check(!q('[data-skeleton]'),'loading retained');const panelHeight=q('.treasury-panel').getBoundingClientRect().height;
   q('[aria-controls="finance-manage-panel"]').click();await wait(()=>q('[data-account-focus="'+id+'"]'),'accounts open');
   const old=gate();manageHold=old;const mr=manageReads;refresh();await wait(()=>manageReads>mr,'delayed management');
   balance=168000;label='New verified account';const newer=manageReads;refresh();
   await wait(()=>manageReads>newer&&q('[data-account-focus="'+id+'"]')?.textContent.includes('New verified account'),'new management snapshot');old.release();await pause(100);
   check(q('[data-account-focus="'+id+'"]')?.textContent.includes('New verified account'),'older management snapshot won');
   check(card().textContent.includes('1,680.00'),'summary not synchronized');
   const hold=gate();summaryHold=hold;const sr=summaryReads;refresh();await wait(()=>summaryReads>sr&&record()?.disabled,'stale controls');check(!q('[data-skeleton]'),'refresh replaced verified content');
   const h=card().getBoundingClientRect().height,groupHeight=q('.duet-savings-group').getBoundingClientRect().height;eye().click();await wait(()=>eye()?.getAttribute('aria-pressed')==='true'&&protectedDOM(),'privacy');check(card().getBoundingClientRect().height===h&&q('.duet-savings-group').getBoundingClientRect().height===groupHeight,'privacy geometry');hold.release();await pause(80);check(protectedDOM(),'late response exposed data');
   eye().click();await wait(ready,'reveal recovery');check(!q('.savings-privacy-panel'),'hidden panel retained');
   fail=true;refresh();await wait(()=>record()?.disabled&&card()?.querySelector('.savings-balance-tools button:last-child:not(:disabled)'),'stale status');check(!q('[data-skeleton]'),'stale skeleton');fail=false;card().querySelector('.savings-balance-tools button:last-child').click();await wait(ready,'retry');
   deny=true;refresh();await wait(()=>!card()&&protectedDOM(),'denied data retained');deny=false;refresh();await wait(ready,'denial recovery');
   check(!q('.notification-bell'),'notification exposed');metrics.push({locale,theme,loadingHeight,panelHeight});scenarios++;
  }catch(e){failures.push(locale+'/'+theme+': '+e.message);return {scenarios,writes,failures,metrics};}
 }
 return {scenarios,writes,failures,metrics};
}};
