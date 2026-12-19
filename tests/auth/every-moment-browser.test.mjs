import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createServer} from 'node:http';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
const exec=promisify(execFile);
test('R3 actual App: greeting and duration typography, currency and reflow',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-r3-'));
 let server;
 try{
  const bundle=await build({configFile:false,plugins:[react()],define:{'process.env.NODE_ENV':JSON.stringify('production'),__ROMANTIKA_VERSION__:JSON.stringify('synthetic-test')},logLevel:'silent',build:{write:false,minify:false,lib:{entry:fileURLToPath(new URL('./fixtures/every-moment-browser.jsx',import.meta.url)),name:'RomantikaEveryMoment',formats:['iife']},cssCodeSplit:false}});
  const output=(Array.isArray(bundle)?bundle[0]:bundle).output;
  const js=output.find(x=>x.type==='chunk').code,css=output.filter(x=>x.type==='asset'&&x.fileName.endsWith('.css')).map(x=>x.source).join('\n');
  const outer='<!doctype html><meta charset="utf-8"><iframe src="/app#home" style="width:390px;height:820px;border:0"></iframe><pre id="result">pending</pre>';
  const inner='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>';
  server=createServer((req,res)=>{
   const assets={'/': ['text/html',outer],'/app':['text/html',inner],'/fixture.js':['text/javascript',js],'/fixture.css':['text/css',css]};
   const entry=assets[new URL(req.url,'http://localhost').pathname];
   if(!entry){res.writeHead(404);res.end();return;}
   res.writeHead(200,{'content-type':entry[0]+'; charset=utf-8','cache-control':'no-store'});res.end(entry[1]);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url='http://127.0.0.1:'+server.address().port+'/';
  const {stdout}=await exec(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--force-prefers-reduced-motion','--window-size=1600,1000','--virtual-time-budget=30000','--user-data-dir='+join(dir,'profile'),'--dump-dom',url],{encoding:'utf8',timeout:65000,maxBuffer:4*1024*1024});
  const raw=stdout.match(/<pre id="result">(.*?)<\/pre>/s)?.[1];
  assert.ok(raw,'missing browser result');const result=JSON.parse(raw);console.log('R3 metrics',JSON.stringify(result.metrics));console.log('R3 measured scenarios',result.cases);assert.deepEqual(result.errors,[],JSON.stringify(result.errors));assert.equal(result.cases,224);
 }finally{if(server)await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true});}
});
