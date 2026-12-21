// Synthetic, top-level mobile page: script-dispatched PointerEvents alone cannot
// tell us whether the browser would also zoom its visual viewport.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

export async function checkJourneyTouch(chrome,dir,url){
 // An isolated Chrome process on a private pipe, no debugging port or real profile.
 const child=spawn(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu',
  '--disable-background-networking','--no-first-run','--remote-debugging-pipe','--user-data-dir='+dir,'about:blank'],
  {stdio:['ignore','ignore','ignore','pipe','pipe']});
 let sequence=0,buffer='',sessionId;
 const pending=new Map();
 child.stdio[4].setEncoding('utf8').on('data',chunk=>{
  const parts=(buffer+chunk).split('\0');
  buffer=parts.pop();
  for(const packet of parts){
   if(!packet)continue;
   const {id,result,error}=JSON.parse(packet);
   const done=pending.get(id);
   if(done){pending.delete(id);done(error,result)}
  }
 });
 const send=(method,params={})=>new Promise((resolve,reject)=>{
  const id=++sequence;
  const timeout=setTimeout(()=>{pending.delete(id);reject(Error('Timeout: '+method))},8000);
  pending.set(id,(error,result)=>{clearTimeout(timeout);if(error)reject(Error(method+' '+error.message));else resolve(result)});
  child.stdio[3].write(JSON.stringify({id,method,params,sessionId})+'\0');
 });
 const read=async expression=>{
  const {result,exceptionDetails}=await send('Runtime.evaluate',{expression,returnByValue:true});
  if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text);
  return result.value;
 };
 const until=async(expression,label)=>{
  for(let i=0;i<100;i++){if(await read(expression))return;await delay(30)}
  throw Error(label);
 };
 const touch=(type,...points)=>send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([x,y],i)=>({x,y,id:i+1}))});
 async function pinch(y){
  await touch('touchStart',[155,y],[235,y]);
  for(const d of [55,70,85,100])await touch('touchMove',[195-d,y],[195+d,y]);
  await touch('touchEnd');await delay(100);
 }
 async function tap(){await touch('touchStart',[195,380]);await touch('touchEnd')}
 const scale=()=>read('visualViewport.scale');
 try{
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:820,deviceScaleFactor:2,mobile:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await send('Page.navigate',{url});
  await until("document.querySelectorAll('.journey-postcard').length===2",'phone trail');
  await read("document.querySelectorAll('.journey-postcard')[1].click()");
  await until("document.querySelector('.journey-stage img')?.naturalWidth>0",'phone image');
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
  await until("document.querySelector('dialog[open] img')?.naturalWidth>0",'single tap opens full view');
  await pinch(380);
  await until("!!document.querySelector('.journey-viewer-image.zoomed')",'full photo accepts pinch');
  assert.equal(await scale(),1,'complete view keeps viewport fixed');
  assert.equal(await read("document.querySelector('.journey-viewer-top span').textContent"),'1 / 6');
 }finally{
  if(child.exitCode===null&&child.signalCode===null){
   const closed=new Promise(resolve=>child.once('close',resolve));
   child.kill();await closed;
  }
 }
}
