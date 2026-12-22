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
const position=()=>q('.journey-position')?.textContent;
const active=()=>q('.journey-slide[aria-hidden=false] img')?.getAttribute('src');
async function menu(){
 const trigger=q('.journey-options');trigger.focus();trigger.click();
 const sheet=await wait(()=>q('.settings-sheet[open] .journey-actions'),'open photo options');
 check(all('dialog[open]').length===1&&sheet.closest('dialog').contains(document.activeElement),'sheet focus');
 check(!sheet.textContent.includes('Delete')&&sheet.querySelector('.journey-edit-day')&&sheet.querySelector('.journey-add-to-day'),'shared actions without delete');
 for(const button of sheet.querySelectorAll('button'))check(button.offsetHeight>=44&&button.offsetWidth>=44,'option touch area');
 return sheet;
}
async function choose(selector){
 const sheet=await menu(),button=sheet.querySelector(selector);
 check(button,'action available '+selector);button.click();
 await wait(()=>!q('.settings-sheet[open]'),'sheet dismissed');
}
async function run(){
 await wait(()=>q('.journey-postcard'),'initial postcard');q('.journey-postcard').click();
 await wait(()=>q('.journey-stage'),'album');
 check(!q('.journey-pager,.journey-position,.journey-sync,.journey-gallery,.journey-album .journey-back'),'single photo is quiet');
 check(!q('.journey-actions,.journey-edit-caption,.journey-manage-photo,.journey-edit-day'),'actions collapsed');
 const options=q('.journey-options'),rect=options.getBoundingClientRect();
 check(q('.journey-album-head').contains(options)&&rect.width===44&&rect.height===44&&rect.left>innerWidth/2,'top right menu');
 check(options.contains(document.elementFromPoint(rect.left+22,rect.top+22)),'menu receives taps');
 check(q('.journey-album-footer #section-title time')?.dateTime===date,'untitled album displays its date');
 const partner=await menu();
 check(!partner.querySelector('.journey-edit-caption,.journey-manage-photo'),'partner controls hidden');
 partner.closest('dialog').dispatchEvent(new Event('cancel',{cancelable:true}));
 await wait(()=>!q('.settings-sheet[open]')&&document.activeElement===q('.journey-options'),'sheet cancel focus');
 await choose('.journey-add-to-day');await wait(()=>q('.journey-editor[open] input[type=file]'),'picker');
 check(q('#journey-sharing')?.textContent.includes('can’t delete')&&q('input[type=file]').getAttribute('aria-describedby')==='journey-sharing','disclosure before upload');
 check(q('input[type=file]').multiple,'multiple picker');check(q('input[type=date]').value===date&&q('input[type=date]').disabled,'same date fixed');
 const canvas=document.createElement('canvas');canvas.width=32;canvas.height=24;const ctx=canvas.getContext('2d');ctx.fillStyle='#9a6981';ctx.fillRect(0,0,32,24);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));const dt=new DataTransfer();dt.items.add(new File([blob],'one.png',{type:'image/png'}));dt.items.add(new File([blob],'two.png',{type:'image/png'}));
 const picker=q('input[type=file]');picker.files=dt.files;picker.dispatchEvent(new Event('change',{bubbles:true}));
 await wait(()=>all('.journey-upload-list canvas').length===2,'thumbnail queue');
 const chooseFiles=files=>{const batch=new DataTransfer();files.forEach(f=>batch.items.add(f));picker.files=batch.files;picker.dispatchEvent(new Event('change',{bubbles:true}))};
 const extra=i=>new File([blob],'extra'+i+'.png',{type:'image/png'});
 chooseFiles(Array.from({length:11},(_,i)=>extra(i)));
 await wait(()=>q('.upload-panel [role=alert]'),'reject over 12');
 check(all('.upload-remove').length===2,'invalid batch preserves existing selection');
 chooseFiles([extra(0)]);
 await wait(()=>all('.upload-remove').length===3,'append to selection');
 check(attempts.length===0&&all('.upload-remove').every(b=>b.clientWidth>=44&&b.clientHeight>=44),'local only before save');
 for(const width of [320,390,430]){
  frameElement.style.width=width+'px';await pause();
  const panel=q('.journey-editor[open]');
  check(panel.scrollWidth<=panel.clientWidth+1,'uploader reflow '+width);
 }
 frameElement.style.width='390px';
 all('.upload-remove')[2].click();
 await wait(()=>all('.journey-upload-list li').length===2,'remove selection');
 check(!q('.upload-panel [role=alert]')&&attempts.length===0,'selection is local');
 q('.journey-editor button[type=submit]').click();
 await wait(()=>q('.journey-editor [role=alert]')&&!q('.journey-editor button[type=submit]').disabled,'partial failure');
 check(attempts.length===2,'sequential attempts');check(q('.journey-editor [role=status]').textContent.includes('1 / 2'),'confirmed count only');
 check(!q('.upload-remove,.upload-picker')&&all('.upload-check').length===1&&all('.upload-retry').length===1,'retry only unconfirmed');
 q('.upload-retry').click();
 await wait(()=>q('.journey-editor [role=status]')?.textContent.includes('2 / 2'),'retry success');
 check(all('.upload-check').length===2&&q('.upload-success')&&!q('.upload-retry'),'completion');
 check(attempts.length===3&&attempts[2]===attempts[1],'retry key retained');
 q('.journey-editor .journey-add').click();await wait(()=>!q('.journey-editor[open]')&&position()==='1/3','refresh confirmed album');
 check(!(await menu()).querySelector('.journey-edit-caption,.journey-manage-photo'),'new uploads never grant edits on partner photos');
 q('.settings-sheet[open] .romantika-sheet-close').click();await wait(()=>!q('.settings-sheet[open]'),'close options');
 await choose('.journey-edit-day');await wait(()=>q('.journey-editor[open] input:not([type])'),'day editor');
 inputValue(q('.journey-editor input'),'My stale draft');await pause();q('.journey-editor button[type=submit]').click();
 await wait(()=>q('.journey-editor [role=alert]'),'conflict');check(q('.journey-editor input').value==='My stale draft','draft retained');check(!q('.journey-editor button[type=submit]'),'cannot overwrite stale');
 q('.journey-editor .journey-add').click();await wait(()=>q('.memory-discard'),'confirm stale draft discard');
 q('.memory-discard .journey-back').click();await wait(()=>!q('.journey-editor[open]')&&q('#section-title').textContent==='Partner update','review partner update');
 await choose('.journey-edit-day');await wait(()=>q('.journey-editor[open] input'),'reopen editor');
 inputValue(q('.journey-editor input'),'Shared title');check(all('.memory-grid button').length===3,'visual cover choices');
 all('.memory-grid button')[1].click();await pause();check(all('.memory-grid button')[1].ariaPressed==='true','cover marked');
 q('.memory-auto').click();await pause();check(q('.memory-auto').ariaPressed==='true','automatic restored');
 all('.memory-grid button')[1].click();await pause();q('.journey-editor button[type=submit]').click();
 await wait(()=>!q('.journey-editor[open]')&&q('#section-title').textContent==='Shared title','saved album');
 q('.journey-next').click();await wait(()=>position()==='2/3','select own second photo');
 check(active()==='/api/journey/photo/'+key(2),'selected ID');
 await choose('.journey-edit-caption');await wait(()=>q('.journey-editor[open] textarea'),'caption editor');
 check(parseFloat(getComputedStyle(q('.journey-editor textarea')).fontSize)>=16,'caption field avoids small-input focus zoom');
 check(q('.memory-reference img').getAttribute('src')===active(),'editing correct photo');
 inputValue(q('.journey-editor textarea'),'My caption');await pause();
 check(q('.memory-body label').textContent.includes('10 / 500'),'caption counter');
 q('.memory-editor').dispatchEvent(new Event('cancel',{cancelable:true}));
 await wait(()=>q('.memory-discard'),'confirm unsaved caption');
 q('.memory-discard .journey-add').click();await wait(()=>!q('.memory-discard'),'resume caption');
 check(q('.journey-editor textarea').value==='My caption','draft kept');
 q('.journey-editor button[type=submit]').click();
 await wait(()=>!q('.journey-editor[open]')&&all('.journey-caption').some(x=>x.textContent==='My caption'),'saved caption');
 check(position()==='2/3'&&document.activeElement===q('.journey-options'),'selection and focus after caption save');
 q('.journey-return').click();
 await wait(()=>q('.journey-postcard'),'trail restored');
 const cover=await wait(()=>{const img=q('.journey-cover img');return img?.complete&&img.naturalWidth>0?img:null},'updated cover must decode');
 check(cover.getAttribute('src')==='/api/journey/photo/'+key(2),'correct selected cover ID');
 check(cover.alt==='My caption','updated cover caption');
 // J5.5 launches with editing and movement only.
 q('.journey-postcard').click();await wait(()=>position()==='1/3','reopen for management');
 q('.journey-next').click();await wait(()=>position()==='2/3','my photo for management');
 await choose('.journey-manage-photo');await wait(()=>q('.journey-editor[open] input[type=date]'),'move editor');
 check(q('.memory-editor button[type=submit]').disabled,'same date rejected');
 inputValue(q('.journey-editor input[type=date]'),'2025-03-29');await pause();
 check(q('.memory-editor button[type=submit]').textContent.includes('29 March 2025'),'specific destination');
 q('.journey-editor .journey-add').click();
 await wait(()=>!q('.journey-editor[open]')&&position()==='2/2'&&active()==='/api/journey/photo/'+key(3),'move reflected on nearest remaining photo');
 check(!rows.some(r=>r.id===key(2)&&r.date===date),'photo moved');
 await choose('.journey-manage-photo');await wait(()=>q('.journey-editor[open] input[type=date]'),'move only');
 check(!q('.journey-editor input[type=checkbox],.journey-danger')&&!q('.journey-editor').textContent.includes('Delete photograph'),'no deletion control');
 q('.journey-editor .journey-back').click();await wait(()=>!q('.journey-editor[open]'),'cancel move');
 check(rows.length===3&&!patches.some(p=>p.action==='delete'),'every uploaded photo remains');
 q('.journey-album-head button').click();await wait(()=>all('.journey-postcard').length===2,'two memory dates');
 // Synthetic larger collection: bounded DOM and explicit access to more entries.
 const template=rows[0];rows=[...rows,...Array.from({length:60},(_,i)=>({...template,id:key(100+i),date:'2025-03-28'})),...Array.from({length:45},(_,i)=>({...template,id:key(200+i),date:new Date(Date.UTC(2025,3,i+1)).toISOString().slice(0,10)}))];
 // Respect the API page contract for this larger synthetic fixture.
 q('.journey-sync button').click();await wait(()=>all('.journey-postcard').length===36,'bounded trail');
 const newest=rows.map(row=>row.date).sort().at(-1);
 q('.journey-latest').click();
 await wait(()=>document.activeElement.querySelector('time')?.dateTime===newest&&document.activeElement.matches('.journey-postcard'),'focus latest date');
 check(all('.journey-postcard').length===36,'bounded latest trail');
 q('.journey-more-days').click();await wait(()=>all('.journey-postcard').length===47,'remaining dates');
 all('.journey-postcard')[0].click();await wait(()=>position()==='1/62','all 62 photos reachable');
 await choose('.journey-edit-day');await wait(()=>q('.memory-grid'),'large cover picker');
 check(all('.memory-grid button').length===12,'bounded first page');
 for(let i=0;i<5;i++){q('.memory-pages button:last-child').click();await pause()}
 check(all('.memory-grid button').length===2&&q('.memory-pages button:last-child').disabled,'last page accessible');
 q('.memory-editor header button').click();await wait(()=>!q('.memory-editor[open]'),'exit unchanged picker');
 const jump=key=>q('.journey-stage').dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key}));
 jump('End');await wait(()=>position()==='62/62','last photograph');
 check(active()==='/api/journey/photo/'+key(159),'correct last photo');
 check(all('.journey-slide').length<=3&&all('.journey-dots span').length<=5,'bounded slides and markers');
 jump('ArrowLeft');await wait(()=>position()==='61/62','back from last');
 check(all('.journey-slide').length===3,'only immediate neighbours');
 const before=active();rows.push({...template,id:key(50)});
 await choose('.journey-refresh-day');
 await wait(()=>position()==='62/63'&&active()===before,'refresh maintains photo ID after insert');
 check(!q('.journey-editor[open]'),'refresh does not open editor');
 return 'J3_PASS';
}
// Report through the parent (unmocked) fetch once the real browser work completes.
async function report(message){
 result.textContent=message;
 const response=await window.parent.fetch('/__journey_test_result',{method:'POST',headers:{'content-type':'text/plain'},body:message});
 if(!response.ok)throw Error('result delivery failed');
}
run().then(report,e=>report('ERROR: '+e.message+'; upload attempts='+attempts.length+'; editor='+Boolean(q('.journey-editor[open]'))+'; status='+(q('.journey-editor [role=status]')?.textContent??'none')));
