// Synthetic, top-level mobile page: script-dispatched PointerEvents alone cannot
// tell us whether the browser would also zoom its visual viewport.
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';

export async function withMobileTouch(chrome,dir,url,run){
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
 async function tap(x=195,y=380){await touch('touchStart',[x,y]);await touch('touchEnd')}
 const scale=()=>read('visualViewport.scale');
 // A fresh target gives each page its own input session. Both tabs share
 // browser storage, and a cached previous renderer cannot receive its touches.
 async function openPage(address){
  sessionId=undefined;
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  ({sessionId}=await send('Target.attachToTarget',{targetId,flatten:true}));
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:820,deviceScaleFactor:2,mobile:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
  await send('Page.bringToFront');
  await send('Page.navigate',{url:address});
 }
 try{
  await openPage(url);
  await run({read,until,send,touch,pinch,tap,scale,openPage});
 }finally{
  if(child.exitCode===null&&child.signalCode===null){
   const closed=new Promise(resolve=>child.once('close',resolve));
   child.kill();await closed;
  }
 }
}
