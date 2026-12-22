import assert from 'node:assert/strict';
import {withMobileTouch} from './mobile-touch.mjs';

export async function checkJourneyTouch(chrome,dir,url){
 await withMobileTouch(chrome,dir,url,async({read,until,pinch,tap,scale,send})=>{
  for(const mode of ['off','on']){
   if(mode==='on'){
    await read("localStorage.setItem('romantika.pagePinch','true')");
    await send('Page.reload');
   }
   await until("document.documentElement?.dataset.pagePinch==='"+mode+"'","album gesture preference "+mode);
   await until("document.querySelectorAll('.journey-postcard').length===2",'phone trail');
   await read("document.querySelectorAll('.journey-postcard')[1].click()");
   await until("document.querySelector('.journey-stage img')?.naturalWidth>0",'phone image');
   const tapControl=async selector=>{
    const bounds=await read("document.querySelector("+JSON.stringify(selector)+").getBoundingClientRect().toJSON()");
    await tap(bounds.x+bounds.width/2,bounds.y+bounds.height/2);
   };
   await tapControl('.journey-story');
   await until("!!document.querySelector('dialog[open] .romantika-sheet-close')",'story opens by touch');
   await until("document.querySelector('dialog[open]').getAnimations().every(a=>a.playState!=='running')",'story sheet settled');
   await tapControl('dialog[open] .romantika-sheet-close');
   await until("!document.querySelector('dialog[open]')&&document.activeElement.matches('.journey-story')",'touch close restores focus');
   assert.equal(await read("getComputedStyle(document.activeElement).outlineStyle"),'none','no touch rectangle');
   assert.equal(await read("document.documentElement.hasAttribute('data-pointer-focus')"),true);
   for(const type of ['keyDown','keyUp'])await send('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
   await until("document.activeElement.matches('.journey-album button:focus-visible:not(.journey-story)')",'keyboard navigation resumes');
   assert.equal(await read("getComputedStyle(document.activeElement).outlineStyle"),'solid','keyboard outline preserved');
   const caption="document.querySelector('.journey-caption').getBoundingClientRect()";
   const box=await read(caption+'.toJSON()');
   assert.equal(await scale(),1);
   await pinch(box.y+box.height/2);
   assert.equal(await scale(),1,'caption pinch must not zoom page');
   assert.equal(await read("!!document.querySelector('.zoomed')"),false,'caption cannot zoom a photo');
   await pinch(380);
   await until("!!document.querySelector('.journey-stage.zoomed')",'touch pinch zooms photograph');
   assert.equal(await scale(),1,'photo pinch must not zoom page');
   assert.deepEqual(await read(caption+'.toJSON()'),box,'caption stays still');
   await tap();await tap();
   await until("!document.querySelector('.zoomed,dialog[open]')",'double tap resets');
   await tap();await tap();
   await until("!!document.querySelector('.journey-stage.zoomed')",'double tap enlarges photo');
   assert.equal(await scale(),1,'double tap stays inside photo');
   await tap();await tap();
   await until("!document.querySelector('.zoomed,dialog[open]')",'second double tap resets');
   await tap();
   await until("document.querySelector('.journey-album-footer').inert",'single tap hides controls');
   await tap();
   await until("!document.querySelector('.journey-album-footer').inert",'single tap restores controls');
   await read("document.querySelector('.journey-expand').click()");
   await until("document.querySelector('dialog[open] img')?.naturalWidth>0",'expand opens full view');
   await pinch(380);
   await until("!!document.querySelector('.journey-viewer-image.zoomed')",'full photo accepts pinch');
   assert.equal(await scale(),1,'complete view keeps viewport fixed');
   assert.equal(await read("document.querySelector('.journey-viewer-top span').textContent"),'1 / 6');
  }
 });
}
