import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {ContributionSection} from '../../../src/features/finance/ContributionSection';
import {ContributionSession} from '../../../src/features/finance/ContributionSession';
import {WeddingFundCard} from '../../../src/features/finance/WeddingFundCard';
const key=n=>n.toString(16).padStart(64,'0'),accountId=key(1),original=key(2),reverseId=key(3),now=2000000000;
let records=[],balance=167000,credit=0,firstRequest=null,posts=0,renderHidden;
const summary=()=>({currency:'MYR',balanceSen:balance,targetSen:null,revision:0,state:'no_target',progressTenths:null,fillTenths:null,remainingSen:null,surplusSen:null,verifiedAt:now,contributions:{youSen:credit,partnerSen:0,combinedSen:credit,unallocatedSen:0,partnerState:'connected'}});
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts)=>{
 if(url!=='/api/finance/contributions')throw Error('unexpected request');
 if(opts?.method!=='POST')return response({accounts:[{id:accountId,label:'Synthetic ASB',balanceSen:balance}],activity:records});
 const v=JSON.parse(opts.body);posts++;
 if(v.action==='record'){
  if(!firstRequest){firstRequest=JSON.stringify(v);balance+=v.amountSen;credit+=v.amountSen;records=[{eventId:original,originalId:original,accountId,label:'Synthetic ASB',kind:'contribution',amountSen:v.amountSen,createdAt:now,actor:'you',reversed:0,canReverse:1}];return response({error:'unavailable'},503);}
  if(JSON.stringify(v)!==firstRequest)throw Error('retry changed request');
  return response({receipt:{eventId:original,kind:'contribution',amountSen:v.amountSen,accountId,relatedId:null,createdAt:now},replayed:true});
 }
 if(v.action!=='reverse'||v.eventId!==original)throw Error('wrong reversal');
 balance-=83500;credit-=83500;records=[{...records[0],eventId:reverseId,kind:'reversal',reversed:1,canReverse:0,createdAt:now+1},{...records[0],reversed:1,canReverse:0}];
 return response({receipt:{eventId:reverseId,kind:'reversal',amountSen:83500,accountId,relatedId:original,createdAt:now+1},replayed:false},201);
};
function App(){
 const [hidden,setHidden]=useState(false),[s,setS]=useState(summary);renderHidden=setHidden;
 const refresh=async()=>setS(summary());
 const view={status:'ready',summary:s,receivedAt:1000};
 return <ContributionSession><WeddingFundCard view={view} locale="en" hidden={hidden} onToggle={()=>setHidden(v=>!v)} onRefresh={()=>void refresh()} home/><ContributionSection view={view} locale="en" hidden={hidden} refresh={refresh} name="Synthetic Owner" partnerName="Synthetic Partner" role="owner"/><div id="after"/></ContributionSession>;
}
const host=document.getElementById('host'),result=document.getElementById('result');
createRoot(host).render(<App/>);
const pause=()=>new Promise(r=>setTimeout(r,25));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<100;i++){const value=fn();if(value)return value;await pause();}throw Error(msg);}
const dialog=()=>document.querySelector('dialog[open]');
const button=(text,root=dialog())=>[...(root?.querySelectorAll('button')??[])].find(b=>b.textContent.trim()===text&&!b.disabled);
async function click(text,root){const b=await wait(()=>button(text,root), 'missing button: '+text);b.click();await pause();}
async function fill(value){const input=await wait(()=>document.querySelector('dialog[open] #contribution-amount'),'amount missing');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));await pause();}
async function run(){
 await wait(()=>document.querySelector('.home-contributions'),'section missing');
 const section=document.querySelector('.home-contributions');
 for(const width of [280,335,380,560]){
  host.style.width=width+'px';renderHidden(false);await pause();
  const shown=[section.offsetHeight,document.getElementById('after').offsetTop];
  renderHidden(true);await pause();
  check(!section.textContent.includes('0.00'),'amount visible while hidden');
  check(!section.querySelector('dialog'),'private editor retained');
  const hidden=[section.offsetHeight,document.getElementById('after').offsetTop];
  check(JSON.stringify(shown)===JSON.stringify(hidden),'privacy geometry mismatch at '+width+': '+JSON.stringify([shown,hidden]));
 }
 host.style.width='380px';renderHidden(false);await pause();
 await click('Record contribution',section);await fill('835');
 check(!dialog().querySelector('#contribution-account'),'single account selector should be hidden');
 await click('Cancel');await click('Continue editing');
 await click('Review contribution');await click('Confirm record');
 await wait(()=>dialog()?.textContent.includes('The result is not confirmed'),'uncertain state missing');
 check(posts===1,'duplicate submission');await click('Retry same request');
 await wait(()=>dialog()?.textContent.includes('Previously confirmed record recovered.'),'receipt missing');
 check(posts===2&&credit===83500,'retry duplicated credit');
 await click('View history');await click('Reverse contribution');
 await click('Confirm reversal');
 await wait(()=>dialog()?.textContent.includes('Contribution reversed'),'reversal receipt missing');
 check(posts===3&&credit===0&&balance===167000,'reversal wrong');
 await click('View history');await wait(()=>dialog()?.textContent.includes('Reversed'),'audit history missing');
 check(!button('Reverse contribution'),'reversed entry still eligible');
 renderHidden(true);await pause();
 check(!document.querySelector('dialog'),'privacy did not remove open sheet');
 check(!section.textContent.includes('835.00'),'private receipt leaked');
 result.textContent='INTERACTION_PASS';
}
run().catch(e=>{result.textContent='FAIL: '+e.message;});
