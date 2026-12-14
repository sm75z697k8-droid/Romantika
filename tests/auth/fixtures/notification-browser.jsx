import React from 'react';
import {createRoot} from 'react-dom/client';
import {returnUrl,recoveryUrl} from '../../../src/features/auth/session-navigation';
import {pushLoginProof,finishPushLogin} from '../../../src/features/notifications/device-client';
import {Header} from '../../../src/components/Header/Header';
import {NotificationBell} from '../../../src/features/notifications/NotificationBell';
import {useBalancePrivacy} from '../../../src/features/finance/useFinance';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
const now=2000000000,first='a'.repeat(64),second='b'.repeat(64);
let prefs={revision:1,contributions:true,corrections:true,showAmounts:true,badge:true},items=[{eventId:first,kind:'contribution',createdAt:now,readAt:null,amountSen:83500},{eventId:second,kind:'correction',createdAt:now-60,readAt:null,amountSen:40000}],disabled=false,deny=false,conflict=false,gate=null,writes=[],reads=0;
const response=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});

// Local doubles exercise the whole device flow without registering a worker,
// contacting a provider or requesting permission from the test machine.
const workers=new EventTarget(),deviceWrites=[];
let permission='default',installed=false,configured=false,devices=[],subscriptions=0,unsubscribed=0,subscribed=false,failDevice=false;
const subscription={toJSON:()=>({endpoint:'synthetic-only'}),unsubscribe:async()=>{unsubscribed++;subscribed=false;return true;}};
const registration={pushManager:{
 getSubscription:async()=>subscribed?subscription:null,
 subscribe:async opts=>{
  check(opts.userVisibleOnly&&opts.applicationServerKey.length===65,'wrong push parameters');
  subscriptions++;subscribed=true;permission='granted';return subscription;
 }
}};
workers.register=async url=>{check(url==='/sw.js','wrong service worker');return registration;};
workers.ready=Promise.resolve(registration);
workers.getRegistration=async()=>registration;
Object.defineProperty(navigator,'serviceWorker',{value:workers});
Object.defineProperty(navigator,'standalone',{get:()=>installed});
Object.defineProperty(window,'Notification',{value:{get permission(){return permission;}}});
Object.defineProperty(window,'PushManager',{value:class{}});
function tap(data='romantika:open-inbox',origin=location.origin,script='/sw.js'){
 const e=new MessageEvent('message',{data,origin});
 Object.defineProperty(e,'source',{value:{scriptURL:new URL(script,location.href).href}});
 workers.dispatchEvent(e);
}
const currentDevice={id:'d'.repeat(64),createdAt:now-600,expiresAt:now+1000,current:true};
function deviceRequest(opts){
 if(!configured)return response({error:'push_not_enabled'},503);
 if(!opts.method)return response({publicKey:'A'.repeat(87),devices});
 const body=JSON.parse(opts.body);deviceWrites.push([opts.method,body]);
 if(failDevice)return response({error:'unavailable'},503);
 if(opts.method==='POST'){
  devices=[currentDevice,...devices.filter(x=>!x.current)];
  return response({device:currentDevice});
 }
 if(opts.method==='DELETE'){
  devices=devices.filter(x=>x.id!==body.deviceId);
  return response({saved:true});
 }
 throw Error('Unexpected device mutation');
}
window.fetch=async(url,opts={})=>{
 if(url==='/api/notifications/devices')return deviceRequest(opts);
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

 check(returnUrl('#notifications')==='/app#notifications'&&recoveryUrl('#notifications')==='/login?session=ended#notifications','lost login intent');
 for(const hash of ['#notifications?url=bad','#notifications/secret','#notifications#home','#notifications=private'])check(returnUrl(hash)==='/app','non-allowlisted intent');
 // A disabled or denied launch cannot open an inbox or retain a later intent.
 async function remount(hash,locale='en'){
  root.render(<Fixture show={false}/>);await pause();
  history.replaceState(null,'',hash);root.render(<Fixture locale={locale}/>);await pause();
 }
 await remount('#notifications');check(!dialog()&&location.hash==='#home','disabled intent retained');
 disabled=false;deny=true;await remount('#notifications');check(!dialog()&&!document.querySelector('.notification-bell'),'denied launch');
 deny=false;const before=writes.length;
 items=[{...items[0],readAt:null}];
 gate={promise:new Promise(r=>release=r)};
 await remount('#notifications');check(!dialog(),'opened before authorized response');
 gate=null;release();await wait(()=>dialog()?.querySelector('.notification-unread'),'cold launch did not open inbox');
 check(location.hash==='#home'&&writes.length===before&&!dialog().textContent.includes('835.00'),'cold launch wrote data or exposed a hidden amount');
 await click('Close',dialog());await wait(()=>!dialog(),'cold close');
 check(document.activeElement===document.querySelector('.notification-bell'),'lost focus after closing');
 history.replaceState(null,'','#savings');
 const beforeReads=reads;
 tap('bad');tap(undefined,'https://wrong.test');tap(undefined,location.origin,'/other.js');await pause();
 check(!dialog()&&reads===beforeReads&&recoveryUrl()==='/login?session=ended#savings','invalid intent accepted');
 const editor=document.createElement('dialog');document.body.append(editor);editor.showModal();tap();await pause();
 check(reads===beforeReads&&editor.open&&!document.querySelector('#notification-centre[open]')&&recoveryUrl()==='/login?session=ended#savings','notification interrupted an editor');
 editor.close();editor.remove();
 // Profile and finance may ask for a login return URL before React renders
 // or the inbox response arrives. Both must see the same fixed destination.
 for(const foregroundFirst of [false,true]){
  gate={promise:new Promise(r=>release=r)};
  const foreground=()=>document.dispatchEvent(new Event('visibilitychange'));
  if(foregroundFirst)foreground();
  tap();
  check(recoveryUrl()==='/login?session=ended#notifications','lost immediate warm login intent');
  if(!foregroundFirst)foreground();
  await pause();
  check(recoveryUrl()==='/login?session=ended#notifications'&&location.hash==='#savings','lost pending warm intent');
  check(recoveryUrl('#more')==='/login?session=ended#more','explicit destination overridden');
  check(!dialog()&&writes.length===before,'opened or wrote before authorization');
  window.dispatchEvent(new Event(foregroundFirst?'pagehide':'hashchange'));
  check(recoveryUrl()==='/login?session=ended#savings','navigation did not cancel pending intent');
  gate=null;release();await pause();
  check(!dialog(),'cancelled tap opened late');
 }
 gate={promise:new Promise(r=>release=r)};tap();await pause();
 root.render(<Fixture show={false}/>);await pause();
 check(recoveryUrl()==='/login?session=ended#savings','unmount retained a pending login intent');
 gate=null;release();
 for(const unavailable of ['disabled','denied']){
  await remount('#savings');
  disabled=unavailable==='disabled';deny=unavailable==='denied';
  tap();await pause();
  check(!dialog()&&recoveryUrl()==='/login?session=ended#savings',unavailable+' left an inbox redirect');
  disabled=false;deny=false;
 }
 await remount('#savings');
 gate={promise:new Promise(r=>release=r)};tap();await pause();
 check(!dialog()&&reads>beforeReads,'warm launch skipped revalidation');
 gate=null;release();await wait(()=>dialog()?.querySelector('.notification-unread'),'warm launch');
 check(writes.length===before&&location.hash==='#savings'&&recoveryUrl()==='/login?session=ended#savings','warm launch changed tab, read status or later login');
 const seenReads=reads;tap();await wait(()=>reads>seenReads,'open inbox did not refresh');
 check(writes.length===before&&dialog()?.querySelector('.notification-unread'),'refresh marked alert read');
 await click('Notification preferences',dialog());switches()[0].click();await pause();tap();await pause();
 check(!switches()[0].checked&&document.querySelector('.notification-preferences')&&recoveryUrl()==='/login?session=ended#savings','notification overwrote draft');
 await click('Close',dialog());await click('Discard changes',dialog());await wait(()=>!dialog(),'discard before setup');
 configured=true;items=[];prefs={...prefs,contributions:false,corrections:false};
 await remount('#notifications');await click('Choose alerts');
 await wait(()=>dialog()?.textContent.includes('Add to Home Screen'),'missing installation instructions');
 check(!dialog().querySelector('.notification-device-action')&&subscriptions===0,'premature enrollment');
 installed=true;await remount('#notifications');await click('Choose alerts');
 await wait(()=>dialog()?.textContent.includes('Choose and save'),'no topic guidance');
 check(button('Register this device')&&subscriptions===0,'device registration and topic consent are independent');
 switches()[0].click();await pause();check(!button('Enable on this device')&&!button('Register this device'),'unsaved opt-in');
 await click('Save preferences');await wait(()=>button('Enable on this device'),'missing opt-in');
 check(subscriptions===0&&deviceWrites.length===0,'automatic permission prompt');
 failDevice=true;await click('Enable on this device');
 await wait(()=>unsubscribed===1,'failed new subscription not cleaned up');
 failDevice=false;await click('Enable on this device');
 await wait(()=>button('Renew on this device'),'unconfirmed registration');
 check(deviceWrites.length===2&&deviceWrites.at(-1)[0]==='POST'&&dialog().textContent.includes('This device'),'device display');
 check(deviceWrites.at(-1)[1].keepActive===true&&deviceWrites.at(-1)[1].subscription.endpoint==='synthetic-only','missing ongoing enrollment consent');
 const loginProof=await pushLoginProof();
 check(loginProof.keepDevice&&loginProof.proof.endpoint==='synthetic-only','existing installation proof missing');
 await finishPushLogin(loginProof.keepDevice,true);
 check(subscribed&&subscriptions===2&&unsubscribed===1,'re-login changed OS subscription');
 failDevice=true;await click('Renew on this device');await wait(()=>dialog()?.textContent.includes('Couldn’t confirm'),'failed renewal not indicated');
 check(unsubscribed===1&&subscribed,'failed renewal cancelled previous subscription');
 failDevice=false;await click('Revoke · This device');await click('Keep device');
 check(deviceWrites.length===3&&devices.length===1,'cancel revoked a device');
 await click('Revoke · This device');await click('Revoke device');
 await wait(()=>dialog()?.textContent.includes('Device revoked.'),'revocation confirmation');
 check(devices.length===0&&deviceWrites.at(-1)[0]==='DELETE'&&deviceWrites.at(-1)[1].deviceId===currentDevice.id,'wrong revocation');
 devices=[{...currentDevice,expiresAt:null}];
 await remount('#notifications');await click('Notification preferences');
 await wait(()=>dialog()?.textContent.includes('Active until turned off'),'ongoing label missing');
 check(!button('Renew on this device')&&!dialog().textContent.includes('9999'),'ongoing device solicited renewal');
 await remount('#notifications','ms');await click('Pilihan pemberitahuan');
 await wait(()=>dialog()?.textContent.includes('Aktif sehingga dimatikan'),'Malay ongoing label missing');
 await finishPushLogin(true,false);
 check(!subscribed&&unsubscribed===2,'unconfirmed re-login retained local subscription');
 permission='denied';await remount('#notifications','ms');await click('Pilihan pemberitahuan');
 await wait(()=>dialog()?.textContent.includes('Pemberitahuan disekat'),'denial guidance');
 check(!dialog().querySelector('.notification-device-action')&&subscriptions===3,'permission re-prompt');
 devices=[currentDevice,{...currentDevice,id:'e'.repeat(64)}];
 await remount('#notifications');await click('Notification preferences');
 await wait(()=>button('Try again'),'ambiguous registration not rejected');
 devices=[];await click('Try again');await wait(()=>dialog()?.textContent.includes('Notifications are blocked'),'retry failed');
 result.textContent='INTERACTION_PASS';

}
run().catch(e=>{result.textContent='FAIL: '+e.message;});
