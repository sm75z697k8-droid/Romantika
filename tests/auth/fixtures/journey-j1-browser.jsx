import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {JourneyPage,groupJourneyPhotos} from '../../../src/features/journey/JourneyPage';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
const result=window.parent.document.getElementById('result'),host=document.getElementById('root');
const check=(v,m)=>{if(!v)throw Error(m)},q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],pause=()=>new Promise(r=>setTimeout(r,25));
async function wait(fn,msg){for(let i=0;i<100;i++){const v=fn();if(v)return v;await pause()}throw Error(msg)}
const image=n=>'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="220"><rect width="300" height="220" fill="#a7809c"/><text x="30" y="100" font-size="32">Synthetic '+n+'</text></svg>');
const photos=Array.from({length:8},(_,i)=>({id:'p'+i,date:i<6?'2026-12-12':'2025-03-28',src:image(i),alt:'Synthetic photograph '+i,author:i%2?'Synthetic partner':'Synthetic owner',caption:'Caption '+i}));
const days=[{date:'2026-12-12',title:'A day together',coverId:'p3',note:'Synthetic journal note'},{date:'2025-03-28',title:'The beginning'}];
let configure,adds=[];
function Fixture(){const [s,set]=useState({locale:'en',mode:'ready'});configure=set;return <JourneyPage locale={s.locale} photos={s.mode==='empty'?[]:photos} days={days} loading={s.mode==='loading'} onAdd={date=>adds.push(date??null)}/>;}
createRoot(host).render(<Fixture/>);
async function run(){
 check(groupJourneyPhotos([...photos,photos[0],{...photos[0],id:'bad',date:'2026-02-30'}],days).length===2,'one album per valid date');
 check(groupJourneyPhotos([...photos,photos[0]],days)[1].photos.length===6,'same-day photo grouping and dedupe');
 await wait(()=>all('.journey-postcard').length===2,'postcards');
 check(all('.journey-postcard time')[0].dateTime==='2025-03-28','chronology');
 check(all('.journey-cover img')[1].alt==='Synthetic photograph 3','chosen cover');
 const card=all('.journey-postcard')[1];card.focus();card.click();
 await wait(()=>all('.journey-thumb').length===6,'daily album');
 check(q('#section-title').textContent==='A day together','day title');
 check(document.activeElement===q('#section-title'),'album focus');
 check(all('.journey-author').some(e=>e.textContent.includes('Synthetic partner')),'partner photos');
 const thumb=all('.journey-thumb')[0];thumb.click();
 await wait(()=>q('dialog[open]'),'viewer opens');
 check(q('.journey-viewer-top span').textContent==='1 / 6','first photograph');
 q('.journey-viewer-controls button:last-child').click();
 await wait(()=>q('.journey-viewer-top span').textContent==='2 / 6','next photo');
 q('.journey-viewer-controls button:nth-child(2)').click();
 await wait(()=>q('.journey-viewer-image.zoomed'),'zoom');
 q('.journey-viewer-top button').click();
 await wait(()=>!q('dialog[open]'),'viewer closes');
 check(document.activeElement===thumb,'viewer return focus');
 q('.journey-add').click();check(adds[0]==='2026-12-12','add to same date');
 q('.journey-back').click();await wait(()=>all('.journey-postcard').length===2,'return trail');
 check(document.activeElement===all('.journey-postcard')[1],'postcard return focus');
 let cases=0;
 for(const locale of ['en','ms'])for(const width of [280,335,390,560,760])for(const scale of [1,2])for(const theme of ['light','dark']){
  configure(s=>({...s,locale}));frameElement.style.width=width+'px';host.style.width='100%';document.documentElement.style.fontSize=16*scale+'px';document.documentElement.dataset.theme=theme;await pause();
  const section=q('.journey-page'),ctx=[locale,width,scale,theme].join('/');
  check(window.innerWidth===width,'viewport '+ctx);check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'page overflow '+ctx);check(section.scrollWidth<=section.clientWidth+1,'trail overflow '+ctx);
  for(const e of all('.journey-postcard')){check(e.getBoundingClientRect().height>=44,'tap '+ctx);check(e.scrollWidth<=e.clientWidth+1,'postcard overflow '+ctx);const a=e.getBoundingClientRect(),b=e.querySelector('.journey-print').getBoundingClientRect();check(b.left>=a.left-1&&b.right<=a.right+1&&b.top>=a.top-1&&b.bottom<=a.bottom+1,'rotated print clearance '+ctx)}
  all('.journey-postcard')[1].click();await wait(()=>all('.journey-thumb').length===6,'album '+ctx);
  check(section.scrollWidth<=section.clientWidth+1,'album overflow '+ctx);check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'album page overflow '+ctx);
  q('.journey-back').click();await wait(()=>all('.journey-postcard').length===2,'return '+ctx);cases++;
 }
 configure(s=>({...s,mode:'empty'}));await wait(()=>q('.journey-empty'),'empty state');check(!q('.journey-postcard'),'empty has fake posts');
 configure(s=>({...s,mode:'loading'}));await wait(()=>q('.journey-loading'),'loading state');check(!q('.journey-add'),'loading add action');
 result.textContent='J1_PASS '+cases;
}
run().catch(e=>{result.textContent='ERROR: '+e.message});
