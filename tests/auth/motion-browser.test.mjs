import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,writeFileSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
// Real browser clock for requestAnimationFrame and Web Animations, not
// --virtual-time-budget (which advances timers without reliable compositor frames).
async function browserRun(path,dir,reduced){
 const profile=join(dir,reduced?'reduced':'normal');
 const child=spawn(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,...(reduced?['--force-prefers-reduced-motion']:[]),'about:blank'],{stdio:'ignore'});
 let ws;
 try{
  const portFile=join(profile,'DevToolsActivePort');
  for(let i=0;!existsSync(portFile)&&i<100;i++)await delay(50);
  const port=readFileSync(portFile,'utf8').split('\n')[0];
  const targets=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();
  const target=targets.find(t=>t.type==='page');
  assert.ok(target,'missing Chrome page');
  ws=new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.addEventListener('open',resolve,{once:true});ws.addEventListener('error',reject,{once:true});});
  let id=0;const pending=new Map();
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const [resolve,reject]=pending.get(m.id);pending.delete(m.id);m.error?reject(Error(m.error.message)):resolve(m.result);}});
  const send=(method,params={})=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,[resolve,reject]);ws.send(JSON.stringify({id:n,method,params}));});
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled',{enabled:true});
  await send('Page.navigate',{url:pathToFileURL(path).href});
  for(let i=0;i<300;i++){
   const value=await send('Runtime.evaluate',{expression:"document.getElementById('result')?.textContent",returnByValue:true});
   const result=value.result?.value;if(result&&result!=='pending')return result;
   await delay(50);
  }
  throw Error('browser result timeout');
 }finally{ws?.close();child.kill();await Promise.race([new Promise(resolve=>child.once('exit',resolve)),delay(2000)]);}
}
test('C3 browser interaction audit: sheet lifecycle, rapid disclosure, dock and keyboard',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-motion-c3-'));
 try{
  const bundle=await build({configFile:false,plugins:[react()],define:{'process.env.NODE_ENV':JSON.stringify('production')},logLevel:'silent',build:{write:false,minify:false,lib:{entry:fileURLToPath(new URL('./fixtures/motion-browser.jsx',import.meta.url)),name:'RomantikaMotionTest',formats:['iife']},cssCodeSplit:false}});
  const output=(Array.isArray(bundle)?bundle[0]:bundle).output;
  const js=output.find(x=>x.type==='chunk').code,css=output.filter(x=>x.type==='asset'&&x.fileName.endsWith('.css')).map(x=>x.source).join('\n');
  writeFileSync(join(dir,'fixture.js'),js);writeFileSync(join(dir,'fixture.css'),css);
  const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 Arial,sans-serif}button{font:inherit}:root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif;--brand-pearl:#f8f3f7;--brand-lavender:#d8c7e8;--gradient-brand:linear-gradient(135deg,#650000,#4a0d3a,#5b2a86);--text:#251323;--text-muted:#705a6d;--surface:#fff;--surface-soft:#eee3eb;--border:#ddd;--accent:#650000;--bg:#f8f3f7;--ease-standard:ease} .content-reveal{animation-play-state:paused!important}</style><link rel="stylesheet" href="fixture.css"><div id="host"></div><pre id="result">pending</pre><script>window.addEventListener("error",e=>{document.getElementById("result").textContent="ERROR: "+e.message;});window.addEventListener("unhandledrejection",e=>{document.getElementById("result").textContent="ERROR: "+String(e.reason);});</script><script src="fixture.js"></script>';
  const path=join(dir,'index.html');writeFileSync(path,html);
  for(const reduced of [false,true]){
   const result=await browserRun(path,dir,reduced);
   assert.equal(result,'C3_PASS',(reduced?'Reduced motion: ':'Normal motion: ')+result);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});
