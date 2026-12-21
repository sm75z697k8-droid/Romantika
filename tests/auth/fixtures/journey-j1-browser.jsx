import React,{useState} from 'react';
import {usePageGestures} from '../../../src/features/appearance/PageZoom';
import {createRoot} from 'react-dom/client';
import {JourneyPage,groupJourneyPhotos} from '../../../src/features/journey/JourneyPage';
import '../../../src/styles/tokens.css';
import '../../../src/styles/base.css';
import '../../../src/app/shell.css';
import {fillsPhotoFrame} from '../../../src/features/journey/JourneyAlbum';
const result=window.parent.document.getElementById('result'),host=document.getElementById('root');
const check=(v,m)=>{if(!v)throw Error(m)},q=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],pause=()=>new Promise(r=>setTimeout(r,25));
async function wait(fn,msg){for(let i=0;i<100;i++){const v=fn();if(v)return v;await pause()}throw Error(msg)}
const image=n=>{
 const [w,h]=n===1?[400,800]:n===2?[400,400]:[300,220];
 return 'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'"><rect width="100%" height="100%" fill="'+(n===1?'#f2efec':'#a7809c')+'"/><text x="30" y="100" font-size="28">Synthetic '+n+'</text></svg>');
};
const photos=Array.from({length:8},(_,i)=>({id:'p'+i,date:i<6?'2026-12-12':'2025-03-28',src:image(i),alt:'Synthetic photograph '+i,author:i%2?'Synthetic partner':'Synthetic owner',caption:'Caption '+i}));
const days=[{date:'2026-12-12',title:'A day together',coverId:'p3',note:'Synthetic journal note'},{date:'2025-03-28',title:'The beginning'}];
let configure,adds=[];
function Fixture(){usePageGestures();const [s,set]=useState({locale:'en',mode:'ready'});configure=set;return <div className="app-shell">
  <header className="app-header">Synthetic header</header><aside className="desktop-sidebar">Synthetic sidebar</aside>
  <main className="preview-stage"><JourneyPage locale={s.locale} photos={s.mode==='empty'?[]:s.mode==='long'?photos.map(p=>({...p,caption:'Long text '.repeat(50)})):photos}
    days={s.mode==='long'?days.map(d=>({...d,note:'Long album story '.repeat(100)})):days} loading={s.mode==='loading'} onAdd={date=>adds.push(date??null)}/></main>
  <div className="bottom-page-scrim" aria-hidden="true"/><nav className="bottom-nav">Synthetic dock</nav>
 </div>;}
