import React from 'react';
import {createRoot} from 'react-dom/client';
import {Header} from '../../../src/components/Header/Header';
import {NotificationBell} from '../../../src/features/notifications/NotificationBell';
import {useBalancePrivacy} from '../../../src/features/finance/useFinance';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
const now=2000000000,first='a'.repeat(64),second='b'.repeat(64);
let prefs={revision:1,contributions:true,corrections:true,showAmounts:true,badge:true},items=[{eventId:first,kind:'contribution',createdAt:now,readAt:null,amountSen:83500},{eventId:second,kind:'correction',createdAt:now-60,readAt:null,amountSen:40000}],disabled=false,deny=false,conflict=false,gate=null,writes=[],reads=0;
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts={})=>{
 if(url==='/api/notifications/devices')return response({error:'push_not_enabled'},503);
 if(url!=='/api/notifications')throw Error('unexpected request');
 if(disabled)return response({error:'notifications_not_enabled'},503);
 if(deny)return response({error:'not_permitted'},403);
 if(opts.method==='PATCH'){
  const v=JSON.parse(opts.body);writes.push(v);
  if(conflict){prefs={...prefs,revision:prefs.revision+1,corrections:false};conflict=false;return response({error:'preference_conflict'},409);}
  if(v.expectedRevision!==prefs.revision)throw Error('stale revision');const {expectedRevision,...next}=v;prefs={revision:expectedRevision+1,...next};return response({preferences:prefs});
 }
 if(opts.method==='POST'){const v=JSON.parse(opts.body);writes.push(v);items=items.map(i=>v.action==='read_through'||i.eventId===v.eventId?{...i,readAt:now}:i);return response({saved:true});}
 reads++;if(gate)await gate.promise;
 return response({preferences:prefs,items:items.map(i=>({...i,amountSen:prefs.showAmounts?i.amountSen:null})),unread:items.filter(i=>i.readAt===null).length});
};
localStorage.setItem('romantika.finance.hidden','false');
function Fixture({locale='en',show=true}){const p=useBalancePrivacy();return <><Header notificationAction={show?<NotificationBell locale={locale}/>:undefined}/><button id="privacy" onClick={p.toggle}>Toggle privacy</button></>;}
const host=document.getElementById('host'),result=document.getElementById('result'),root=createRoot(host);
const pause=()=>new Promise(r=>setTimeout(r,35));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<120;i++){const v=fn();if(v)return v;await pause();}throw Error(msg);}
const dialog=()=>document.querySelector('dialog[open]');
const button=(name,scope=document)=>[...scope.querySelectorAll('button')].find(b=>!b.disabled&&(b.textContent.trim()===name||b.getAttribute('aria-label')===name));
async function click(name,scope=document){(await wait(()=>button(name,scope),'button '+name)).click();await pause();}
async function run(){
 root.render(<Fixture/>);const bell=await wait(()=>document.querySelector('.notification-bell'),'bell missing');check(bell.getAttribute('aria-label').includes('2 Unread'),'unread count missing');
 bell.click();await wait(()=>dialog()?.textContent.includes('835.00'),'amount missing');
 check(dialog().querySelectorAll('.notification-row').length===2,'row count');
 // Actual same-document financial hook; test privacy while the sheet is open.
 document.getElementById('privacy').click();await wait(()=>!dialog().textContent.includes('835.00'),'hidden amount retained');check(!dialog().textContent.includes('400.00'),'second amount leaked');
 document.getElementById('privacy').click();await wait(()=>dialog()?.textContent.includes('835.00'),'revealed amount missing');
 await click('Mark as read',dialog());await wait(()=>bell.getAttribute('aria-label').includes('1 Unread'),'single read not updated');
 check(writes.at(-1).action==='read'&&writes.at(-1).eventId===first,'wrong mark read');
 await click('Mark all as read',dialog());await wait(()=>!bell.querySelector('.notification-badge'),'badge not cleared');
 check(writes.at(-1).action==='read_through'&&writes.at(-1).eventId===first,'wrong mark all anchor');
 await click('Notification preferences',dialog());await wait(()=>dialog()?.querySelectorAll('[role="switch"]').length===4,'settings missing');
 await wait(()=>dialog()?.textContent.includes('Push delivery is not available yet.'),'disabled push status missing');
 check(!dialog().textContent.includes('Enable or renew'),'disabled device control shown');
 const switches=()=>[...dialog().querySelectorAll('[role="switch"]')];
 switches()[2].click();await pause();await click('Back to notifications',dialog());await click('Continue editing',dialog());check(!switches()[2].checked,'discard cancellation lost draft');
 // Block refreshed GET to verify the skeleton and no stale amount.
 let release;gate={promise:new Promise(r=>release=r)};await click('Save preferences',dialog());await wait(()=>dialog()?.querySelector('[data-skeleton]'),'skeleton missing');
 check(!dialog().textContent.includes('835.00'),'amount leaked in skeleton');
 const block=dialog().querySelector('.skeleton-block'),reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;check(getComputedStyle(block,'::after').animationName===(reduced?'none':'skeleton-sweep'),'skeleton motion');
 gate=null;release();await wait(()=>switches().length===4&&!switches()[2].checked,'saved preference missing');
 check(writes.at(-1).expectedRevision===1&&writes.at(-1).showAmounts===false,'invalid payload');
 switches()[0].click();conflict=true;await click('Save preferences',dialog());await wait(()=>dialog()?.textContent.includes('Preferences changed on another device.'),'conflict missing');await wait(()=>switches().length===4&&switches()[0].checked&&!switches()[1].checked,'conflict not reloaded');
 await click('Back to notifications',dialog());check(!dialog().textContent.includes('835.00'),'server amount preference ignored');
 await click('Close',dialog());await wait(()=>!dialog(),'sheet did not close');check(!host.textContent.includes('A little closer to forever.'),'closed content retained');check(document.body.style.overflow!=='hidden','scroll lock retained');
 bell.click();await wait(()=>dialog()?.querySelector('.notification-list'),'inbox reopen');window.dispatchEvent(new Event('pagehide'));await wait(()=>!dialog(),'background did not close');check(!host.textContent.includes('A little closer to forever.'),'background content retained');
 window.dispatchEvent(new Event('pageshow'));await wait(()=>document.querySelector('.notification-bell'),'foreground bell missing');
 root.render(<Fixture locale="ms"/>);await wait(()=>document.querySelector('.notification-bell')?.getAttribute('aria-label').startsWith('Pemberitahuan'),'Malay label missing');
 const malay=document.querySelector('.notification-bell');malay.click();await wait(()=>dialog()?.textContent.includes('Selangkah lebih dekat.'),'Malay inbox missing');
 deny=true;await click('Muat semula pemberitahuan',dialog());await wait(()=>!document.querySelector('.notification-bell')&&!dialog(),'denied access retained');
 root.render(<Fixture show={false}/>);await pause();disabled=true;deny=false;root.render(<Fixture/>);await pause();await pause();check(!document.querySelector('.notification-bell'),'disabled bell shown');
 result.textContent='INTERACTION_PASS';
}
run().catch(e=>{result.textContent='FAIL: '+e.message;});
