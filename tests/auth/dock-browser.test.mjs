import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'vite';
import react from '@vitejs/plugin-react';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {withMobileTouch} from './fixtures/mobile-touch.mjs';

const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
test('Mobile dock keeps native links when WebGL is unavailable and respects transparency preferences',{skip:!chrome,timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-dock-'));
 let server;
 try {
  const bundle=await build({configFile:false,plugins:[react()],define:{'process.env.NODE_ENV':'"production"'},logLevel:'silent',
   build:{write:false,cssCodeSplit:false,rollupOptions:{input:fileURLToPath(new URL('./fixtures/dock-browser.jsx',import.meta.url))}}});
  const files=new Map(bundle.output.map(f=>['/'+f.fileName,f.type==='chunk'?f.code:f.source]));
  const entry=bundle.output.find(f=>f.isEntry).fileName;
  const css=bundle.output.find(f=>f.fileName.endsWith('.css')).fileName;
  files.set('/','<meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/'+css+'"><div id="root"></div><script>const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==="webgl2"?null:get.call(this,type,...args)}</script><script type="module" src="/'+entry+'"></script>');
  server=createServer((req,res)=>{
   const path=new URL(req.url,'http://localhost').pathname;
   res.writeHead(files.has(path)?200:404,{'content-type':path==='/'?'text/html':path.endsWith('.css')?'text/css':'text/javascript'});
   res.end(files.get(path));
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
  const url='http://127.0.0.1:'+server.address().port+'/?ms';
  await withMobileTouch(chrome,dir,url,async({read,send,tap,until})=>{
   await until("!!document.querySelector('.bottom-nav-track canvas')",'mobile selection lens loaded');
   assert.equal(await read("document.querySelector('nav').hasAttribute('data-glass-ready')"),false);
   assert.equal(await read("getComputedStyle(document.querySelector('nav')).backgroundColor!=='rgba(0, 0, 0, 0)'"),true);
   await until("document.querySelectorAll('[data-control-glass] canvas').length===2",'utility glass mounted');
   for(const y of [800,120,650,0]){
    await read("window.scrollTo({top:"+y+",behavior:'instant'})");
    await until(y===0?"scrollY===0":"scrollY>0",'dock scroll position');
    assert.equal(await read("document.querySelector('nav > canvas')===null"),true,'no cached outer surface');
    assert.match(await read("getComputedStyle(document.querySelector('nav')).backdropFilter"),/blur/);
   }
   const back=await read("document.querySelector('button[data-control-glass]').getBoundingClientRect().toJSON()");
   assert.ok(back.width>=44&&back.height>=44);
   await read("window.exits=[];document.addEventListener('animationstart',e=>{if(e.animationName==='back-exit')window.exits.push(e.pseudoElement)})");
   await tap(back.x+back.width/2,back.y+back.height/2);
   await until("document.body.dataset.pressed==='yes'",'native button receives taps');
   await until("!document.documentElement.hasAttribute('data-slide-back')",'back completed');
   assert.equal(await read("window.exits.length"),1,'one slide on mobile back');
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
   assert.equal(await read("delete document.body.dataset.pressed;document.querySelector('button[data-control-glass]').click();document.body.dataset.pressed"),'yes','reduced motion commits immediately');
   await send('Emulation.setEmulatedMedia',{features:[]});
   assert.equal(await read("document.querySelectorAll('.test-pair button').length"),2);
   assert.equal(await read("document.querySelector('.test-pair button').disabled"),true);
   for(const id of ['savings','wedding','journey','more','home']){
    const selector="document.querySelector('nav a[href=\"#"+id+"\"]')";
    const r=await read(selector+'.getBoundingClientRect().toJSON()');
    assert.ok(r.width>=44&&r.height>=44);
    await tap(r.x+r.width/2,r.y+r.height/2);
    await until(selector+".ariaCurrent==='page'",id);
    assert.equal(await read("document.querySelectorAll('nav [data-glass-highlight]').length"),1);
    const ratio = {home:1,savings:1.15,wedding:1.3,journey:1.15,more:1}[id];
    const width = await read(selector+".querySelector('[data-glass-highlight]').getBoundingClientRect().width");
    // Measure layout independently of the transient :active scale on tap.
    assert.equal(await read("Array.from("+selector+".querySelectorAll('.bottom-nav-icon svg')).every(icon=>getComputedStyle(icon).width==='26px' && getComputedStyle(icon).height==='26px')"),true,id+' icon size');
    assert.ok(Math.abs(width-r.width*ratio)<0.5,id+' resting width');
    assert.equal(await read("getComputedStyle("+selector+".querySelector('[data-lens-fill]')).opacity"),'1');
    assert.equal(await read("getComputedStyle(document.querySelector('nav a:not([aria-current]) [data-lens-fill]')).opacity"),'0');
    assert.equal(await read(selector+".getAttribute('aria-label') === "+selector+".textContent"),true);
   }
   assert.equal(await read("window.exits.length"),1,'tab changes never start back transitions');
   await read("document.documentElement.style.fontSize='32px'");
   await until("!document.querySelector('.bottom-nav-track canvas')",'two rows disable horizontal dragging');
   assert.equal(await read("document.querySelectorAll('nav a').length"),5);
   await read("document.documentElement.style.fontSize='16px'");
   await until("!!document.querySelector('.bottom-nav-track canvas')",'lens returns for a single row');
   await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
   await until("!document.querySelector('nav canvas')",'opaque dock');
   await until("!document.querySelector('[data-control-glass] canvas')",'opaque controls');
   assert.equal(await read("document.querySelectorAll('nav a').length"),5);
  });
 } finally {
  server?.close();
  rmSync(dir,{recursive:true,force:true});
 }
});
