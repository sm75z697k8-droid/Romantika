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
test('S1 Savings card, goal and private panel reflow and privacy',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-s1-'));
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {SavingsBalanceCard}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const {SavingsGoal,SavingsPrivacyPanel}=await vite.ssrLoadModule('/src/features/finance/SavingsPage.tsx');
  const {FundSkeleton}=await vite.ssrLoadModule('/src/features/finance/FinanceSkeletons.tsx');
  const samples=[];
  const render=(C,props)=>renderToStaticMarkup(createElement(C,props));
  for(const locale of ['en','ms'])for(const [name,balance,target] of [['unconfigured',null,null],['target_only',null,3000000],['no_target',167000,null],['zero',0,3000000],['progress',167000,3000000],['exact',3000000,3000000],['surplus',3125000,3000000],['extreme',Number.MAX_SAFE_INTEGER,1]]){
   const rows=[];if(balance===null||balance===0)rows.push({id:balance===null?null:'zero',balanceSen:balance,targetSen:target,revision:1});else for(let left=balance;left>0;){const n=Math.min(left,1000000000000);rows.push({id:'fixture-'+rows.length,balanceSen:n,targetSen:target,revision:1});left-=n;}
   const summary=summarize(rows,2000000000);assert.ok(summary);
   for(const status of ['ready','updating','unavailable']){
    const ready=status==='ready',view={status,summary,receivedAt:1000};
    const card=hidden=>render(SavingsBalanceCard,{view,locale,hidden,onToggle(){},onRefresh(){}});
    const goal=balance===null?'':render(SavingsGoal,{summary,locale,ready,onOpen(){}});
    const panel=render(SavingsPrivacyPanel,{locale});
    assert.ok(!card(true).includes('role="progressbar"'));
    assert.ok(!panel.includes('1,670.00')&&!panel.includes('30,000.00'));
    if(goal){assert.equal(card(false).includes('role="progressbar"'),summary.progressTenths!==null);assert.ok(!goal.includes('role="progressbar"'));assert.equal(goal.includes('disabled=""'),!ready);}
    samples.push({locale,name,status,shown:card(false),hidden:card(true),goal,panel,skeleton:render(FundSkeleton,{locale,compact:true})});
   }
  }
  const base=['src/styles/tokens.css','src/styles/base.css','src/components/Skeleton/skeleton.css'].map(read).join('\n');
  const fin=read('src/features/finance/finance.css'),marker=fin.indexOf('/* S1 — A Clearer Picture.');assert.ok(marker>0);
  const html='<!doctype html><meta charset="utf-8"><style>'+base+'\n:root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif}.finance-fund,.content-reveal{animation:none!important}#host{margin:auto}</style><style id="finance">'+fin+'</style><div id="host" class="finance-page"></div><pre id="result">pending</pre><script>const samples='+JSON.stringify(samples).replaceAll('<','\\u003c')+';const beforeCSS='+JSON.stringify(fin.slice(0,marker))+';const afterCSS='+JSON.stringify(fin)+';'+String.raw`
   const host=document.getElementById('host'),style=document.getElementById('finance'),errors=new Map(),metrics=[];
   const fail=(key,context,detail)=>{const old=errors.get(key);if(old)old.count++;else errors.set(key,{context,detail,count:1});};
   const r=x=>x.getBoundingClientRect(),height=x=>Math.round(r(x).height*100)/100;
   const inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
   const bounds=el=>{const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect();};
   let cases=0;
   for(const width of [280,335,350,390,560])for(const scale of [1,2])for(const theme of ['light','dark'])for(const s of samples){
    document.documentElement.style.fontSize=scale*16+'px';document.documentElement.dataset.theme=theme;document.documentElement.lang=s.locale;host.style.width=width+'px';
    const ctx=[width,scale,theme,s.locale,s.name,s.status].join('/');
    if(width===350&&scale===1&&theme==='light'&&s.name==='no_target'&&s.status==='ready'){
     style.textContent=beforeCSS;host.innerHTML=s.shown;const before=height(host.firstElementChild);
     style.textContent=afterCSS;host.innerHTML=s.shown;const after=height(host.firstElementChild);
     host.innerHTML=s.skeleton;metrics.push({locale:s.locale,before,after,skeleton:height(host.firstElementChild)});
    }
    let shownHeight;
    for(const hidden of [false,true]){
     host.innerHTML=(hidden?s.hidden+s.panel:s.shown+s.goal);
     const card=host.firstElementChild, h=height(card);
     if(hidden&&h!==shownHeight)fail('privacy height',ctx,[shownHeight,h]);else if(!hidden)shownHeight=h;
     for(const el of host.querySelectorAll('.finance-stable-amount,.duet-goal,.duet-stats,.savings-balance-top h2,.finance-freshness,.finance-goal-identity,.savings-goal-remainder,.savings-private-intro>div')){
      if(!inside(bounds(el),r(el)))fail('text clipping '+el.className,ctx,[hidden,r(el).width,bounds(el).width,r(el).height,bounds(el).height]);
     }
     for(const el of host.querySelectorAll('button'))if(r(el).height<44||r(el).width<44)fail('touch target',ctx,[el.className,r(el).height,r(el).width]);
     if(host.scrollWidth>host.clientWidth+1)fail('horizontal overflow',ctx,[host.scrollWidth,host.clientWidth]);
     if(hidden){const mask=card.querySelector('.finance-stable-number');if(mask.textContent!=='••••••'||mask.getAttribute('aria-hidden')!=='true'||getComputedStyle(mask).fontSize!==21.6*scale+'px'&&Math.abs(parseFloat(getComputedStyle(mask).fontSize)-21.6*scale)>.1)fail('mask',ctx,mask.textContent);if(host.querySelector('.savings-goal-panel,[role="progressbar"]'))fail('hidden goal',ctx,null);}
     cases++;
    }
   }
   document.getElementById('result').textContent=JSON.stringify({metrics,cases,errors:[...errors]});
  `+'</script>';
  const file=join(dir,'audit.html');writeFileSync(file,html);
  const output=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--force-prefers-reduced-motion','--user-data-dir='+join(dir,'profile'),'--dump-dom','file://'+file],{encoding:'utf8',timeout:60000,maxBuffer:18*1024*1024,stdio:['ignore','pipe','ignore']});
  const result=JSON.parse(output.match(/<pre id="result">(.*?)<\/pre>/s)?.[1]??'null');assert.ok(result);console.log('S1 metrics',JSON.stringify(result.metrics));console.log('S1 scenarios',result.cases);assert.equal(result.cases,1920);assert.deepEqual(result.errors,[],JSON.stringify(result.errors));
 }finally{await vite.close();rmSync(dir,{recursive:true,force:true});}
});
