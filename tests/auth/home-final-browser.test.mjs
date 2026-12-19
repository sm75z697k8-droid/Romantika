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
test('C4.4 integrated Home: chronology, interrupted sync, privacy and native keyboard focus',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-home-final-'));let server,child,ws;
 try{
  const bundle=await build({configFile:false,plugins:[react()],define:{'process.env.NODE_ENV':JSON.stringify('production'),__ROMANTIKA_VERSION__:JSON.stringify('synthetic-test')},logLevel:'silent',build:{write:false,minify:false,lib:{entry:fileURLToPath(new URL('./fixtures/home-final-browser.jsx',import.meta.url)),name:'RomantikaHomeFinal',formats:['iife']},cssCodeSplit:false}});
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
  for(let i=0;i<160;i++){if(await evaluate('window.audit?.ready()'))break;await delay(25);}
  assert.ok(await evaluate('window.audit?.ready()'),'authorized Home not ready');
  const errors=[];
  for(const [name,expression] of [['chronology','audit.chronology()'],['sync','audit.sync()'],['privacy','audit.privacy()']]){
   try{const value=await evaluate(expression);if(name==='chronology')assert.deepEqual(value,['unavailable','unavailable',null]);else assert.equal(value,true);console.log('C4.4 '+name+' passed');}
   catch(e){errors.push(name+': '+e.message);}
  }
  let checked=0;
  for(const locale of ['en','ms']){
   await evaluate('audit.locale('+JSON.stringify(locale)+')');
   for(const [width,height] of [[320,568],[390,844],[844,390],[1440,800]])for(const scale of [1,2])for(const theme of ['light','dark']){
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await evaluate('audit.prepareFocus('+JSON.stringify(theme)+','+scale+')');
    const seen=[];const context=[locale,width,height,scale,theme].join('/');
    for(let i=0;i<7;i++){
     if(i===6){
      assert.ok(await evaluate("document.activeElement.matches('.contribution-info[aria-expanded=false]')"),'expected collapsed contribution disclosure');
      await send('Input.dispatchKeyEvent',{type:'keyDown',key:' ',code:'Space',windowsVirtualKeyCode:32,text:' ',unmodifiedText:' '});
      await send('Input.dispatchKeyEvent',{type:'keyUp',key:' ',code:'Space',windowsVirtualKeyCode:32,text:' ',unmodifiedText:' '});
      await delay(40);
      assert.ok(await evaluate("document.activeElement.matches('.contribution-info[aria-expanded=true]')"),'Space reveals history');
     }
     await send('Input.dispatchKeyEvent',{type:'rawKeyDown',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
     await delay(45);const x=await evaluate('audit.focus()');seen.push(x.label);checked++;
     if(!x.inside||!x.whole||!x.hit||!x.focusVisible||x.overflow)errors.push(context+' '+JSON.stringify(x));
    }
    if(new Set(seen).size!==7)errors.push(context+' duplicate focus '+JSON.stringify(seen));
   }
  }
  console.log('C4.4 native Tab checks:',checked);
  assert.equal((await evaluate('audit.counts()'))[2],0,'unexpected writes');
  assert.deepEqual(errors,[],JSON.stringify(errors.slice(0,20)));
 }finally{ws?.close();if(child){child.kill();await Promise.race([new Promise(r=>child.once('exit',r)),delay(2000)]);}if(server)await new Promise(r=>server.close(r));rmSync(dir,{recursive:true,force:true});}
});
