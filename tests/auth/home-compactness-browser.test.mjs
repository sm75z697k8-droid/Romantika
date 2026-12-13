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
test('R2/R10 measured Home compactness, state coverage, privacy and text reflow',{skip:!chrome,timeout:90000},async()=>{
 const dir=mkdtempSync(join(tmpdir(),'romantika-r2-'));
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {WeddingFundCard}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const {ContributionSection}=await vite.ssrLoadModule('/src/features/finance/ContributionSection.tsx');
  const {WeddingCountdown}=await vite.ssrLoadModule('/src/features/home/WeddingCountdown.tsx');
  const {FundSkeleton,ContributionsSkeleton}=await vite.ssrLoadModule('/src/features/finance/FinanceSkeletons.tsx');
  const {formatSen}=await import('../../src/features/finance/finance-state.mjs');
  const max=Number.MAX_SAFE_INTEGER;
  const samples=[];
  for(const locale of ['en','ms']){
   const render=(C,props)=>renderToStaticMarkup(createElement(C,props));
   const countdown=render(WeddingCountdown,{anniversary:'2024-02-14',weddingDate:null,today:'2026-12-11',locale,role:'owner'});
   const skeleton=render(FundSkeleton,{locale,home:true})+render(ContributionsSkeleton,{locale});
   for(const [name,b,t,unallocated,partner] of [['no_target',167000,null,0,0],['unconfigured',null,null,0,null],['target_only',null,3000000,0,null],['zero',0,3000000,0,0],['progress',167000,3000000,123456,50000],['achieved',3125000,3000000,0,100000],['extreme',max,1,0,0],['extreme_no_target',max,null,0,0]]){
    let rows=[];if(b===null)rows=[{id:null,balanceSen:null,targetSen:t,revision:1}];else if(b===0)rows=[{id:'zero',balanceSen:0,targetSen:t,revision:1}];else for(let left=b,i=0;left>0;i++){const n=Math.min(left,1000000000000);rows.push({id:'fixture-'+i,balanceSen:n,targetSen:t,revision:1});left-=n;}
    const summary=summarize(rows,2000000000);assert.ok(summary);
    const you=b===null?0:Math.max(0,b-(partner??0));
    summary.contributions={youSen:you,partnerSen:partner,combinedSen:you+(partner??0),unallocatedSen:unallocated,partnerState:partner===null?'not_connected':'connected'};
    const view={status:'ready',summary,receivedAt:1000};
    const pair=hidden=>render(WeddingFundCard,{view,locale,hidden,onToggle(){},onRefresh(){},home:true,onRecord(){}})+render(ContributionSection,{view,locale,hidden,refresh:async()=>{},name:'Synthetic',partnerName:name.startsWith('extreme')?'SyntheticPartnerWithAnExceptionallyLongDisplayNameForTheTest':'Companion',role:'owner'});
    const shown=pair(false),hidden=pair(true);
    assert.ok(!hidden.includes('role="progressbar"'));
    if(b!==null&&b>0)assert.ok(!hidden.includes(formatSen(b,locale)),'hidden balance');
    assert.ok(shown.includes(locale==='ms'?'Sejarah belum diperuntukkan':'Unallocated history'));
    assert.ok(shown.includes(locale==='ms'?'Sumbangan bersih':'Net contributions'));
    assert.equal(shown.includes('contribution-connection-status'),partner===null);
    assert.ok(!shown.includes('<small>Net contributions</small>')&&!shown.includes('<small>Sumbangan bersih</small>'));
    assert.ok(!skeleton.includes('contribution-label-placeholder'));
    if(unallocated)assert.ok(shown.includes(formatSen(unallocated,locale)));
    samples.push({locale,name,countdown,skeleton,shown,hidden});
   }
  }
  const css=['src/styles/tokens.css','src/styles/base.css','src/features/finance/finance.css','src/features/finance/contributions.css','src/features/home/wedding-countdown.css','src/components/Skeleton/skeleton.css','src/features/home/home.css'].map(read).join('\n');
  const html='<!doctype html><meta charset="utf-8"><style>'+css+'\n:root{--font-ui:Arial,sans-serif;--font-display:Georgia,serif}body{margin:0}.home-page{max-width:none;margin:auto}.content-reveal,.finance-fund{animation:none!important}</style><main class="preview-stage"><div id="host" class="home-page"></div></main><pre id="result">pending</pre><script>const samples='+JSON.stringify(samples).replaceAll('<','\\u003c')+';'+"\nconst host=document.getElementById('host'),errors=new Map(),metrics=[];\nconst fail=(code,context,detail)=>{const old=errors.get(code);if(old)old.count++;else errors.set(code,{count:1,context,detail});};\nconst r=el=>el.getBoundingClientRect(),round=x=>Math.round(x*100)/100;\nconst heights=()=>[...host.children].map(x=>round(r(x).height));\nconst bounds=el=>{const range=document.createRange();range.selectNodeContents(el);return range.getBoundingClientRect();};\nconst inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;\nlet cases=0;\nfor(const width of [280,335,350,390,560])for(const scale of [1,2])for(const theme of ['light','dark'])for(const s of samples){\n document.documentElement.style.fontSize=scale*16+'px';document.documentElement.dataset.theme=theme;document.documentElement.lang=s.locale;host.style.width=width+'px';\n const context=[width,scale,theme,s.locale,s.name].join('/');\n host.innerHTML=s.countdown+s.skeleton;const sk=heights(),skeletonPair=round(r(host.querySelector('.contribution-pair')).height);\n if(host.querySelector('[data-skeleton] button,[data-skeleton] a,[data-skeleton] [role=\"progressbar\"]'))fail('interactive skeleton',context,null);\n for(const hidden of [false,true]){\n  host.innerHTML=s.countdown+(hidden?s.hidden:s.shown);\n  for(const el of host.querySelectorAll('.contribution-currency')){const next=el.nextElementSibling;if(!next||!next.matches('.contribution-number')||parseFloat(getComputedStyle(el).marginInlineEnd)<1)fail('currency separation',context,el.textContent);}\n  for(const el of host.querySelectorAll('.contribution-value .contribution-currency'))if(parseFloat(getComputedStyle(el).fontSize)>=parseFloat(getComputedStyle(el.nextElementSibling).fontSize))fail('currency hierarchy',context,null);\n  if(hidden){const mask=host.querySelector('.finance-stable-number');if(mask?.textContent!=='••••••'||mask?.getAttribute('aria-hidden')!=='true'||!mask?.hasAttribute('data-masked'))fail('mask semantics',context,null);}\n  for(const el of host.querySelectorAll('.finance-stable-amount,.duet-goal,.duet-stats,.duet-goal-note,.contribution-value,.contribution-person small,.duet-private-pair,.home-countdown-message,.duet-date')){\n   if(!inside(bounds(el),r(el)))fail('slot overflow '+el.className,context,{text:round(bounds(el).height),box:round(r(el).height),hidden});\n  }\n  const disclosure=host.querySelector('#contribution-explanation');\n  if(disclosure){if(!disclosure.hidden||host.querySelector('.duet-history')?.getClientRects().length)fail('collapsed history',context,null);disclosure.hidden=false;}\n  for(const el of host.querySelectorAll('a,button'))if(!el.closest('dialog')&&(r(el).width<44||r(el).height<44))fail('touch target '+el.className,context,[r(el).width,r(el).height]);\n  if(host.scrollWidth>host.clientWidth+1)fail('horizontal overflow',context,[host.scrollWidth,host.clientWidth]);\n  if(disclosure)disclosure.hidden=true;\n  if(!hidden)var visible=heights();else if(JSON.stringify(visible.slice(0,2))!==JSON.stringify(heights().slice(0,2))||host.querySelector('.duet-record,.duet-history,.contribution-value'))fail('privacy height',context,[visible,heights()]);\n  cases++;\n }\n if(width===350&&scale===1&&theme==='light')metrics.push({locale:s.locale,state:s.name,ready:visible,skeleton:sk,pair:round(r(host.querySelector('.duet-private-pair')).height),skeletonPair});\n}\ndocument.getElementById('result').textContent=JSON.stringify({errors:[...errors],metrics,cases});\n"+'</script>';
  const file=join(dir,'audit.html');writeFileSync(file,html);
  const output=execFileSync(chrome,['--headless','--no-sandbox','--disable-dev-shm-usage','--disable-gpu','--disable-background-networking','--force-prefers-reduced-motion','--user-data-dir='+join(dir,'profile'),'--dump-dom','file://'+file],{encoding:'utf8',timeout:60000,maxBuffer:18*1024*1024,stdio:['ignore','pipe','ignore']});
  const result=JSON.parse(output.match(/<pre id="result">(.*?)<\/pre>/s)?.[1]??'null');
  assert.ok(result);console.log('R2 metrics',JSON.stringify(result.metrics));console.log('R2 measured scenarios',result.cases);assert.equal(result.cases,640);
  assert.deepEqual(result.errors,[],JSON.stringify(result.errors));
 }finally{await vite.close();rmSync(dir,{recursive:true,force:true});}
});
