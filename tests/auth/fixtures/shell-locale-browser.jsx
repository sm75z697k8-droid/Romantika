import React from 'react';
import {createRoot} from 'react-dom/client';
import {App} from '../../../src/app/App';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';

let profile={displayName:'Synthetic Partner',locale:'en',completedChapters:3};
const workspace={anniversary:null,weddingDate:null,role:'owner',partnerName:'Synthetic Companion'};
let profileReads=0;
const writes=[];
const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,opts={})=>{
 if(url==='/api/auth/status')return response({ready:true});
 if(url==='/api/profile'){
  if(opts.method==='PATCH'){
   const body=JSON.parse(opts.body);
   if(body.expected.locale!==profile.locale||body.expected.displayName!==profile.displayName)throw Error('unexpected profile revision');
   writes.push(body);
   profile={...profile,...body.profile};
   return response({profile});
  }
  if(opts.method&&opts.method!=='GET')throw Error('unexpected profile mutation');
  profileReads++;
  return response({authenticated:true,profile,workspace,canCreateWorkspace:true});
 }
 if(url==='/api/finance/summary')return response({error:'finance_not_enabled'},503);
 if(url==='/api/notifications')return response({error:'notifications_not_enabled'},503);
 if(url==='/api/invitation')return response({invitation:null,serverTime:Math.floor(Date.now()/1000)});
 throw Error('unexpected request '+url);
};
const result=window.parent.document.getElementById('result');
if(result)window.addEventListener('error',e=>{result.textContent='ERROR: '+e.message;});
if(result)window.addEventListener('unhandledrejection',e=>{result.textContent='ERROR: '+String(e.reason);});
createRoot(document.getElementById('root')).render(<App/>);
const pause=()=>new Promise(r=>setTimeout(r,40));
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
async function wait(fn,msg){for(let i=0;i<100;i++){const v=fn();if(v)return v;await pause();}throw Error(msg);}
const heading=()=>document.getElementById('section-title');
const shown=el=>el&&el.getClientRects().length>0;
const nav=()=>[...document.querySelectorAll('.bottom-nav,.desktop-sidebar-nav')].find(shown);
const link=id=>nav()?.querySelector('a[href="#'+id+'"]');
async function route(id,expectFocus=true){
 const node=await wait(()=>link(id),'route link '+id);
 node.focus();
 node.click();
 await wait(()=>link(id)?.getAttribute('aria-current')==='page','active route '+id);
 if(expectFocus)await wait(()=>document.activeElement===heading(),'route focus '+id);
}
const labels={en:['Home','Savings','Wedding','Journey','More'],ms:['Utama','Simpanan','Kahwin','Kisah Kita','Lagi']};
const ids=['home','savings','wedding','journey','more'];
function measure(locale,width,theme){
 const n=nav();
 check(n,'visible nav '+width);
 check(n.classList.contains(width>=1024?'desktop-sidebar-nav':'bottom-nav'),'breakpoint '+width);
 const links=[...n.querySelectorAll('a')];
 check(links.length===5,'destinations '+width);
 check(JSON.stringify(links.map(a=>a.textContent.trim()))===JSON.stringify(labels[locale]),'localized nav '+locale+' '+width);
 check(links.map(a=>a.getAttribute('href')).join()===ids.map(id=>'#'+id).join(),'route IDs changed');
 check(n.getAttribute('aria-label')===(locale==='ms'?'Navigasi utama':'Main navigation'),'nav name '+locale);
 check(links.filter(a=>a.getAttribute('aria-current')==='page').length===1,'active nav count');
 check(document.documentElement.lang===locale,'document language '+locale);
 check(document.title===(locale==='ms'?'Kahwin':'Wedding')+' · Romantika','document title '+locale);
 check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'page overflow '+locale+' '+width+' '+theme);
 for(const a of links){
  const ar=a.getBoundingClientRect(),label=a.querySelector('.bottom-nav-label')||a.querySelector('span');
  const range=document.createRange();range.selectNodeContents(label);
  const lr=range.getBoundingClientRect();
  check(ar.height>=44&&ar.width>=44,'touch target '+a.textContent+' '+width);
  check(lr.left>=ar.left-1&&lr.right<=ar.right+1&&lr.top>=ar.top-1&&lr.bottom<=ar.bottom+1,'label clipped '+a.textContent+' '+width+' '+theme);
 }
}
async function verifySizes(locale){
 if(window.location.hash!=='#wedding')await route('wedding');
 for(const width of [320,375,390,430,768,1024,1440]){
  frameElement.style.width=width+'px';await pause();
  check(window.innerWidth===width,'wrong iframe width '+window.innerWidth);
  for(const theme of ['light','dark']){
   document.documentElement.dataset.theme=theme;
   for(const scale of [1,1.5,2]){
    document.documentElement.style.fontSize=16*scale+'px';
    measure(locale,width,theme);
    if(width<1024){
     const labels=[...document.querySelectorAll('.bottom-nav-label')];
     for(const label of labels){
      const range=document.createRange();range.selectNodeContents(label);
      check(range.getClientRects().length===1,'dock label wrapped '+label.textContent+'/'+width+'/'+scale);
     }
    }
   }
   document.documentElement.style.fontSize='';
  }
 }
 frameElement.style.width='390px';await pause();
}
async function language(next){
 await route('more');
 const control=document.getElementById('more-language');control.focus();control.click();
 await wait(()=>document.querySelector('input[name="personal-locale"][value="'+next+'"]'),'language editor');
 const before=profile.locale;
 check(document.documentElement.lang===before,'editor language');
 document.querySelector('input[name="personal-locale"][value="'+next+'"]').click();
 await pause();
 check(document.documentElement.lang===before,'unsaved preference changed document');
 const save=await wait(()=>document.querySelector('.personal-form button[type="submit"]:not(:disabled)'),'save locale');save.click();
 await wait(()=>document.documentElement.lang===next&&document.getElementById('more-language'),'saved locale');
 check(document.activeElement===document.getElementById('more-language'),'settings return focus');
 check(profile.locale===next&&writes.at(-1).profile.locale===next,'mock save contract');
}
async function run(){
 await wait(()=>heading()&&nav(),'authorized shell');
 check(document.documentElement.lang==='en'&&document.title==='Home · Romantika','initial locale/title');
 check(document.activeElement!==heading(),'initial navigation stole focus');
 const root=document.documentElement;
 const zoom=()=>document.querySelector('#appearance-panel [role="switch"]');
 check(root.dataset.pagePinch==='off'&&getComputedStyle(root).touchAction==='pan-x pan-y','default touch action');
 document.querySelector('.theme-button').click();await pause();
 check(zoom().textContent==='Pinch to zoom pages'&&zoom().getAttribute('aria-checked')==='false','English zoom switch');
 check(zoom().getBoundingClientRect().height>=44,'zoom touch target');
 zoom().click();await pause();
 check(zoom().getAttribute('aria-checked')==='true'&&root.dataset.pagePinch==='on'&&getComputedStyle(root).touchAction==='manipulation','page pinch enabled');
 check(localStorage.getItem('romantika.pagePinch')==='true','local zoom preference');
 document.querySelector('.theme-button').click();await pause();
 await route('savings');check(heading().tabIndex===-1,'savings heading not focusable');
 await route('wedding');check(heading().textContent==='The day we dream of.'&&document.querySelector('.section-preview a[href="#more"]')?.textContent==='View dates in More','English placeholder');
 window.history.back();await wait(()=>link('savings')?.getAttribute('aria-current')==='page'&&document.activeElement===heading(),'browser Back');
 window.history.forward();await wait(()=>link('wedding')?.getAttribute('aria-current')==='page'&&document.activeElement===heading(),'browser Forward');
 const current=link('wedding');current.focus();current.click();await pause();check(document.activeElement===current,'same route stole focus');
 const reads=profileReads;document.dispatchEvent(new Event('visibilitychange'));
 await wait(()=>profileReads>reads,'background profile refresh');await pause();
 check(document.activeElement===current,'background refresh stole focus');
 const skip=document.querySelector('.skip-to-main');skip.focus();skip.click();check(document.activeElement===heading(),'skip did not focus heading');
 check(window.location.hash==='#wedding','skip changed hash');
 await verifySizes('en');
 await language('ms');
 await route('journey');
 check(heading().textContent==='Kisah kita, bersama.'&&document.querySelector('.preview-note').textContent.includes('Dalam pembangunan')&&document.querySelector('.section-preview a[href="#more"]')?.textContent==='Lihat tarikh di Lagi','Malay placeholder');
 const appearance=document.querySelector('.theme-wrap .theme-button');check(appearance.getAttribute('aria-label')==='Paparan','Malay appearance name');appearance.click();await pause();
 check(document.querySelector('.theme-panel').getAttribute('aria-label')==='Pilihan paparan'&&document.querySelector('.theme-description').textContent==='Pilih tema pilihan anda.','Malay appearance panel');
 check(zoom().textContent==='Cubit untuk zum halaman'&&zoom().getAttribute('aria-checked')==='true','Malay zoom preference after navigation');
 frameElement.style.width='320px';frameElement.style.height='300px';root.style.fontSize='32px';await pause();
 const panel=document.querySelector('#appearance-panel');
 zoom().focus();zoom().scrollIntoView({block:'nearest'});await pause();
 const b=zoom().getBoundingClientRect();
 check(panel.scrollWidth<=panel.clientWidth+1&&b.left>=0&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1,'zoom switch reachable on a short screen at 200%');
 frameElement.style.width='390px';frameElement.style.height='820px';root.style.fontSize='';await pause();
 const options=[...document.querySelectorAll('.theme-option')].map(x=>x.textContent.trim());check(options.join(',')==='Sistem,Pearl,Midnight','theme names');
 document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));await pause();
 check(document.querySelector('.theme-panel').hidden&&document.activeElement===appearance,'appearance Escape focus');
 await route('more');
 const row=document.querySelectorAll('.more-row')[2];
 const openZoom=async()=>{
  row.click();
  return wait(()=>document.querySelector('dialog[open] [role="switch"]'),'More pinch switch');
 };
 const draft=await openZoom();
 check(draft.getAttribute('aria-checked')==='true'&&draft.textContent==='Cubit untuk zum halaman','same preference in More');
 draft.click();await pause();
 check(draft.getAttribute('aria-checked')==='false'&&root.dataset.pagePinch==='on','draft is local to sheet');
 document.querySelector('dialog[open] .more-dialog-close').click();
 await wait(()=>!document.querySelector('dialog[open]')&&document.activeElement===row,'cancel and focus');
 const restored=await openZoom();
 check(restored.getAttribute('aria-checked')==='true','cancel discards draft');
 restored.click();await pause();
 document.querySelector('dialog[open] .more-full').click();
 await wait(()=>!document.querySelector('dialog[open]')&&document.activeElement===row,'apply and focus');
 check(root.dataset.pagePinch==='off'&&zoom().getAttribute('aria-checked')==='false'&&localStorage.getItem('romantika.pagePinch')===null,'applied across Appearance controls');
 await verifySizes('ms');
 await language('en');
 check(writes.length===2,'unexpected profile mutations');
 check(!document.querySelector('.notification-bell'),'disabled notifications visible');
 result.textContent='C1_PASS';
}
if(window!==window.parent)run().catch(e=>{result.textContent='ERROR: '+e.message;});
