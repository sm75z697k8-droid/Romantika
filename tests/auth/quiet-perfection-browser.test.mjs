import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {createServer} from 'node:http';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
test('R1 integrated Home: dock export-safe contrast, edge clearance and native touch/keyboard restoration',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-r1-'));let server,child,ws;
 try{
  const bundle=await build({configFile:false,plugins:[react()],define:{'process.env.NODE_ENV':JSON.stringify('production'),__ROMANTIKA_VERSION__:JSON.stringify('synthetic-test')},logLevel:'silent',build:{write:false,minify:false,lib:{entry:fileURLToPath(new URL('./fixtures/quiet-perfection-browser.jsx',import.meta.url)),name:'RomantikaR1',formats:['iife']},cssCodeSplit:false}});
  const out=(Array.isArray(bundle)?bundle[0]:bundle).output,js=out.find(x=>x.type==='chunk').code,css=out.filter(x=>x.type==='asset'&&x.fileName.endsWith('.css')).map(x=>x.source).join('\n');
  const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>';
  server=createServer((req,res)=>{const assets={'/app':['text/html',html],'/fixture.js':['text/javascript',js],'/fixture.css':['text/css',css]};const entry=assets[new URL(req.url,'http://localhost').pathname];if(!entry){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':entry[0]+'; charset=utf-8','cache-control':'no-store'});res.end(entry[1]);});
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const profile=join(dir,'profile');
  child=spawn(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
  const portFile=join(profile,'DevToolsActivePort');for(let i=0;!existsSync(portFile)&&i<100;i++)await delay(50);
  const port=readFileSync(portFile,'utf8').split('\n')[0],targets=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  ws=new WebSocket(targets.find(x=>x.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let id=0;const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [resolve,reject]=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,[resolve,reject]);ws.send(JSON.stringify({id:n,method,params}));});
  const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
  await send('Page.bringToFront');await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await send('Page.navigate',{url:'http://127.0.0.1:'+server.address().port+'/app#home'});
  for(let i=0;i<160;i++){if(await evaluate('window.r1?.ready()'))break;await delay(25);}
  assert.ok(await evaluate('window.r1?.ready()'),'authorized Home not ready');
  const errors=[];
  const check=(ok,msg)=>{if(!ok)errors.push(msg);};
  const wait=async(expression)=>{for(let i=0;i<160;i++){if(await evaluate(expression))return;await delay(25);}throw Error('timeout '+expression);};
  const tap=async selector=>{
   const pos=await evaluate('r1.position('+JSON.stringify(selector)+')');
   await send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:pos.x,y:pos.y}]});
   await send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  };
  const key=async(k,code,vk)=>{const printable=k===' '?{text:' ',unmodifiedText:' '}:{};await send('Input.dispatchKeyEvent',{type:k===' '?'keyDown':'rawKeyDown',key:k,code,windowsVirtualKeyCode:vk,...printable});await send('Input.dispatchKeyEvent',{type:'keyUp',key:k,code,windowsVirtualKeyCode:vk});};
  await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
  await send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
  for(const locale of ['en','ms']){
   await evaluate('r1.locale('+JSON.stringify(locale)+')');
   for(const theme of ['light','dark']){
    await evaluate('r1.theme('+JSON.stringify(theme)+')');
    const color=await evaluate('r1.colors()');
    console.log('R1 contrast',locale,theme,JSON.stringify(color));
    check(color.normal>=4.5&&color.icon>=3&&color.inactive>=4.5,theme+' normal contrast '+JSON.stringify(color));
    check(color.export>=4.5&&color.exportIcon>=3,theme+' export-alpha-loss contrast '+JSON.stringify(color));
    check(color.edgeHueSafe&&color.maskHueSafe,theme+' edge/mask gradient contains incorrect hue when alpha removed '+JSON.stringify([color.edge,color.mask]));
    check(color.moving>=4.5,theme+' moving bubble contrast '+color.moving);
    check(color.glass.includes('blur(1.6px)'),theme+' frosted container changed');
    for(const [width,height] of [[320,568],[390,844],[844,390]]){
     await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:true});
     const edge=await evaluate('r1.edge()');
     check(edge.ok,locale+'/'+theme+'/'+width+' edge '+JSON.stringify(edge));
    }
    await send('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:1,mobile:true});
    for(const mode of ['record','history']){
     const selector=mode==='record'?'.duet-record':'.duet-history';
     if(mode==='history'&&await evaluate('document.querySelector(".contribution-info").getAttribute("aria-expanded")==="false"')){
      await tap('.contribution-info');await wait('document.querySelector(".duet-history").getClientRects().length>0');
     }
     await tap(selector);await wait('r1.open()');
     await tap('dialog[open] .romantika-sheet-close');await wait('!r1.open()');await delay(80);
     const state=await evaluate('r1.focus('+JSON.stringify(selector)+')');
     console.log('R1 touch',locale,theme,mode,JSON.stringify(state));
     check(state.restored&&!state.ring,locale+'/'+theme+'/'+mode+' touch restore '+JSON.stringify(state));
    }
    await evaluate('r1.keyboardStart()');await key('Tab','Tab',9);
    await wait('document.activeElement===document.querySelector(".duet-record")');
    await key(' ','Space',32);await wait('r1.open()');await key('Escape','Escape',27);await wait('!r1.open()');await delay(80);
    const state=await evaluate('r1.focus(".duet-record")');
    console.log('R1 keyboard',locale,theme,JSON.stringify(state));
    check(state.restored&&state.ring,locale+'/'+theme+' keyboard restore '+JSON.stringify(state));
   }
  }
  assert.equal(await evaluate('r1.writes()'),0,'unexpected write');
  assert.deepEqual(errors,[],JSON.stringify(errors));
 }finally{ws?.close();if(child){child.kill();await Promise.race([new Promise(r=>child.once('exit',r)),delay(2000)]);}if(server)await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
});
