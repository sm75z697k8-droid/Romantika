import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
test('browser notifications: inbox, read receipts, preferences, privacy, disabled and denied states',{skip:!chrome},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-notifications-ui-'));
 try{
  const bundle=await build({configFile:false,plugins:[react()],define:{'process.env.NODE_ENV':JSON.stringify('production')},logLevel:'silent',build:{write:false,minify:false,lib:{entry:fileURLToPath(new URL('./fixtures/notification-browser.jsx',import.meta.url)),name:'RomantikaNotificationTest',formats:['iife']},cssCodeSplit:false}});
  const output=(Array.isArray(bundle)?bundle[0]:bundle).output;
  const js=output.find(x=>x.type==='chunk').code,css=output.filter(x=>x.type==='asset'&&x.fileName.endsWith('.css')).map(x=>x.source).join('\n');
  writeFileSync(join(dir,'fixture.js'),js);writeFileSync(join(dir,'fixture.css'),css);
  const html='<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{box-sizing:border-box}body{margin:0;font:16px/1.5 Arial,sans-serif}button{font:inherit}:root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif;--brand-pearl:#f8f3f7;--brand-lavender:#d8c7e8;--gradient-brand:linear-gradient(135deg,#650000,#4a0d3a,#5b2a86);--text:#251323;--text-muted:#705a6d;--surface:#fff;--surface-soft:#eee3eb;--border:#ddd;--accent:#650000;--bg:#f8f3f7;--ease-standard:ease} .content-reveal{animation-play-state:paused!important}</style><link rel="stylesheet" href="fixture.css"><div id="host"></div><pre id="result">pending</pre><script>window.addEventListener("error",e=>{document.getElementById("result").textContent="ERROR: "+e.message;});window.addEventListener("unhandledrejection",e=>{document.getElementById("result").textContent="ERROR: "+String(e.reason);});</script><script src="fixture.js"></script>';
  const path=join(dir,'index.html');writeFileSync(path,html);
  for(const reduced of [false,true]){const result=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking',...(reduced?['--force-prefers-reduced-motion']:[]),'--virtual-time-budget=20000','--user-data-dir='+join(dir,reduced?'reduced':'normal'),'--dump-dom','file://'+path],{encoding:'utf8',timeout:30000,maxBuffer:3*1024*1024,stdio:['ignore','pipe','ignore']});
  assert.match(result,/<pre id="result">INTERACTION_PASS<\/pre>/,result.match(/<pre id="result">.*?<\/pre>/s)?.[0]);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});
