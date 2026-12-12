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
test('S2 activity semantics, Malaysia grouping and responsive ledger geometry',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-s2-'));
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {ActivityHistory}=await vite.ssrLoadModule('/src/features/finance/AccountManager.tsx');
  const {accountActivity,activityDay,activityTime}=await import('../../src/features/finance/account-presentation.mjs');
  const {formatSen}=await import('../../src/features/finance/finance-state.mjs');
  const when=Date.parse('2026-12-10T16:01:00Z')/1000;
  const accounts=[{id:'a',label:'Wedding Savings',archived:0},{id:'b',label:'SyntheticLongArchivedAccount'+ '李'.repeat(30),archived:1}];
  const changes=['rename','correct','reset','archive','restore'].map((action,i)=>({requestKey:action,accountId:'b',action,beforeSen:100,afterSen:action==='correct'?150:0,createdAt:when-120-i,actor:i===0?undefined:'partner'}));
  const data={changes,openings:[{id:'opening',accountId:'a',amountSen:100,createdAt:when-200,actor:'you'}],contributions:[{eventId:'c',accountId:'a',kind:'contribution',amountSen:167000,createdAt:when,actor:'you'},{eventId:'r',accountId:'b',kind:'reversal',amountSen:100,createdAt:when-1,actor:'unallocated'}]};
  const rows=accountActivity(data);
  assert.deepEqual(rows.map(x=>[x.kind,x.delta]),[['contribution',167000],['contribution_reversal',-100],['rename',null],['correct',50],['reset',-100],['archive',null],['restore',null],['opening',100]]);
  const samples=[];
  for(const locale of ['en','ms'])for(const mode of ['preview','expanded','detail','empty','extreme']){
   const all=mode==='detail'?accountActivity(data,'b'):mode==='empty'?[]:mode==='extreme'?[{key:'max',accountId:'b',kind:'correct',delta:Number.MAX_SAFE_INTEGER,when,actor:'partner'}]:rows;
   const shown=mode==='preview'?all.slice(0,3):all;
   const html=renderToStaticMarkup(createElement(ActivityHistory,{rows:shown,total:all.length,accounts,detail:mode==='detail',expanded:mode==='expanded',onToggle(){},locale}));
   assert.equal((html.match(/data-activity-kind=/g)??[]).length,shown.length);
   if(mode==='expanded'){assert.ok(html.includes(locale==='ms'?'11 Disember 2026':'11 December 2026'));assert.ok(html.includes(locale==='ms'?'10 Disember 2026':'10 December 2026'));assert.ok(html.includes('−RM '));assert.ok(html.includes(locale==='ms'?'Tidak diketahui':'Unknown actor'));assert.ok(html.includes(locale==='ms'?'Arkib:':'Archived:'));assert.ok(html.includes(locale==='ms'?'Tiada perubahan baki':'No balance change'));}
   if(mode==='extreme')assert.ok(html.includes(formatSen(Number.MAX_SAFE_INTEGER,locale)));
   samples.push({locale,mode,html,count:shown.length,days:[...new Set(shown.map(x=>activityDay(x.when,locale)))]});
  }
  // Reproduce the prior actual row markup for the ordinary one-entry case.
  const before='<div class="finance-form finance-history finance-history-flat"><h2>Recent activity</h2><div class="finance-activity-group"><p class="finance-activity-day">11 December 2026</p><div class="finance-activity"><span class="finance-activity-icon"></span><span class="finance-activity-identity"><strong>Contribution</strong><small>'+activityTime(when,'en')+' · You</small></span><span class="finance-delta">+RM 1,670.00</span></div></div></div>';
  const after=renderToStaticMarkup(createElement(ActivityHistory,{rows:[rows[0]],total:1,accounts,locale:'en',onToggle(){}}));
  const css=['src/styles/tokens.css','src/styles/base.css','src/features/finance/finance.css'].map(read).join('\n');
  const html='<!doctype html><meta charset="utf-8"><style>'+css+'\n:root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif}#host{margin:auto}.content-reveal{animation:none!important}</style><div id="host" class="finance-management"></div><pre id="result">pending</pre><script>const samples='+JSON.stringify(samples).replaceAll('<','\\u003c')+';const comparison='+JSON.stringify([before,after]).replaceAll('<','\\u003c')+';'+String.raw`
  const host=document.getElementById('host'),errors=new Map(),metrics={};
  const r=x=>x.getBoundingClientRect(),bounds=x=>{const range=document.createRange();range.selectNodeContents(x);return range.getBoundingClientRect();};
  const inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
  const fail=(key,context,detail)=>{const v=errors.get(key);if(v)v.count++;else errors.set(key,{context,detail,count:1});};
  let cases=0;
  for(const width of [280,335,350,390,560])for(const scale of [1,2])for(const theme of ['light','dark'])for(const s of samples){
   document.documentElement.style.fontSize=16*scale+'px';document.documentElement.dataset.theme=theme;document.documentElement.lang=s.locale;host.style.width=width+'px';host.innerHTML=s.html;
   const ctx=[width,scale,theme,s.locale,s.mode].join('/');
   if(host.querySelectorAll('li').length!==s.count||JSON.stringify([...host.querySelectorAll('h3')].map(x=>x.textContent))!==JSON.stringify(s.days))fail('grouping',ctx,null);
   for(const el of host.querySelectorAll('.finance-activity-identity,.finance-delta,.savings-activity-no-delta,.finance-activity-day')){
    if(!inside(bounds(el),r(el)))fail('clipped '+el.className,ctx,[r(el).width,bounds(el).width]);
   }
   for(const el of host.querySelectorAll('.finance-delta'))if(!getComputedStyle(el).fontVariantNumeric.includes('tabular-nums')||parseFloat(getComputedStyle(el.firstElementChild).marginInlineEnd)<1)fail('numeric style',ctx,null);
   for(const el of host.querySelectorAll('button'))if(r(el).height<44||r(el).width<44)fail('touch target',ctx,null);
   if(host.scrollWidth>host.clientWidth+1)fail('horizontal overflow',ctx,[host.scrollWidth,host.clientWidth]);
   cases++;
  }
  document.documentElement.style.fontSize='16px';document.documentElement.dataset.theme='light';host.style.width='350px';
  for(const [i,markup] of comparison.entries()){host.innerHTML=markup;metrics[i?'after':'before']={section:r(host.firstElementChild).height,row:r(host.querySelector('.finance-activity')).height};}
  document.getElementById('result').textContent=JSON.stringify({cases,metrics,errors:[...errors]});
  `+'</script>';
  const file=join(dir,'audit.html');writeFileSync(file,html);
  const output=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--force-prefers-reduced-motion','--user-data-dir='+join(dir,'profile'),'--dump-dom','file://'+file],{encoding:'utf8',timeout:60000,maxBuffer:12*1024*1024,stdio:['ignore','pipe','ignore']});
  const result=JSON.parse(output.match(/<pre id="result">(.*?)<\/pre>/s)?.[1]??'null');assert.ok(result);console.log('S2 measurements',JSON.stringify(result.metrics));console.log('S2 scenarios',result.cases);assert.equal(result.cases,200);assert.deepEqual(result.errors,[],JSON.stringify(result.errors));
 }finally{await vite.close();rmSync(dir,{recursive:true,force:true});}
});