createRoot(host).render(<Fixture/>);
async function run(){
 check(fillsPhotoFrame(.5,.5)&&fillsPhotoFrame(.5,.65)&&!fillsPhotoFrame(.5,.7)&&!fillsPhotoFrame(1.5,.5)&&!fillsPhotoFrame(0,.5),'adaptive crop limit');
 check(groupJourneyPhotos([...photos,photos[0],{...photos[0],id:'bad',date:'2026-02-30'}],days).length===2,'one album per valid date');
 check(groupJourneyPhotos([...photos,photos[0]],days)[1].photos.length===6,'same-day photo grouping and dedupe');
 await wait(()=>all('.journey-postcard').length===2,'postcards');
 check(all('.journey-postcard time')[0].dateTime==='2025-03-28','chronology');
 check(all('.journey-cover img')[1].alt==='Synthetic photograph 3','chosen cover');
 const card=all('.journey-postcard')[1];card.focus();card.click();
 await wait(()=>q('.journey-stage'),'daily album');
 check(getComputedStyle(q('.app-header')).display==='none'&&getComputedStyle(q('.bottom-nav')).display==='none'&&getComputedStyle(q('.desktop-sidebar')).display==='none','shell hidden');
 check(q('#section-title').textContent==='A day together','day title');
 check(document.activeElement===q('#section-title'),'album focus');
 const visible=()=>q('.journey-slide[aria-hidden=false] img');
 const current=()=>q('.journey-position').textContent;
 const stage=q('.journey-stage'),key=name=>stage.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:name}));
 check(visible().alt==='Synthetic photograph 0'&&current()==='1/6','first photo');
 await wait(()=>visible().naturalWidth>0,'first photo loaded');
 check(getComputedStyle(visible()).objectFit==='contain','landscape photo stays whole on phone');
 const originalFrame=stage.getBoundingClientRect();
 check(originalFrame.top===0&&originalFrame.left===0&&originalFrame.height===innerHeight&&originalFrame.width===innerWidth,'edge-to-edge viewport');
 const top=q('.journey-album-head').getBoundingClientRect(),bottom=q('.journey-album-footer').getBoundingClientRect();
 check(top.top===0&&bottom.bottom===innerHeight&&bottom.top>top.bottom,'top and bottom overlays');
 check(q('.journey-album-head').contains(q('.journey-author'))&&q('.journey-album-footer').contains(q('#section-title'))&&q('.journey-album-footer').contains(q('.journey-caption')),'sketch placement');
 check(q('.journey-author-line').textContent.startsWith('Added by'),'accessible uploader label');
 check(getComputedStyle(q('.journey-author-line')).fontSize==='14px'&&getComputedStyle(q('.journey-caption')).fontSize==='15px'&&getComputedStyle(q('#section-title')).fontSize==='28px','phone text sizes');
 check(!q('.journey-gallery,.journey-thumb')&&all('.journey-slide').length===2,'one preview, one neighbour');
 check(q('.journey-initial').textContent==='S'&&!q('.journey-caption-row button'),'initial and unclipped short caption');
 q('.journey-story').click();await wait(()=>q('.settings-sheet[open]'),'story opens');
 check(q('.journey-note').textContent==='Synthetic journal note','album note');
 q('.settings-sheet .romantika-sheet-close').click();
 await wait(()=>!q('dialog[open]')&&document.activeElement===q('.journey-story'),'story returns focus');
 function drag(dx,dy,cancel=false){
  const pointer=(name,x,y)=>stage.dispatchEvent(new PointerEvent(name,{bubbles:true,isPrimary:true,pointerType:'touch',pointerId:9,clientX:x,clientY:y}));
  pointer('pointerdown',130,80);pointer('pointermove',130+dx,80+dy);pointer(cancel?'pointercancel':'pointerup',130+dx,80+dy);
 }
 const pointer=(surface,name,id,x,y)=>surface.dispatchEvent(new PointerEvent('pointer'+name,
  {bubbles:true,isPrimary:id===1,pointerType:'touch',pointerId:id,clientX:x,clientY:y}));
 function pinch(surface,spread){
  pointer(surface,'down',1,120,380);pointer(surface,'down',2,200,380);
  pointer(surface,'move',1,160-spread,380);pointer(surface,'move',2,160+spread,380);
  pointer(surface,'up',2,160+spread,380);
  pointer(surface,'move',1,160-spread-160,390);pointer(surface,'up',1,160-spread-160,390);
  surface.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}));
 }
 const transform=img=>new DOMMatrix(getComputedStyle(img).transform);
 const bounds=selector=>JSON.stringify(all(selector).map(el=>el.getBoundingClientRect().toJSON()));
 const chrome='.journey-author-line,#section-title,.journey-caption,.journey-pager';
 const fixed=bounds(chrome);
 check(getComputedStyle(stage).touchAction==='none'&&getComputedStyle(q('.journey-album-details')).touchAction==='pan-y','separate gesture ownership');
 pinch(stage,80);await wait(()=>stage.classList.contains('zoomed'),'pinch');
 // The visible area now excludes the header and footer. A 2× landscape
 // image can extend past this area, so vertical panning stops at its edge.
 const area=visible().parentElement.getBoundingClientRect();
 const limitY=Math.max(0,area.width*220/300-area.height/2);
 const expectedY=Math.min(limitY,Math.max(-limitY,area.y+area.height/2-380)+10);
 check(transform(visible()).a===2&&transform(visible()).e===-125&&Math.abs(transform(visible()).f-expectedY)<.1,'pinch anchor and bounded remaining finger pan');
 check(current()==='1/6'&&bounds(chrome)===fixed&&!q('dialog[open]'),'no swipe, overlay movement or ghost tap');
 check(getComputedStyle(q('.journey-slide[aria-hidden=true] img')).transform==='none','only active image transforms');
 key('ArrowLeft');await pause();check(transform(visible()).e===-77,'keyboard pan');
 drag(-300,0);await pause();check(transform(visible()).e===-195&&current()==='1/6','clamped pan without swipe');
 pinch(stage,160);await pause();check(transform(visible()).a===4,'maximum zoom');
 pinch(stage,8);await wait(()=>!stage.classList.contains('zoomed'),'pinch back to fit');
 check(getComputedStyle(visible()).transform==='none'&&bounds(chrome)===fixed,'image and text restored');
 const caption=q('.journey-caption');
 check(!caption.dispatchEvent(new Event('gesturestart',{cancelable:true,bubbles:true})),'WebKit pinch guard on caption');
 check(caption.dispatchEvent(new TouchEvent('touchmove',{cancelable:true,bubbles:true})),'caption scroll remains native');
 key('+');await wait(()=>stage.classList.contains('zoomed'),'keyboard zoom');
 key('Escape');await wait(()=>!stage.classList.contains('zoomed'),'escape resets image before leaving album');
 drag(-95,4);await wait(()=>current()==='2/6','swipe forward');
 await wait(()=>q('.journey-slide[aria-hidden=false]').dataset.fit==='fill','portrait uses full frame');
 const nextFrame=stage.getBoundingClientRect();
 check(nextFrame.width===originalFrame.width&&nextFrame.height===originalFrame.height,'stable canvas on swipe');
 check(q('.journey-author').textContent.includes('Synthetic partner')&&q('.journey-caption').textContent==='Caption 1','active byline only');
 check(all('.journey-slide').length===3&&all('.journey-slide[aria-hidden=false]').length===1,'neighbours hidden');
 drag(-12,3);drag(-95,120);drag(-95,4,true);await pause();
 check(current()==='2/6'&&!q('dialog[open]'),'small, vertical and cancelled drags');
 drag(90,-2);await wait(()=>current()==='1/6','swipe back');
 drag(95,0);await pause();check(current()==='1/6','clamp first');
 key('End');await wait(()=>current()==='6/6','last via keyboard');
 key('ArrowRight');await pause();check(current()==='6/6','clamp last');
 key('ArrowLeft');await wait(()=>current()==='5/6','keyboard arrow');
 key('Home');await wait(()=>current()==='1/6','first via keyboard');
 q('.journey-next').click();await wait(()=>current()==='2/6','next button');
 q('.journey-prev').click();await wait(()=>current()==='1/6','previous button');
 stage.focus();stage.click();
 await wait(()=>q('.journey-album-head').inert&&q('.journey-album-footer').inert,'controls hidden');
 check(!q('dialog[open]')&&visible().getBoundingClientRect().height===innerHeight,'unobstructed complete frame');
 drag(-96,0);await wait(()=>current()==='2/6','quiet swipe');
 check(q('.journey-album-head').inert&&getComputedStyle(visible()).objectFit==='contain','quiet mode persists without cropping');
 key('Escape');await wait(()=>!q('.journey-album-head').inert,'escape restores controls');
 key('Home');await wait(()=>current()==='1/6','return to first');
 q('.journey-expand').click();
 await wait(()=>q('dialog[open]'),'viewer opens');
 check(q('.journey-viewer-top span').textContent==='1 / 6','first photograph');
 const complete=q('.journey-viewer-image'),controls='.journey-viewer-top,.journey-byline,.journey-viewer-controls';
 await wait(()=>complete.querySelector('img').naturalWidth>0,'viewer image');
 const originalControls=bounds(controls);
 pinch(complete,80);await wait(()=>q('.journey-viewer-image.zoomed'),'complete-frame pinch');
 check(bounds(controls)===originalControls&&transform(complete.querySelector('img')).a===2,'viewer text and buttons anchored');
 check(q('.journey-viewer-controls button:nth-child(2)').ariaPressed==='true','zoom state synced');
 q('.journey-viewer-controls button:last-child').click();
 await wait(()=>q('.journey-viewer-top span').textContent==='2 / 6','next photo');
 check(!q('.zoomed')&&q('.journey-viewer-controls button:nth-child(2)').ariaPressed==='false','new photo resets zoom');
 await wait(()=>q('.journey-viewer-image img').naturalWidth>0,'next viewer image');
 q('.journey-viewer-controls button:nth-child(2)').click();
 await wait(()=>q('.journey-viewer-image.zoomed'),'zoom');
 q('.journey-viewer-top button').click();
 await wait(()=>!q('dialog[open]'),'viewer closes');
 check(document.activeElement===q('.journey-expand'),'viewer return focus');
 check(current()==='2/6'&&visible().alt==='Synthetic photograph 1','full screen keeps place');
 q('.journey-expand').click();await wait(()=>q('.journey-viewer[open]'),'reopen');
 check(q('.journey-viewer-top span').textContent==='2 / 6'&&!q('.zoomed'),'reopen current, zoom reset');
 q('.journey-viewer-top button').click();await wait(()=>!q('dialog[open]'),'close again');
 q('.journey-add').click();check(adds[0]==='2026-12-12','add to same date');
 q('.journey-return').click();await wait(()=>all('.journey-postcard').length===2,'return trail');
 check(document.activeElement===all('.journey-postcard')[1],'postcard return focus');
 check(caption.dispatchEvent(new Event('gesturestart',{bubbles:true,cancelable:true})),'album gesture listener removed');
 check(getComputedStyle(q('.app-header')).display!=='none'&&getComputedStyle(q('.bottom-nav')).display!=='none','shell restored');
 configure(s=>({...s,mode:'long'}));await pause();
 all('.journey-postcard')[1].click();await wait(()=>q('.journey-album-details'),'long caption album');
 const details=q('.journey-album-details');
 const more=await wait(()=>q('.journey-caption-row button'),'long caption action');
 check(more.ariaExpanded==='false'&&q('.journey-caption').clientHeight<=46,'two line preview');
 more.click();await wait(()=>more.ariaExpanded==='true'&&details.scrollHeight>details.clientHeight,'long caption scroll');
 more.click();await wait(()=>more.ariaExpanded==='false','collapse');
 more.click();await wait(()=>more.ariaExpanded==='true','expand again');
 check(q('.journey-album-footer').getBoundingClientRect().bottom===innerHeight,'footer stays reachable');
 details.scrollTop=details.scrollHeight;check(details.scrollTop>0,'story remains reachable');
 q('.journey-next').click();await wait(()=>current()==='2/6','next long caption');
 check(details.scrollTop===0&&q('.journey-caption-row button').ariaExpanded==='false','new caption resets details scroll');
 q('.journey-stage').dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,key:'Escape'}));await wait(()=>all('.journey-postcard').length===2,'escape from long caption album');
 configure(s=>({...s,mode:'ready'}));await pause();
 let cases=0;
 for(const locale of ['en','ms'])for(const width of [280,320,335,375,390,402,420,430,560,768,874,1024,1440])for(const scale of [1,2])for(const theme of ['light','dark']){
  configure(s=>({...s,locale}));frameElement.style.width=width+'px';frameElement.style.height=(width===874?402:width===420?912:820)+'px';host.style.width='100%';document.documentElement.style.fontSize=16*scale+'px';document.documentElement.dataset.theme=theme;await pause();
  const section=q('.journey-page'),ctx=[locale,width,scale,theme].join('/');
  check(window.innerWidth===width,'viewport '+ctx);check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'page overflow '+ctx);check(section.scrollWidth<=section.clientWidth+1,'trail overflow '+ctx);
  check(q('.journey-latest').textContent===(locale==='ms'?'Terkini':'Latest'),'localized latest '+ctx);
  for(const e of all('.journey-shortcuts button'))check(e.clientHeight>=44&&e.scrollWidth<=e.clientWidth+1,'shortcut size '+ctx);
  for(const e of all('.journey-postcard')){check(e.getBoundingClientRect().height>=44,'tap '+ctx);check(e.scrollWidth<=e.clientWidth+1,'postcard overflow '+ctx);const a=e.getBoundingClientRect(),b=e.querySelector('.journey-print').getBoundingClientRect();check(b.left>=a.left-1&&b.right<=a.right+1&&b.top>=a.top-1&&b.bottom<=a.bottom+1,'rotated print clearance '+ctx)}
  all('.journey-postcard')[1].click();await wait(()=>q('.journey-stage'),'album '+ctx);
  const frame=q('.journey-stage'),image=visible();
  await wait(()=>image.complete&&image.naturalWidth>0,'image decode '+ctx);
  check(all('.journey-slide[aria-hidden=false]').length===1,'one active image '+ctx);
  const expected=fillsPhotoFrame(image.naturalWidth/image.naturalHeight,frame.clientWidth/frame.clientHeight)?'cover':'contain';
  await wait(()=>getComputedStyle(image).objectFit===expected,'adaptive fit '+ctx);
  check(frame.clientWidth===window.innerWidth&&frame.clientHeight===window.innerHeight,'full viewport '+ctx);
  const head=q('.journey-album-head').getBoundingClientRect(),foot=q('.journey-album-footer').getBoundingClientRect();
  check(head.top===0&&foot.bottom===window.innerHeight&&head.bottom<foot.top,'overlay separation '+ctx);
  check(getComputedStyle(q('.app-header')).display==='none'&&getComputedStyle(q('.bottom-page-scrim')).display==='none','shell tucked away '+ctx);
  const region=q('.journey-album-details');
  check(region.clientHeight>0&&region.scrollWidth<=region.clientWidth+1,'readable text region '+ctx);
  check(frame.contains(document.elementFromPoint(innerWidth/2,(head.bottom+foot.top)/2)),'canvas receives taps '+ctx);
  // Screen coordinates prove a tap within the top control, middle stage and
  // bottom arrows reaches that control rather than a hidden part of the shell.
  for(const control of [q('.journey-return'),q('.journey-next')]){
   const r=control.getBoundingClientRect(),target=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
   check(control.contains(target),'overlay tap target '+ctx);
  }
  check(q('.journey-next').ariaLabel===(locale==='ms'?'Gambar seterusnya':'Next photograph'),'translated action '+ctx);
  for(const b of all('.journey-album button:not(dialog *)'))check(b.offsetWidth>=44&&b.offsetHeight>=44,'album tap '+ctx);
  const box=frame.getBoundingClientRect(),picture=image.getBoundingClientRect();
  check(Math.abs(box.left-picture.left)<=1&&Math.abs(box.right-picture.right)<=1,'active image centered '+ctx);
  check(getComputedStyle(frame).transitionDuration==='0s','reduced motion '+ctx);
  check(section.scrollWidth<=section.clientWidth+1,'album overflow '+ctx);check(document.documentElement.scrollWidth<=document.documentElement.clientWidth+1,'album page overflow '+ctx);
  q('.journey-return').click();await wait(()=>all('.journey-postcard').length===2,'return '+ctx);cases++;
 }
 configure(s=>({...s,mode:'empty'}));await wait(()=>q('.journey-empty'),'empty state');check(!q('.journey-postcard,.journey-latest'),'empty has fake posts');
 configure(s=>({...s,mode:'loading'}));await wait(()=>q('.journey-loading'),'loading state');check(!q('.journey-add'),'loading add action');
 result.textContent='J1_PASS '+cases;
}
if(window!==window.parent)run().catch(e=>{result.textContent='ERROR: '+e.message});
