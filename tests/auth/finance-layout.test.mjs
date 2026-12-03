import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {summarize} from '../../server/finance/summary.mjs';
const chrome=['/usr/bin/google-chrome','/usr/bin/google-chrome-stable','/usr/bin/chromium','/usr/bin/chromium-browser'].find(existsSync);
test('browser geometry: privacy toggle preserves card height and following content position',{skip:!chrome},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-layout-'));
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {WeddingFundCard,SavingsBalanceCard}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const samples=[];
  for(const locale of ['en','ms'])for(const [balanceSen,targetSen] of [[167000,null],[167000,3000000],[3125000,3000000],[null,null],[null,3000000],[1000000000000,1]]){
   const summary=summarize([{id:balanceSen===null?null:'fixture',balanceSen,targetSen,revision:1}],2000000000);
   assert.ok(summary);
   for(const Component of [WeddingFundCard,SavingsBalanceCard]){
    const render=hidden=>renderToStaticMarkup(createElement(Component,{view:{status:'ready',summary,receivedAt:1000},locale,hidden,onToggle(){},onRefresh(){},home:true}));
    samples.push([render(false),render(true)]);
   }
  }
  const css=readFileSync(new URL('../../src/features/finance/finance.css',import.meta.url),'utf8');
  const html='<!doctype html><meta charset="utf-8"><style>body{margin:0;font:16px/1.5 Arial,sans-serif}*{box-sizing:border-box}button{font:inherit} :root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif;--brand-pearl:#f8f3f7;--brand-lavender:#d8c7e8;--gradient-brand:linear-gradient(135deg,#650000,#4a0d3a,#5b2a86);--ease-standard:ease}'+css+'</style><div id="host"></div><pre id="result">pending</pre><script>const pairs='+JSON.stringify(samples).replaceAll('<','\\u003c')+';const host=document.getElementById("host"),errors=[];for(const width of [280,335,380,560]){host.style.width=width+"px";for(const [a,b] of pairs){const measure=markup=>{host.innerHTML=markup+"<div id=after></div>";const card=host.firstElementChild;return [card.offsetWidth,card.offsetHeight,host.lastElementChild.offsetTop]};const x=measure(a),y=measure(b);if(JSON.stringify(x)!==JSON.stringify(y))errors.push({width,x,y});if(width===380){const limit=a.includes("finance-stable-details")?365:195;if(x[1]>limit)errors.push({width,height:x[1],limit});}}}document.getElementById("result").textContent=errors.length?JSON.stringify(errors):"GEOMETRY_PASS";</script>';
  const file=join(dir,'test.html');writeFileSync(file,html);
  const result=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--user-data-dir='+join(dir,'profile'),'--dump-dom','file://'+file],{encoding:'utf8',timeout:25000,maxBuffer:5*1024*1024,stdio:['ignore','pipe','ignore']});
  assert.match(result,/<pre id="result">GEOMETRY_PASS<\/pre>/,result.match(/<pre id="result">.*?<\/pre>/s)?.[0]);
 }finally{await vite.close();rmSync(dir,{recursive:true,force:true});}
});
