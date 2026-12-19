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
test('C2 browser audit: long names, extreme balances, touch targets and text-scale reflow',{skip:!chrome,timeout:60000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-c2-'));
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {WeddingFundCard,SavingsBalanceCard,MoneyAmount}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const {ContributionSection}=await vite.ssrLoadModule('/src/features/finance/ContributionSection.tsx');
  const {BottomNavigation}=await vite.ssrLoadModule('/src/components/BottomNavigation/BottomNavigation.tsx');
  const max=Number.MAX_SAFE_INTEGER,partner='SyntheticPartnerWithAnExceptionallyLongDisplayNameForTheTest';
  const samples=[];
  for(const locale of ['en','ms'])for(const balance of [167000,max]){
   const rows=[];let left=balance;while(left>0){const n=Math.min(left,1000000000000);rows.push({id:'fixture-'+rows.length,balanceSen:n,targetSen:balance===max?1:3000000,revision:1});left-=n;}
   const summary=summarize(rows,2000000000);
   assert.ok(summary);
   summary.contributions={youSen:balance,partnerSen:0,combinedSen:balance,unallocatedSen:0,partnerState:'connected'};
   const view={status:'ready',summary,receivedAt:1000};
   const render=hidden=>{
    const props={view,locale,hidden,onToggle(){},onRefresh(){},home:true};
    return [WeddingFundCard,SavingsBalanceCard].map(C=>renderToStaticMarkup(createElement(C,props))).join('')+
     renderToStaticMarkup(createElement(ContributionSection,{view,locale,hidden,refresh:async()=>{},name:'Synthetic',partnerName:partner,role:'owner'}));
   };
   const money=renderToStaticMarkup(createElement(MoneyAmount,{sen:Math.min(balance,1000000000000),locale}));
   // Mirrors AccountManager row and native label contract; actual MoneyAmount.
   const row='<section class="finance-management"><button class="finance-account-row"><span class="finance-row-emblem"><svg width="20" height="20"></svg></span><span class="finance-account-name"><strong>'+partner+'</strong><small>'+(locale==='ms'?'Akaun perkahwinan bersama':'Shared wedding account')+'</small></span>'+money+'<svg width="18" height="18"></svg></button><form class="finance-form"><label class="finance-check"><input type="checkbox" checked>'+(locale==='ms'?'Kekalkan sasaran simpanan':'Keep our existing savings target')+'</label></form></section>';
   const nav=renderToStaticMarkup(createElement(BottomNavigation,{active:'savings',locale}));
   samples.push({locale,balance,shown:render(false),hidden:render(true),row,nav});
  }
  const css=['src/styles/tokens.css','src/styles/base.css','src/components/BottomNavigation/bottom-navigation.css','src/features/finance/finance.css','src/features/finance/contributions.css'].map(read).join('\n');
  const html='<!doctype html><meta charset="utf-8"><style>'+css+'\n:root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif}body{margin:0}#host{display:grid;gap:16px;min-width:0;margin:0 auto}.finance-fund,.content-reveal{animation:none!important}.bottom-nav{position:static;max-width:none;margin:0;width:100%}</style><div id="host"></div><pre id="result">pending</pre><script>const samples='+JSON.stringify(samples).replaceAll('<','\\u003c')+';'+String.raw`
  const host=document.getElementById('host'),errors=new Map();
  const fail=(code,context,detail)=>{const old=errors.get(code);if(old)old.count++;else errors.set(code,{count:1,context,detail});};
  const r=el=>el.getBoundingClientRect();
  const bounds=el=>{const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect();};
  const inside=(inner,outer)=>inner.left>=outer.left-1&&inner.right<=outer.right+1&&inner.top>=outer.top-1&&inner.bottom<=outer.bottom+1;
  const slots=['.finance-stable-amount','.duet-goal','.duet-stats','.duet-goal-note','.contribution-value','.contribution-person small','.duet-status'];
  const heights=()=>[...host.querySelectorAll('.finance-fund')].map(x=>Math.round(r(x).height*100)/100);
  for(const width of [280,335,350,390,560])for(const scale of [1,2])for(const theme of ['light','dark'])for(const s of samples){
   document.documentElement.style.fontSize=16*scale+'px';document.documentElement.dataset.theme=theme;document.documentElement.lang=s.locale;host.style.width=width+'px';
   const context=[width,scale,theme,s.locale,s.balance].join('/');
   for(const hidden of [false,true]){
    host.innerHTML=(hidden?s.hidden:s.shown)+s.row+s.nav;
    for(const selector of slots)for(const el of host.querySelectorAll(selector)){
     const text=bounds(el),box=r(el);
     if(!inside(text,box))fail('slot overflow '+selector,context,{text:[text.width,text.height],box:[box.width,box.height]});
    }
    const name=host.querySelector('.contribution-person:last-child .contribution-identity>span:last-child');
    if(hidden?!!name:!name||name.scrollWidth>name.clientWidth+1||!inside(bounds(name),r(name)))fail('partner name clipped',context,{scroll:name?.scrollWidth,client:name?.clientWidth});
    const label=host.querySelector('.finance-check');
    if(r(label).height<44)fail('checkbox label target',context,r(label).height);
    for(const el of host.querySelectorAll('.finance-icon,.finance-info,.contribution-info,.bottom-nav-link')){
     const rect=r(el);if(rect.width<44||rect.height<44)fail('control target '+el.className,context,[rect.width,rect.height]);
    }
    for(const el of host.querySelectorAll('.finance-account-name,.finance-account-row>.finance-money,.bottom-nav-label')){
     if(!inside(bounds(el),r(el)))fail('text overflow '+el.className,context,{width:r(el).width,textWidth:bounds(el).width});
    }
    const iconTops=[...host.querySelectorAll('.bottom-nav-icon')].map(el=>r(el).top);
    const twoRows=host.querySelector('.bottom-nav-track').clientWidth<=16.95*16*scale;
    const rows=twoRows?[iconTops.slice(0,3),iconTops.slice(3)]:[iconTops];
    if(iconTops.length!==5||rows.some(row=>Math.max(...row)-Math.min(...row)>1.5)||(twoRows&&iconTops[3]<iconTops[0]+44))fail('dock icon alignment',context,iconTops);
    if(host.scrollWidth>host.clientWidth+1)fail('container horizontal overflow',context,[host.scrollWidth,host.clientWidth]);
    if(!hidden)var shownHeight=heights();else if(JSON.stringify(shownHeight)!==JSON.stringify(heights()))fail('privacy geometry changed',context,[shownHeight,heights()]);
   }
  }
  document.getElementById('result').textContent=errors.size?JSON.stringify([...errors]):'C2_PASS';
  `+'</script>';
  const file=join(dir,'audit.html');writeFileSync(file,html);
  const output=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--force-prefers-reduced-motion','--user-data-dir='+join(dir,'profile'),'--dump-dom', 'file://'+file],{encoding:'utf8',timeout:40000,maxBuffer:12*1024*1024,stdio:['ignore','pipe','ignore']});
  const result=output.match(/<pre id="result">(.*?)<\/pre>/s)?.[1];
  assert.equal(result,'C2_PASS',result||'missing result');
 }finally{await vite.close();rmSync(dir,{recursive:true,force:true});}
});
