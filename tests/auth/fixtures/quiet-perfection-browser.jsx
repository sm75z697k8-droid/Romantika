import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../src/app/App';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';

let profile={displayName:'Synthetic Owner',locale:'en',completedChapters:3};
let workspace={anniversary:'2024-02-14',weddingDate:'2027-06-19',role:'owner',partnerName:'Synthetic Companion'};
const accountId='1'.padStart(64,'0'),balance=167000;
let financeMode='ready',reads=0,financeReads=0,contributionReads=0,writes=0;
let hold;const gate=new Promise(r=>hold=r);let loading=false;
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

const q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const ready=()=>!!q('.duet-record:not(:disabled)');
const rgb=s=>{const raw=s.replace('srgb','').match(/[\d.]+/g).map(Number);return s.startsWith('color(')?raw.map((x,i)=>i<3?x*255:x):raw;};
const colors=s=>[...s.matchAll(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g)].map(m=>rgb(m[0]));
const mix=(a,b,alpha=a[3]??1)=>a.slice(0,3).map((x,i)=>x*alpha+b[i]*(1-alpha));
const lum=a=>a.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((s,x,i)=>s+x*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
window.r1={
 ready,writes:()=>writes,open:()=>!!q('dialog[open]'),
 theme(t){document.documentElement.dataset.theme=t;},
 async locale(lang){profile={...profile,locale:lang};document.dispatchEvent(new Event('visibilitychange'));for(let i=0;i<100&&document.documentElement.lang!==lang;i++)await pause(30);if(document.documentElement.lang!==lang)throw Error('locale');},
 colors(){
  const dock=q('.bottom-nav'),bubble=q('.bottom-nav-track [data-glass-highlight]'),active=q('.bottom-nav-link[aria-current="page"]'),inactive=q('.bottom-nav-link:not([aria-current])'),style=getComputedStyle(dock),bg=rgb(style.backgroundColor),fg=rgb(getComputedStyle(active).color),icon=rgb(getComputedStyle(active.querySelector('.bottom-nav-icon')).color),muted=rgb(getComputedStyle(inactive).color),fill=getComputedStyle(bubble),stops=[rgb(fill.backgroundColor)];
  if(fill.backgroundImage!=='none'||(stops[0][3]??1)!==1)throw Error('expected one opaque lens colour');
  const backdrops=[[0,0,0],[255,255,255]].map(x=>mix(bg,x));
  const actual=backdrops.flatMap(base=>stops.map(stop=>mix(stop,base)));
  const loss=stops.map(stop=>stop.slice(0,3));
  const edge=colors(getComputedStyle(q('.bottom-page-scrim')).backgroundImage);
  const mask=colors(getComputedStyle(q('.bottom-page-scrim'),'::before').maskImage);
  const expected=rgb(getComputedStyle(document.body).backgroundColor);
  const sameHue=x=>x.length>=2&&x.every(stop=>stop.slice(0,3).every((c,i)=>Math.abs(c-expected[i])<1));
  return {normal:Math.min(...actual.map(x=>contrast(fg,x))),icon:Math.min(...actual.map(x=>contrast(icon,x))),inactive:Math.min(...backdrops.map(x=>contrast(muted,x))),export:Math.min(...loss.map(x=>contrast(fg,x))),exportIcon:Math.min(...loss.map(x=>contrast(icon,x))),moving:Math.min(...actual.map(x=>contrast(muted,x))),edge,mask,edgeHueSafe:sameHue(edge),maskHueSafe:sameHue(mask),glass:style.backdropFilter};
 },
 async edge(){
  window.scrollTo(0,document.documentElement.scrollHeight);await pause(60);
  const d=q('.bottom-nav').getBoundingClientRect(),s=q('.bottom-page-scrim').getBoundingClientRect(),last=q('.home-contributions').getBoundingClientRect(),links=all('.bottom-nav-link');
  return {ok:Math.abs(s.bottom-innerHeight)<=1&&d.bottom<=innerHeight&&last.bottom<=s.top+1&&links.every(x=>x.getBoundingClientRect().height>=44)&&getComputedStyle(q('.bottom-page-scrim')).pointerEvents==='none'&&document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,navBottom:d.bottom,scrimTop:s.top,lastBottom:last.bottom,height:innerHeight};
 },
 async position(selector){const el=q(selector);if(!el)throw Error('missing '+selector);el.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});await pause(80);const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2};},
 focus(selector){const el=q(selector),s=getComputedStyle(el);return {restored:document.activeElement===el,visible:el.matches(':focus-visible'),ring:s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0,outline:s.outlineColor};},
 keyboardStart(){q('.finance-fund .finance-icon').focus({preventScroll:true});}
};
createRoot(document.getElementById('root')).render(<App/>);
