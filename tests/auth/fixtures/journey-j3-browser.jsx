import React from 'react';
import {createRoot} from 'react-dom/client';
import {JourneyRoute} from '../../../src/features/journey/JourneyRoute';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
const result=window.parent.document.getElementById('result'),root=document.getElementById('root'),q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)];
const check=(v,m)=>{if(!v)throw Error(m)},pause=()=>new Promise(r=>setTimeout(r,25));
async function wait(fn,msg){for(let i=0;i<600;i++){const v=fn();if(v)return v;await pause()}throw Error(msg)}
const key=n=>n.toString(16).padStart(64,'0'),date='2025-03-28';
let rows=[{id:key(1),date,author:'Synthetic partner',caption:'',revision:0,canEdit:0,title:'',note:'',coverId:null,dayRevision:0}],seen=new Map(),attempts=[],patches=[],failOnce=true,conflictOnce=true;
const reply=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
window.fetch=async(url,options={})=>{
 if(!String(url).startsWith('/api/journey'))throw Error('unexpected network');
 const method=options.method??'GET';
 if(method==='GET'){
  const sorted=[...rows].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  const cursor=new URL(String(url),location.origin).searchParams.get('after');
  const rest=cursor?sorted.filter(r=>r.date+':'+r.id>cursor):sorted,photos=rest.slice(0,100),last=photos.at(-1);
  return reply({photos,next:rest.length>100?last.date+':'+last.id:null});
 }
 if(method==='POST'){
  const requestKey=options.headers['x-journey-request'];attempts.push(requestKey);
  check(options.body.type==='image/jpeg','real canvas conversion');check(options.body.size>0,'jpeg bytes');
  if(attempts.length===2&&failOnce){failOnce=false;return reply({error:'upload_unconfirmed'},503)}
  if(!seen.has(requestKey)){const id=key(rows.length+1);seen.set(requestKey,id);rows.push({...rows[0],id,author:'Synthetic owner',canEdit:1})}
  return reply({id:seen.get(requestKey),date},201);
 }
 if(method==='PATCH'){
  const p=JSON.parse(options.body);patches.push(p);
  if(p.action==='day'){
   if(conflictOnce){conflictOnce=false;rows=rows.map(r=>({...r,title:'Partner update',dayRevision:1}));return reply({error:'memory_changed_or_not_permitted'},409)}
   check(p.expectedRevision===1,'fresh revision');rows=rows.map(r=>({...r,title:p.title,note:p.note,coverId:p.coverId,dayRevision:2}));return reply({saved:{revision:2}})
  }
  if(p.action==='move'){
   const row=rows.find(r=>r.id===p.id);
   check(row?.canEdit===1&&row.revision===p.expectedRevision,'own revision-checked lifecycle');
   const oldDate=row.date;
   rows=rows.map(r=>r.id===p.id?{...r,date:p.date,title:'',note:'',coverId:null,dayRevision:0,revision:r.revision+1}:r);
   rows=rows.map(r=>r.date===oldDate?{...r,coverId:r.coverId===p.id?null:r.coverId,dayRevision:r.dayRevision+1}:r);
   return reply({saved:{revision:p.expectedRevision+1}})
  }
  check(p.action==='caption'&&p.id===key(2)&&p.expectedRevision===0,'own caption');rows=rows.map(r=>r.id===p.id?{...r,caption:p.caption,revision:1}:r);return reply({saved:{revision:1}});
 }
 throw Error('unexpected method');
};
createRoot(root).render(<JourneyRoute locale="en"/>);
function inputValue(input,value){const setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set;setter.call(input,value);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}))}
async function run(){
 await wait(()=>q('.journey-postcard'),'initial postcard');q('.journey-postcard').click();
 await wait(()=>q('.journey-thumb'),'album');check(all('.journey-edit-caption').length===0,'partner caption hidden');
 q('.journey-add').click();await wait(()=>q('.journey-editor[open] input[type=file]'),'picker');
 check(q('#journey-sharing')?.textContent.includes('can’t delete')&&q('input[type=file]').getAttribute('aria-describedby')==='journey-sharing','disclosure before upload');
 check(q('input[type=file]').multiple,'multiple picker');check(q('input[type=date]').value===date&&q('input[type=date]').disabled,'same date fixed');
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=24;const ctx=canvas.getContext('2d');ctx.fillStyle='#9a6981';ctx.fillRect(0,0,32,24);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const dt=new DataTransfer();dt.items.add(new File([blob],'one.png',{type:'image/png'}));dt.items.add(new File([blob],'two.png',{type:'image/png'}));
 const picker=q('input[type=file]');picker.files=dt.files;picker.dispatchEvent(new Event('change',{bubbles:true}));
 await wait(()=>all('.journey-upload-list li').length===2,'queue');
 q('.journey-editor button[type=submit]').click();
 await wait(()=>q('.journey-editor [role=alert]')&&!q('.journey-editor button[type=submit]').disabled,'partial failure');
 check(attempts.length===2,'sequential attempts');check(q('.journey-editor [role=status]').textContent.includes('1 / 2'),'confirmed count only');
 q('.journey-editor button[type=submit]').click();
 await wait(()=>q('.journey-editor [role=status]')?.textContent.includes('2 / 2'),'retry success');
 check(attempts.length===3&&attempts[2]===attempts[1],'retry key retained');
 q('.journey-editor .journey-add').click();await wait(()=>!q('.journey-editor[open]')&&all('.journey-thumb').length===3,'refresh confirmed album');
 check(all('.journey-edit-caption').length===2,'own captions only');
 q('.journey-edit-day').click();await wait(()=>q('.journey-editor[open] input:not([type])'),'day editor');
 inputValue(q('.journey-editor input'),'My stale draft');await pause();q('.journey-editor button[type=submit]').click();
 await wait(()=>q('.journey-editor [role=alert]'),'conflict');check(q('.journey-editor input').value==='My stale draft','draft retained');check(!q('.journey-editor button[type=submit]'),'cannot overwrite stale');
 q('.journey-editor .journey-add').click();await wait(()=>!q('.journey-editor[open]')&&q('#section-title').textContent==='Partner update','review partner update');
 q('.journey-edit-day').click();await wait(()=>q('.journey-editor[open] input'),'reopen editor');
 inputValue(q('.journey-editor input'),'Shared title');inputValue(q('.journey-editor select'),key(2));await pause();q('.journey-editor button[type=submit]').click();
 await wait(()=>!q('.journey-editor[open]')&&q('#section-title').textContent==='Shared title','saved album');
 q('.journey-edit-caption').click();await wait(()=>q('.journey-editor[open] textarea'),'caption editor');
 inputValue(q('.journey-editor textarea'),'My caption');await pause();q('.journey-editor button[type=submit]').click();
 await wait(()=>!q('.journey-editor[open]')&&all('.journey-caption').some(x=>x.textContent==='My caption'),'saved caption');
 q('.journey-back:not(.journey-edit-day):not(.journey-edit-caption)').closest('.journey-album-head')?.querySelector('button')?.click();
 // The sync control precedes the album back button, select within the album explicitly.
 if(q('.journey-album-head'))q('.journey-album-head button').click();
 await wait(()=>q('.journey-postcard'),'trail restored');
 const cover=await wait(()=>{const img=q('.journey-cover img');return img?.complete&&img.naturalWidth>0?img:null},'updated cover must decode');
 check(cover.getAttribute('src')==='/api/journey/photo/'+key(2),'correct selected cover ID');
 check(cover.alt==='My caption','updated cover caption');
 // J5.5 launches with editing and movement only.
 q('.journey-postcard').click();await wait(()=>all('.journey-thumb').length===3,'reopen for management');
 check(all('.journey-manage-photo').length===2,'only uploader management');
 q('.journey-manage-photo').click();await wait(()=>q('.journey-editor[open] input[type=date]'),'move editor');
 inputValue(q('.journey-editor input[type=date]'),'2025-03-29');await pause();
 q('.journey-editor .journey-add').click();
 await wait(()=>!q('.journey-editor[open]')&&all('.journey-thumb').length===2,'move reflected');
 check(!rows.some(r=>r.id===key(2)&&r.date===date),'photo moved');
 q('.journey-manage-photo').click();await wait(()=>q('.journey-editor[open] input[type=date]'),'move only');
 check(!q('.journey-editor input[type=checkbox],.journey-danger')&&!q('.journey-editor').textContent.includes('Delete photograph'),'no deletion control');
 q('.journey-editor .journey-back').click();await wait(()=>!q('.journey-editor[open]'),'cancel move');
 check(rows.length===3&&!patches.some(p=>p.action==='delete'),'every uploaded photo remains');
 q('.journey-album-head button').click();await wait(()=>all('.journey-postcard').length===2,'two memory dates');
 // Synthetic larger collection: bounded DOM and explicit access to more entries.
 const template=rows[0];rows=[...rows,...Array.from({length:60},(_,i)=>({...template,id:key(100+i),date:'2025-03-28'})),...Array.from({length:45},(_,i)=>({...template,id:key(200+i),date:new Date(Date.UTC(2025,3,i+1)).toISOString().slice(0,10)}))];
 // Respect the API page contract for this larger synthetic fixture.
 q('.journey-sync button').click();await wait(()=>all('.journey-postcard').length===36,'bounded trail');
 q('.journey-more-days').click();await wait(()=>all('.journey-postcard').length===47,'remaining dates');
 all('.journey-postcard')[0].click();await wait(()=>all('.journey-thumb').length===48,'bounded gallery');
 q('.journey-more-photos').click();await wait(()=>all('.journey-thumb').length===62,'remaining photos');
 return 'J3_PASS';
}
// Report through the parent (unmocked) fetch once the real browser work completes.
async function report(message){
 result.textContent=message;
 const response=await window.parent.fetch('/__journey_test_result',{method:'POST',headers:{'content-type':'text/plain'},body:message});
 if(!response.ok)throw Error('result delivery failed');
}
run().then(report,e=>report('ERROR: '+e.message+'; upload attempts='+attempts.length+'; editor='+Boolean(q('.journey-editor[open]'))+'; status='+(q('.journey-editor [role=status]')?.textContent??'none')));
