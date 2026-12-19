import React from 'react';
import {createRoot} from 'react-dom/client';
import {SavingsPage} from '../../../src/features/finance/SavingsPage';
import {ContributionSession} from '../../../src/features/finance/ContributionSession';
const key=n=>n.toString(16).padStart(64,'0'),accountId=key(1),archivedId=key(2),now=2000000000;
let configured=false,request=null,createdLabel='Wedding Savings',target=null,revision=0,patches=0;
const totals={youSen:0,partnerSen:0,combinedSen:0,unallocatedSen:0,partnerState:'connected'};
const summary=()=>({currency:'MYR',balanceSen:configured?0:null,targetSen:target,revision,state:configured?(target?'zero':'no_target'):'unconfigured',progressTenths:configured&&target?'0':null,fillTenths:configured&&target?0:null,remainingSen:configured&&target?target:null,surplusSen:configured&&target?0:null,verifiedAt:now,contributions:totals});
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts)=>{
 if(url==='/api/finance/summary'&&opts?.method==='PATCH'){const v=JSON.parse(opts.body);if(v.expectedRevision!==revision)throw Error('stale revision');target=v.targetSen;revision++;patches++;return response({revision});}
 if(url==='/api/finance/summary')return response({summary:summary()});
 if(url==='/api/finance/manage')return response({accounts:configured?[{id:accountId,label:createdLabel,archived:0,revision:0,balanceSen:0,openingOnly:1,createdAt:now},{id:archivedId,label:'Synthetic archived',archived:1,revision:1,balanceSen:0,openingOnly:1,createdAt:now}]:[],changes:[],openings:[{id:'synthetic-opening',accountId:accountId,amountSen:0,createdAt:now-86400,actor:'you'}],contributions:[]});
 if(url==='/api/finance/contributions')return response({accounts:configured?[{id:accountId,label:createdLabel,balanceSen:0}]:[],activity:[]});
 if(url==='/api/finance/setup'&&opts?.method==='POST'){request=JSON.parse(opts.body);createdLabel=request.label;target=request.targetSen;revision=target?1:0;configured=true;return response({created:true},201);}
 throw Error('unexpected request '+url);
};
localStorage.setItem('romantika.finance.hidden','false');
const host=document.getElementById('host'),result=document.getElementById('result');host.style.width='380px';
createRoot(host).render(<ContributionSession><SavingsPage locale="en"/></ContributionSession>);
const pause=()=>new Promise(r=>setTimeout(r,35));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<100;i++){const v=fn();if(v)return v;await pause();}throw Error(msg);}
const button=(name,root=document)=>[...root.querySelectorAll('button')].find(b=>b.textContent.trim()===name&&!b.disabled&&b.getClientRects().length);
async function click(name,root=document){(await wait(()=>button(name,root),'button '+name)).click();await pause();}
async function fill(id,v){const input=await wait(()=>document.getElementById(id),id);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,v);input.dispatchEvent(new Event('input',{bubbles:true}));await pause();}
async function run(){
 await click('Begin our savings plan');await fill('wizard-target','30000');await click('Continue');
 check(document.getElementById('wizard-opening').value==='0','zero start missing');
 const options=document.querySelector('.finance-setup-options');check(!options.open,'advanced options open by default');
 options.querySelector('summary').click();await pause();await fill('wizard-label','  Custom ASB  ');await click('Review our plan');check(host.textContent.includes('Custom ASB'),'custom name not shown in review');
 await click('Back');await fill('wizard-label','');await click('Review our plan');
 check(host.textContent.includes('Wedding Savings'),'default name missing from review');
 await click('Create our wedding fund');const dialog=await wait(()=>document.querySelector('dialog[open]'),'confirmation missing');
 await click('Create our wedding fund',dialog);
 await wait(()=>button('Record contribution'),'Savings actions missing after setup');
 check(request.label==='Wedding Savings'&&request.openingSen===0&&request.targetSen===3000000&&request.expectedRevision===0,'incorrect setup payload');
 check(!host.textContent.includes('Synthetic archived'),'archived account not collapsed');
 check(!host.querySelector('.finance-account-row'),'account row not collapsed');
 await wait(()=>host.querySelector('.savings-activity [data-activity-kind="opening"]')?.textContent.includes('RM 0.00'),'opening activity missing');
 const goal=await wait(()=>document.querySelector('.finance-goal-row'),'target missing');const before=host.querySelector('.finance-history').offsetTop;goal.click();await wait(()=>document.querySelector('dialog[open] #finance-target'),'target sheet missing');
 check(host.querySelector('.finance-history').offsetTop===before,'target sheet moved page');
 await fill('finance-target','25000');await click('Cancel',document.querySelector('dialog[open]'));await click('Continue editing',document.querySelector('dialog[open]'));await click('Save target',document.querySelector('dialog[open]'));
 await wait(()=>patches===1&&goal.getAttribute('aria-label')?.includes('25,000.00')&&host.querySelector('.duet-stats')?.textContent.includes('25,000.00'),'saved target missing');await wait(()=>button('Done',document.querySelector('dialog[open]')),'target confirmation pending');
 check(document.getElementById('finance-target').value==='25000.00','Done enabled before draft reconciliation');
 await click('Done',document.querySelector('dialog[open]'));await wait(()=>!document.querySelector('dialog[open]'),'target sheet did not close');
 goal.click();await wait(()=>document.querySelector('dialog[open] #finance-target'),'target sheet missing on reopen');await click('Clear target',document.querySelector('dialog[open]'));await click('Clear target',document.querySelector('dialog[open]'));await wait(()=>patches===2&&goal.textContent.includes('Set our first target'),'clear target failed');const status=getComputedStyle(goal.querySelector('.finance-goal-identity strong'));check(status.textTransform==='none'&&status.letterSpacing==='normal'&&status.fontWeight==='600','target status typography regressed');await click('Done',document.querySelector('dialog[open]'));await wait(()=>!document.querySelector('dialog[open]'),'clear sheet did not close');
 await click('Our accounts1 active account');check(host.querySelector('.finance-account-row'),'account management inaccessible');
 const activeRow=host.querySelector('[data-account-focus="'+accountId+'"]');activeRow.focus();activeRow.click();
 await wait(()=>host.querySelector('.finance-detail-heading h1')?.textContent==='Wedding Savings','active detail missing');
 await wait(()=>document.activeElement===host.querySelector('.finance-detail-heading h1'),'detail heading focus missing');
 for(const label of ['Rename account','Correct opening balance','Archive account','Undo initial setup'])check(button(label,host),'eligible action missing '+label);
 await click('Rename account');await wait(()=>document.getElementById('account-rename'),'rename editor missing');await click('Cancel');await wait(()=>button('Back to accounts'),'cancel failed');
 await click('Back to accounts');await wait(()=>document.activeElement?.dataset.accountFocus===accountId,'active return focus missing');
 await click('Archived accounts1');check(host.textContent.includes('Synthetic archived'),'archive inaccessible');
 const archivedRow=host.querySelector('[data-account-focus="'+archivedId+'"]');archivedRow.focus();archivedRow.click();
 await wait(()=>host.querySelector('.finance-detail-heading h1')?.textContent==='Synthetic archived','archived detail missing');
 check([...host.querySelectorAll('button')].some(b=>b.textContent.includes('Restore account')&&b.disabled),'ineligible restore enabled');
 await click('Back to accounts');await wait(()=>document.activeElement?.dataset.accountFocus===archivedId,'archived return focus missing');
 const archiveToggle=host.querySelector('[aria-controls="finance-archive-panel"]');archiveToggle.click();await wait(()=>!host.querySelector('[data-account-focus="'+archivedId+'"]'),'closed archive retained');
 check(document.activeElement===archiveToggle,'archive collapse lost focus');
 archiveToggle.click();await wait(()=>host.querySelector('[data-account-focus="'+archivedId+'"]'),'archive reopen failed');
 const outerToggle=host.querySelector('[aria-controls="finance-manage-panel"]');host.querySelector('[data-account-focus="'+archivedId+'"]').focus();outerToggle.click();
 await wait(()=>!host.querySelector('.finance-account-row'),'closed accounts retained');check(document.activeElement===outerToggle,'accounts collapse lost focus');
 outerToggle.click();await wait(()=>host.querySelector('[data-account-focus="'+archivedId+'"]'),'nested disclosure state lost');
 await click('Record contribution');const edit=await wait(()=>document.querySelector('dialog[open] #contribution-amount'),'record editor missing');check(!document.querySelector('#contribution-account'),'sole account picker shown');check(edit.value==='','contribution amount not empty');
 await click('Cancel',document.querySelector('dialog[open]'));
 await wait(()=>!document.querySelector('dialog[open]'),'editor not closed');
 const eye=await wait(()=>document.querySelector('[aria-label="Hide financial information"]'),'privacy control missing');eye.click();await pause();
 check(!host.textContent.includes('30,000.00'),'target leaked');check(!host.textContent.includes('Synthetic archived'),'archive leaked');
 check(!host.querySelector('.finance-account-row'),'private account DOM retained');
 check(!host.querySelector('.savings-goal-panel,.finance-history,.finance-management'),'private management DOM retained');
 check(!host.textContent.includes('Opening balance'),'private activity retained');
 check(host.querySelector('.savings-privacy-panel h2')?.textContent==='Your savings, kept private.','private panel missing');
 await click('Show financial information');await wait(()=>host.querySelector('.savings-goal-panel'),'reveal failed');
 check(!host.querySelector('.savings-privacy-panel'),'privacy panel retained');
 result.textContent='INTERACTION_PASS';
}
run().catch(e=>{result.textContent='FAIL: '+e.message;});
