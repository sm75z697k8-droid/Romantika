import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../src/app/App';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';

const NativeDate=Date;const clock=NativeDate.parse('2026-12-11T04:00:00Z');window.Date=class extends NativeDate{constructor(...args){super(...(args.length?args:[clock]));}};
let profile={displayName:'Synthetic Owner',locale:'en',completedChapters:3};
let workspace={anniversary:'2024-02-14',weddingDate:'2027-06-19',role:'owner',partnerName:'Synthetic Companion'};
const accountId='1'.padStart(64,'0'),balance=167000;
let financeMode='ready',reads=0,financeReads=0,contributionReads=0,writes=0;
let hold;const gate=new Promise(r=>hold=r);let loading=false;
const summary=()=>({currency:'MYR',balanceSen:balance,targetSen:3000000,revision:0,state:'in_progress',progressTenths:'56',fillTenths:56,remainingSen:2833000,surplusSen:0,verifiedAt:2000000000,contributions:{youSen:balance,partnerSen:0,combinedSen:balance,unallocatedSen:0,partnerState:'connected'}});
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

const errors=new Map(),metrics=[];
const fail=(key,context,detail)=>{const old=errors.get(key);if(old)old.count++;else errors.set(key,{context,detail,count:1});};
const round=x=>Math.round(x*100)/100,r=el=>el.getBoundingClientRect(),bounds=el=>{const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect();};
const inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
const samples=[
 {id:'ordinary',name:'Synthetic Owner',anniversary:'2025-03-28',weddingDate:'2027-06-19',partnerName:'Companion',days:623},
 {id:'long',name:'SyntheticLongDisplayName'+ '李'.repeat(28),anniversary:'1900-01-01',weddingDate:'9999-12-31',partnerName:'Companion',days:Math.round((NativeDate.parse('2026-12-11')-NativeDate.parse('1900-01-01'))/86400000)},
 {id:'zero',name:'Synthetic Owner',anniversary:'2026-12-11',weddingDate:'2026-12-11',partnerName:null,days:0},
 {id:'unset',name:'Synthetic Owner',anniversary:null,weddingDate:null,partnerName:null,days:null}
];
async function run(){
 await wait(()=>q('.home-contributions .contribution-actions button:not(:disabled)'),'ready');
 let cases=0;
 for(const locale of ['en','ms'])for(const sample of samples){
  profile={...profile,displayName:sample.name,locale};
  workspace={...workspace,anniversary:sample.anniversary,weddingDate:sample.weddingDate,partnerName:sample.partnerName};
  const before=reads;document.dispatchEvent(new Event('visibilitychange'));
  await wait(()=>reads>before&&document.documentElement.lang===locale&&q('.home-name')?.textContent===sample.name+'.','profile refresh');
  await wait(()=>q('.home-contributions .contribution-actions button:not(:disabled)'),'finance refresh');await pause();
  for(const width of [320,375,390,430,768,1024,1440]){
   frameElement.style.width=width+'px';await pause();
   for(const scale of [1,2])for(const theme of ['light','dark']){
    document.documentElement.style.fontSize=16*scale+'px';document.documentElement.dataset.theme=theme;
    const context=[locale,sample.id,width,scale,theme].join('/');
    const g=q('.home-greeting'),m=q('.home-milestones'),d=q('.home-milestone-duration'),n=d?.querySelector('strong');
    for(const el of all('.home-greeting h1,.home-greeting p,.home-date,.home-name,.home-milestones h2,.home-milestone-copy h3,.home-milestone-copy time,.home-milestone-copy p,.home-milestone-footer')){
     const parent=el.closest('.home-greeting,.home-milestones');if(!inside(bounds(el),r(parent)))fail('text clipping '+el.className,context,[r(el).width,bounds(el).width]);
    }
    if(document.documentElement.scrollWidth>document.documentElement.clientWidth+1)fail('horizontal overflow',context,document.documentElement.scrollWidth);
    if((!!d)!==(sample.days!==null))fail('duration state',context,d?.textContent);
    if(d){
     const expected=new Intl.NumberFormat(locale==='ms'?'ms-MY':'en-MY').format(sample.days)+' '+(locale==='ms'?'hari bersama':sample.days===1?'day together':'days together');
     if(d.textContent!==expected||m.querySelectorAll('.home-milestone-duration').length!==1||parseFloat(getComputedStyle(n).marginInlineEnd)<1)fail('duration copy',context,d.textContent);
     if(parseFloat(getComputedStyle(n).fontSize)<=parseFloat(getComputedStyle(d).fontSize))fail('duration emphasis',context,getComputedStyle(n).fontSize);
    }
    if(m.querySelectorAll('[data-milestone="anniversary"] time').length!==(sample.days===null?0:1))fail('duplicate anniversary',context,null);
    const fund=q('.finance-stable-amount .finance-money'),con=q('.contribution-value');
    if(fund.textContent!=='RM 1,670.00'||con.textContent!=='RM 1,670.00')fail('currency text spacing',context,[fund.textContent,con.textContent]);
    for(const x of all('.finance-stable-amount .finance-money,.finance-stable-stats .finance-money,.contribution-value,.contribution-totals strong'))if(!getComputedStyle(x).fontVariantNumeric.includes('tabular-nums'))fail('tabular figures',context,x.className);
    if(getComputedStyle(q('.home-date')).animationName!=='none'||getComputedStyle(m).animationName!=='none')fail('reduced motion',context,null);
    if(width===390&&scale===1&&theme==='light'&&sample.id==='ordinary')metrics.push({locale,greeting:round(r(g).height),milestones:round(r(m).height),durationFont:getComputedStyle(n).fontSize,bodyFont:getComputedStyle(d).fontSize,greetingFont:getComputedStyle(q('.home-greeting h1')).fontSize,currency:fund.textContent});
    cases++;
   }
  }
  document.documentElement.style.fontSize='';
 }
 if(writes!==0)fail('unexpected write','fixture',writes);
 result.textContent=JSON.stringify({errors:[...errors],metrics,cases});
}
run().catch(e=>{result.textContent=JSON.stringify({errors:[e.message],metrics,cases:0});});
