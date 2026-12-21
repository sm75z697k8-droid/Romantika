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
import {withMobileTouch} from './fixtures/mobile-touch.mjs';
import {setTimeout as delay} from 'node:timers/promises';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
const exec=promisify(execFile);
test('C1 actual App: English/Malay, route focus and responsive shared navigation',{skip:!chrome,timeout:90000},async t=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-shell-c1-'));
 let server;
 try{
  const bundle=await build({configFile:false,plugins:[react()],define:{'process.env.NODE_ENV':JSON.stringify('production'),__ROMANTIKA_VERSION__:JSON.stringify('synthetic-test')},logLevel:'silent',build:{write:false,minify:false,lib:{entry:fileURLToPath(new URL('./fixtures/shell-locale-browser.jsx',import.meta.url)),name:'RomantikaShellC1',formats:['iife']},cssCodeSplit:false}});
  const output=(Array.isArray(bundle)?bundle[0]:bundle).output;
  const js=output.find(x=>x.type==='chunk').code,css=output.filter(x=>x.type==='asset'&&x.fileName.endsWith('.css')).map(x=>x.source).join('\n');
  const outer='<!doctype html><meta charset="utf-8"><iframe src="/app#home" style="width:390px;height:820px;border:0"></iframe><pre id="result">pending</pre>';
  const inner='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="/fixture.css"></head><body><div id="root"></div><script src="/fixture.js"></script></body></html>';
  server=createServer((req,res)=>{
   const assets={'/': ['text/html',outer],'/app':['text/html',inner],'/login':['text/html',inner],'/fixture.js':['text/javascript',js],'/fixture.css':['text/css',css]};
   const entry=assets[new URL(req.url,'http://localhost').pathname];
   if(!entry){res.writeHead(404);res.end();return;}
   res.writeHead(200,{'content-type':entry[0]+'; charset=utf-8','cache-control':'no-store'});res.end(entry[1]);
  });
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const url='http://127.0.0.1:'+server.address().port+'/';
  const {stdout}=await exec(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--force-prefers-reduced-motion','--window-size=1600,1000','--virtual-time-budget=30000','--user-data-dir='+join(dir,'profile'),'--dump-dom',url],{encoding:'utf8',timeout:65000,maxBuffer:4*1024*1024});
  assert.match(stdout,/<pre id="result">C1_PASS<\/pre>/,stdout.match(/<pre id="result">.*?<\/pre>/s)?.[0]||stdout.slice(0,500));
  await t.test('Mobile touch keeps pages steady by default and allows opt-in pinch across visits',async()=>{
   await withMobileTouch(chrome,join(dir,'touch'),url+'app#home',async({read,until,send,touch,tap,pinch,scale,openPage})=>{
    const mode='document.documentElement.dataset.pagePinch';
    const toggle=async()=>{
     await read("document.querySelector('.theme-button').click()");
     await until("!!document.querySelector('#appearance-panel:not([hidden]) [role=switch]')",'open appearance');
     await read("document.querySelector('#appearance-panel [role=switch]').click()");
     await read("document.querySelector('.theme-button').click()");
     await until("document.querySelector('#appearance-panel')?.hidden",'close appearance');
    };
    await until("!!document.querySelector('.app-shell #section-title')",'home');
    assert.equal(await read(mode),'off');
    for(const route of ['home','savings','wedding','journey','more']){
     const link="document.querySelector('.bottom-nav a[href=\"#"+route+"\"]')";
     if(route!=='home')await read(link+'.click()');
     await until(link+"?.getAttribute('aria-current')==='page'",route);
     await pinch(380);
     assert.equal(await scale(),1,route+' resists page pinch');
    }
    await tap(85,30);await tap(85,30);await delay(300);
    assert.equal(await scale(),1,'double tap on the brand does not magnify the page');
    await touch('touchStart',[150,590]);
    for(const y of [550,510,470,430,390])await touch('touchMove',[150,y]);
    await touch('touchEnd');
    await until('scrollY>0','single finger scroll remains available');
    const legacy="document.body.dispatchEvent(new Event('gesturestart',{bubbles:true,cancelable:true}))";
    assert.equal(await read(legacy),false,'legacy gesture guarded');
    assert.equal(await read("document.body.dispatchEvent(new KeyboardEvent('keydown',{ctrlKey:true,key:'+',bubbles:true,cancelable:true}))"),true,'keyboard zoom shortcut left alone');
    await toggle();
    await until(mode+"==='on'",'preference switched on');
    assert.equal(await read(legacy),true,'legacy gesture enabled');
    await read("document.querySelector('.bottom-nav a[href=\"#savings\"]').click()");
    await until("!!document.querySelector('.finance-page')",'savings under page zoom');
    await pinch(380);
    await until('visualViewport.scale>1.05','opted-in savings pinch');
    // Use an empty focus target. No account or form submission is needed.
    await read("document.body.appendChild(document.createElement('input')).focus({preventScroll:true})");
    assert.equal(await read("document.documentElement.classList.contains('finance-keyboard')"),false,'a pinch is not a virtual keyboard');
    await openPage(url+'login');
    await until("!!document.querySelector('#login-email:enabled')",'sign-in');
    assert.equal(await read(mode),'on','preference survives a new page');
    assert.equal(await read("[...document.querySelectorAll('.login-field input')].every(e=>parseFloat(getComputedStyle(e).fontSize)>=16)"),true);
    // The new document must own the painted touch surface before sending input.
    await read("requestAnimationFrame(()=>requestAnimationFrame(()=>window.loginPainted=true))");
    await until("window.loginPainted && !document.getAnimations().some(a=>a.playState==='running')",'painted sign-in screen');
    await read("window.touches=0; window.addEventListener('pointerdown',()=>window.touches++,{capture:true})");
    await pinch(380);
    assert.ok(await read("window.touches>=2"),'both touches reached sign-in');
    await until('visualViewport.scale>1.05','opt-in pinch actually scales the page');
    for(const reset of ['touch','browser']){
     if(reset==='browser'){
      await toggle();
      await until(mode+"==='on'",'enable page zoom again');
      await read("requestAnimationFrame(()=>requestAnimationFrame(()=>window.modePainted=true))");
      await until('window.modePainted','browser painted the enabled rule');
      await pinch(380);
      await until('visualViewport.scale>1.05','re-enabled page pinch');
     }
     await toggle();
     assert.equal(await read("document.querySelector('#appearance-panel [role=switch]').getAttribute('aria-checked')"),'false');
     assert.equal(await read(mode),'on','can still pinch back out');
     if(reset==='touch'){
      await touch('touchStart',[45,380],[345,380]);
      for(const d of [125,100,75,50,25])await touch('touchMove',[195-d,380],[195+d,380]);
      await touch('touchEnd');
     }else{
      await send('Emulation.setPageScaleFactor',{pageScaleFactor:1});
     }
     await until(mode+"==='off' && visualViewport.scale===1",'guard resumes at 1x via '+reset);
     await pinch(380);
     assert.equal(await scale(),1,'immediate second pinch after '+reset+' reset');
     assert.equal(await read("getComputedStyle(document.documentElement).touchAction"),'pan-x pan-y','page guard active');
     await pinch(380);
     assert.equal(await scale(),1,'signed-out page fixed after paint');
    }
    await read("document.querySelector('#login-email').focus()");
    assert.equal(await read('document.activeElement.id'),'login-email');
    assert.equal(await read("document.querySelector('.login-forgot').getAttribute('href')"),'/recover');
    assert.equal(await read("document.querySelector('#login-password').autocomplete"),'current-password');
    await read("document.querySelector('.login-eye').click()");
    await until("document.querySelector('#login-password').type==='text'",'show password');
    await read("document.querySelector('.login-eye').click()");
    await until("document.querySelector('#login-password').type==='password'",'hide password');
    await read("document.querySelector('.login-invite button').click()");
    await until("!!document.querySelector('#activation-help a[href=\"/activate\"]')",'activation help');
    for(const width of [320,390,430,1024]){
     await send('Emulation.setDeviceMetricsOverride',{width,height:width===320?568:844,deviceScaleFactor:2,mobile:true});
     for(const theme of ['light','dark'])for(const size of [16,32]){
      await read("document.documentElement.dataset.theme='"+theme+"';document.documentElement.style.fontSize='"+size+"px'");
      assert.equal(await read('document.documentElement.scrollWidth<=innerWidth+1'),true,'no page overflow '+[width,theme,size]);
      assert.ok(await read("[...document.querySelectorAll('.login-field,.login-submit,.login-eye,.login-forgot,.login-invite button')].every(e=>e.getBoundingClientRect().height>=44)"));
     }
    }
    await openPage(url+'login?session=ended');
    await until("!!document.querySelector('#login-recovery-notice') && document.querySelector('.login-submit').textContent.includes('Sign in again')",'expired session');
    await openPage(url+'login#invite='+'a'.repeat(64));
    await until("document.querySelector('.login-subtitle')?.textContent.includes('accept your invitation')",'invitation guidance');
   });
  });
 }finally{if(server)await new Promise(resolve=>server.close(resolve));rmSync(dir,{recursive:true,force:true});}
});
