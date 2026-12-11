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
const read=p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8');
test('S3 account panel geometry, archived labels and exact balances',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-s3-'));
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {AccountsPanel}=await vite.ssrLoadModule('/src/features/finance/AccountManager.tsx');
  const {formatSen}=await import('../../src/features/finance/finance-state.mjs');
  const when=Date.parse('2026-12-10T16:01:00Z')/1000;
  const ordinary={id:'a',label:'Wedding Savings',balanceSen:167000,archived:0,revision:1,openingOnly:0,createdAt:when};
  const old={...ordinary,id:'b',label:'Synthetic archived',archived:1,balanceSen:0};
  const long={...ordinary,id:'c',label:'Synthetic'+ '李'.repeat(64),balanceSen:1000000000000};
  const changes=[{accountId:'b',action:'archive',createdAt:when,revision:1}];
  const render=(props)=>renderToStaticMarkup(createElement(AccountsPanel,{active:[ordinary],archived:[old],changes,locale:'en',open:true,archiveOpen:false,onToggle(){},onArchiveToggle(){},onSelect(){},...props}));
  const samples=[];
  for(const locale of ['en','ms'])for(const mode of ['closed','ordinary','nested','empty','long','archived_only']){
   const active=mode==='empty'||mode==='archived_only'?[]:mode==='long'?[long,ordinary]:[ordinary];
   const archived=mode==='empty'?[]:[old];
   const open=mode!=='closed',archiveOpen=mode==='nested'||mode==='archived_only';
   const html=render({locale,active,archived,open,archiveOpen});
   const count=open?active.length+(archiveOpen?archived.length:0):0;
   assert.equal((html.match(/data-account-focus=/g)??[]).length,count);
   if(archiveOpen)assert.ok(html.includes(locale==='ms'?'11 Disember 2026':'11 December 2026'));
   if(mode==='long')assert.ok(html.includes(formatSen(long.balanceSen,locale)));
   if(!open)assert.ok(!html.includes('Wedding Savings')&&!html.includes('Synthetic archived'));
   samples.push({locale,mode,html,count});
  }
  const row='<button class="finance-account-row"><span class="finance-row-emblem"></span><span class="finance-account-name"><strong>Wedding Savings</strong><small>Shared wedding account</small></span><span class="finance-money"><span class="finance-currency">RM </span><span>1,670.00</span></span><svg width="18" height="18"></svg></button>';
  const oldHead='<button class="finance-archive-toggle"><svg width="18" height="18"></svg><span>Manage savings</span><svg width="17" height="17"></svg></button>';
  const oldArchive='<div class="finance-archive"><button class="finance-archive-toggle"><svg width="18" height="18"></svg><span>Archived accounts</span><small>1</small><svg width="17" height="17"></svg></button><div class="finance-disclosure" data-expanded="false"><div class="finance-disclosure-clip"></div></div></div>';
  const comparison={beforeClosed:'<div class="finance-archive">'+oldHead+'<div class="finance-disclosure" data-expanded="false"><div class="finance-disclosure-clip"></div></div></div>',afterClosed:render({open:false}),beforeOpen:'<div class="finance-archive">'+oldHead+'<div class="finance-disclosure" data-expanded="true"><div class="finance-disclosure-clip"><div class="finance-disclosure-content"><div class="finance-archive-items"><div class="finance-section-heading"><h2>Our accounts</h2><small>1 active</small></div>'+row+oldArchive+'</div></div></div></div></div>',afterOpen:render({})};
  const css=['src/styles/tokens.css','src/styles/base.css','src/features/finance/finance.css'].map(read).join('\n');
  const html='<!doctype html><meta charset="utf-8"><style>'+css+'\n:root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif}#host{margin:auto}.content-reveal{animation:none!important}</style><div id="host" class="finance-page finance-management"></div><pre id="result">pending</pre><script>const samples='+JSON.stringify(samples).replaceAll('<','\\u003c')+';const comparison='+JSON.stringify(comparison).replaceAll('<','\\u003c')+';'+"\nconst host=document.getElementById('host'),errors=new Map(),metrics={};\nconst r=x=>x.getBoundingClientRect(),bounds=x=>{const range=document.createRange();range.selectNodeContents(x);return range.getBoundingClientRect();};\nconst inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;\nconst fail=(key,context,detail)=>{const v=errors.get(key);if(v)v.count++;else errors.set(key,{context,detail,count:1});};\nlet cases=0;\nfor(const width of [280,335,350,390,560])for(const scale of [1,2])for(const theme of ['light','dark'])for(const s of samples){\n document.documentElement.style.fontSize=16*scale+'px';document.documentElement.dataset.theme=theme;document.documentElement.lang=s.locale;host.style.width=width+'px';host.innerHTML=s.html;\n const ctx=[width,scale,theme,s.locale,s.mode].join('/');\n if(host.querySelectorAll('.finance-account-row').length!==s.count)fail('row count',ctx,null);\n for(const el of host.querySelectorAll('.finance-account-name,.finance-money,.treasury-identity,.treasury-archive-toggle>span')){\n  if(!inside(bounds(el),r(el)))fail('clipped '+el.className,ctx,[r(el).width,bounds(el).width]);\n }\n for(const el of host.querySelectorAll('button'))if(r(el).height<44||r(el).width<44)fail('touch target',ctx,[r(el).width,r(el).height]);\n for(const el of host.querySelectorAll('.finance-money'))if(!getComputedStyle(el).fontVariantNumeric.includes('tabular-nums'))fail('numeric font',ctx,null);\n if(host.scrollWidth>host.clientWidth+1)fail('horizontal overflow',ctx,[host.scrollWidth,host.clientWidth]);\n cases++;\n}\ndocument.documentElement.style.fontSize='16px';document.documentElement.dataset.theme='light';host.style.width='350px';\nfor(const [name,markup] of Object.entries(comparison)){host.innerHTML=markup;metrics[name]=r(host.firstElementChild).height;}\ndocument.getElementById('result').textContent=JSON.stringify({cases,metrics,errors:[...errors]});\n"+'</script>';
  const file=join(dir,'audit.html');writeFileSync(file,html);
  const output=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--force-prefers-reduced-motion','--user-data-dir='+join(dir,'profile'),'--dump-dom','file://'+file],{encoding:'utf8',timeout:60000,maxBuffer:12*1024*1024,stdio:['ignore','pipe','ignore']});
  const result=JSON.parse(output.match(/<pre id="result">(.*?)<\/pre>/s)?.[1]??'null');assert.ok(result);console.log('S3 measurements',JSON.stringify(result.metrics));console.log('S3 scenarios',result.cases);assert.equal(result.cases,240);assert.deepEqual(result.errors,[],JSON.stringify(result.errors));
 }finally{await vite.close();rmSync(dir,{recursive:true,force:true});}
});
