import React from 'react';
import {createRoot} from 'react-dom/client';
import {SavingsPage} from '../../../src/features/finance/SavingsPage';
import {HomePage} from '../../../src/features/home/HomePage';
import {ContributionSession} from '../../../src/features/finance/ContributionSession';
import '../../../src/styles/base.css';
const key=n=>n.toString(16).padStart(64,'0'),accountId=key(1),now=2000000000;
let balance=167000,reads=0,summaryGate,manageGate,fail=false;
const gate=()=>{let release;const promise=new Promise(r=>release=r);return {promise,release}};
summaryGate=gate();manageGate=gate();
const summary=()=>({currency:'MYR',balanceSen:balance,targetSen:null,revision:0,state:'no_target',progressTenths:null,fillTenths:null,remainingSen:null,surplusSen:null,verifiedAt:now+reads,contributions:{youSen:balance,partnerSen:0,combinedSen:balance,unallocatedSen:0,partnerState:'connected'}});
const response=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
window.fetch=async url=>{
 if(url==='/api/finance/summary'){reads++;await summaryGate.promise;if(fail)return new Response(JSON.stringify({error:'not_permitted'}),{status:403});return response({summary:summary()});}
 if(url==='/api/finance/manage'){await manageGate.promise;return response({accounts:[{id:accountId,label:'Wedding Savings',archived:0,revision:0,balanceSen:balance,openingOnly:0,createdAt:now}],changes:[],openings:[],contributions:[]});}
 throw Error('unexpected request '+url);
};
localStorage.setItem('romantika.finance.hidden','false');
const host=document.getElementById('host'),result=document.getElementById('result');host.style.width='380px';
const root=createRoot(host),reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const render=page=>root.render(<ContributionSession>{page==='home'?<HomePage profile={{displayName:'Synthetic',locale:'en'}} workspace={{role:'owner',partnerName:'Partner'}}/>:<SavingsPage locale="en"/>}</ContributionSession>);
const pause=()=>new Promise(r=>setTimeout(r,25));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<100;i++){const value=fn();if(value)return value;await pause();}throw Error(msg);}
function verify(el){
 const style=getComputedStyle(el);check(el.classList.contains('content-reveal'),'reveal missing');
 if(reduce){check(style.animationName==='none','reduced motion ignored');return null;}
 check(style.animationName==='content-arrive','animation absent');const a=el.getAnimations().find(a=>a.animationName==='content-arrive');check(a,'animation not started');const frames=a.effect.getKeyframes();check(Number(frames[0].opacity)<1&&Number(frames.at(-1).opacity)===1,'wrong opacity');check(a.effect.getTiming().duration<=340,'excessive duration');return a;
}
function checkSkeleton(el){
 check(!!el,'skeleton missing');check(el.getAttribute('role')==='status'&&!!el.getAttribute('aria-label'),'accessible loading status missing');
 check(!el.querySelector('button,input,a,[role="progressbar"]'),'interactive skeleton');check(!el.textContent.match(/[0-9]/),'financial value in skeleton');
 const block=el.querySelector('.skeleton-block'),style=getComputedStyle(block,'::after');
 check(block.getAttribute('aria-hidden')==='true','decorative shape exposed');
 check(reduce?style.animationName==='none':style.animationName==='skeleton-sweep','shimmer motion incorrect');
 check(getComputedStyle(el).animationName==='none','skeleton animates as ready content');
}
async function run(){
 render('savings');await wait(()=>reads>0,'summary request missing');
 check(!host.querySelector('.savings-balance-card:not([data-skeleton])'),'unverified card shown');checkSkeleton(host.querySelector('.savings-balance-card[data-skeleton]'));checkSkeleton(host.querySelector('.savings-overview-skeleton'));const skeletonHeight=host.querySelector('.savings-balance-card').offsetHeight;check(!host.querySelector('.content-reveal'),'loading animates as verified');
 summaryGate.release();
 const card=await wait(()=>host.querySelector('.savings-balance-card:not([data-skeleton])'),'card missing');check(Math.abs(card.offsetHeight-skeletonHeight)<=24,'skeleton card height mismatch');const animation=verify(card);const action=await wait(()=>host.querySelector('.finance-simple-actions'),'action missing');verify(action);
 check(!host.querySelector('.finance-management'),'unverified history shown');checkSkeleton(host.querySelector('.activity-skeleton'));manageGate.release();const management=await wait(()=>host.querySelector('.finance-management'),'history missing');const managementAnimation=verify(management);
 check(!host.querySelector('[data-skeleton]'),'skeleton retained after load');summaryGate=gate();balance=168000;card.querySelector('[aria-label="Refresh savings"]').click();await pause();check(!host.querySelector('[data-skeleton]'),'refresh hides existing data');summaryGate.release();await wait(()=>card.textContent.includes('1,680.00'),'refresh missing');
 check(card===host.querySelector('.savings-balance-card'),'card remounted during refresh');
 if(!reduce){check(card.getAnimations().includes(animation),'card animation restarted');check(management.getAnimations().includes(managementAnimation),'history animation restarted');}
 card.querySelector('[aria-label="Hide financial information"]').click();await wait(()=>!card.textContent.includes('1,680.00'),'privacy did not mask');
 check(!host.querySelector('.finance-management'),'sensitive history retained');
 if(!reduce)check(card.getAnimations().includes(animation),'privacy restarted balance animation');
 card.querySelector('[aria-label="Show financial information"]').click();await wait(()=>card.textContent.includes('1,680.00'),'reveal missing');
 summaryGate=gate();const prev=reads;render('home');await wait(()=>reads>prev,'home request missing');
 check(!host.querySelector('.home-contributions'),'unverified contributions shown');checkSkeleton(host.querySelector('.finance-fund[data-skeleton]'));checkSkeleton(host.querySelector('.contributions-skeleton'));const homeHeight=host.querySelector('.finance-fund').offsetHeight;
 summaryGate.release();const fund=await wait(()=>host.querySelector('.home-page .finance-fund.content-reveal'),'home fund missing');check(Math.abs(fund.offsetHeight-homeHeight)<=24,'home skeleton height mismatch');const pair=await wait(()=>host.querySelector('.home-contributions'),'contribution section missing');
 for(const region of [fund,pair])check(getComputedStyle(region).animationName==='none'&&!region.getAnimations().length,'Home replayed a separate section arrival');
 check(!host.querySelector('[data-skeleton]'),'home skeleton retained');
 summaryGate=gate();const before=reads;fail=true;render('savings');await wait(()=>reads>before,'denial request missing');checkSkeleton(host.querySelector('.finance-fund[data-skeleton]'));summaryGate.release();
 await wait(()=>host.textContent.includes('Savings access unavailable.'),'denial status missing');check(!host.querySelector('[data-skeleton]'),'denied skeleton retained');check(!host.textContent.includes('1,680.00'),'denied amount leaked');
 result.textContent='INTERACTION_PASS';
}
run().catch(e=>{result.textContent='FAIL: '+e.message;});
