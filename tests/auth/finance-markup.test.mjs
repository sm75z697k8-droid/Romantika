import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {summarize} from '../../server/finance/summary.mjs';
test('actual fund markup masks balance, target, progress and achievement; disabled state is honest',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {WeddingFundCard}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const s=summarize([{id:'fixture',balanceSen:3125000,targetSen:3000000,revision:1}],2000000000);
  const render=(summary,hidden,status='ready',locale='en')=>renderToStaticMarkup(createElement(WeddingFundCard,{view:{status,summary,receivedAt:1000},locale,hidden,onToggle(){},onRefresh(){},home:true}));
  const visible=render(s,false);
  for(const text of ['31,250.00','30,000.00','1,250.00','104.2%','A beautiful milestone','role="progressbar"'])assert.ok(visible.includes(text),text);
  const hidden=render(s,true);
  for(const text of ['31,250.00','30,000.00','1,250.00','104.2%','A beautiful milestone','role="progressbar"','width:100%','Above target'])assert.ok(!hidden.includes(text),text);
  const disabled=render(null,true,'disabled');
  assert.ok(disabled.includes('Financial setup is not enabled yet'));assert.ok(!disabled.includes('0.00'));assert.ok(disabled.includes('href="#savings"'));
  assert.ok(render(s,false,'ready','ms').includes('Simpanan tersedia'));
 }finally{await vite.close();}
});

test('compact Savings summary masks all amounts and retains honest unavailable states',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {SavingsBalanceCard}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const s=summarize([{id:'fixture',balanceSen:3125000,targetSen:3000000,revision:1}],2000000000);
  const render=(summary,hidden,status='ready',locale='en')=>renderToStaticMarkup(createElement(SavingsBalanceCard,{view:{status,summary,receivedAt:1000},locale,hidden,onToggle(){},onRefresh(){}}));
  const shown=render(s,false);assert.ok(shown.includes('31,250.00'));assert.ok(shown.includes('Available wedding savings'));assert.ok(!shown.includes('finance-footer'));
  for(const x of ['31,250.00','30,000.00','104.2%','Above target'])assert.ok(!render(s,true).includes(x),x);
  assert.ok(render(null,true,'disabled').includes('Financial setup is not enabled yet'));
  assert.ok(render(s,false,'ready','ms').includes('Simpanan perkahwinan tersedia'));
 }finally{await vite.close();}
});

test('both card privacy states use identical layout slots, across configured and unconfigured summaries',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {WeddingFundCard,SavingsBalanceCard}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const cases=[
   summarize([{id:'fixture',balanceSen:167000,targetSen:null,revision:0}],2000000000),
   summarize([{id:'fixture',balanceSen:167000,targetSen:3000000,revision:1}],2000000000),
   summarize([{id:'fixture',balanceSen:3125000,targetSen:3000000,revision:1}],2000000000),
   summarize([{id:null,balanceSen:null,targetSen:null,revision:0}],2000000000),
   summarize([{id:null,balanceSen:null,targetSen:3000000,revision:1}],2000000000)
  ];
  for(const locale of ['en','ms'])for(const summary of cases)for(const Component of [WeddingFundCard,SavingsBalanceCard]){
   assert.ok(summary);
   const render=hidden=>renderToStaticMarkup(createElement(Component,{view:{status:'ready',summary,receivedAt:1000},locale,hidden,onToggle(){},onRefresh(){},home:true}));
   const shown=render(false),hidden=render(true);
   const slots=html=>[...html.matchAll(/class="(finance-stable-(?:amount|number)|duet-goal)"/g)].map(x=>x[1]);
   assert.deepEqual(slots(shown),['finance-stable-amount','finance-stable-number','duet-goal']);assert.deepEqual(slots(shown),slots(hidden));
   assert.ok(hidden.includes('••••••'));
   assert.ok(!hidden.includes('1,670.00'));assert.ok(!hidden.includes('31,250.00'));assert.ok(!hidden.includes('30,000.00'));assert.ok(!hidden.includes('role="progressbar"'));assert.ok(!hidden.includes('104.2%'));
  }
 }finally{await vite.close();}
});


test('R3 currency presentation keeps explicit RM separation and exact integer-sen precision',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {MoneyAmount,StableFundAmount}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const {formatSen}=await import('../../src/features/finance/finance-state.mjs');
  for(const locale of ['en','ms'])for(const [sen,expected] of [[0,'0.00'],[1,'0.01'],[100,'1.00'],[167005,'1,670.05'],[1000000000000,'10,000,000,000.00'],[Number.MAX_SAFE_INTEGER,'90,071,992,547,409.91']]){
   assert.equal(formatSen(sen,locale),expected);
   const text=html=>html.replace(/<[^>]+>/g,'').replace(/<!--.*?-->/g,'');
   assert.equal(text(renderToStaticMarkup(createElement(MoneyAmount,{sen,locale}))),'RM '+expected);
   const summary={balanceSen:sen};
   assert.equal(text(renderToStaticMarkup(createElement(StableFundAmount,{summary,locale,hidden:false}))),'RM '+expected);
   const masked=renderToStaticMarkup(createElement(StableFundAmount,{summary,locale,hidden:true}));
   assert.equal(text(masked),'RM ••••••');
   assert.ok(!masked.includes(expected),'masked value retained');
  }
 }finally{await vite.close();}
});

test('Duet keeps the account total, attributed net and unallocated history separate on both routes',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
  const {HomeFinance}=await vite.ssrLoadModule('/src/features/finance/ContributionSection.tsx');
  const {SavingsBalanceCard,WeddingFundCard}=await vite.ssrLoadModule('/src/features/finance/WeddingFundCard.tsx');
  const amounts=[960000,300000];
  const summary=summarize(amounts.map((balanceSen,i)=>({id:'fixture-'+i,balanceSen,targetSen:2000000,revision:1})),2000000000);
  summary.contributions={youSen:650000,partnerSen:550000,combinedSen:1200000,unallocatedSen:10000,partnerState:'connected'};
  for(const locale of ['en','ms']){
   const render=(component,hidden,status='ready',pending=false)=>renderToStaticMarkup(createElement(component,{
    locale,hidden,view:{summary,status,receivedAt:1000},role:'partner',name:'Demo',partnerName:'Partner',
    onToggle(){},onRefresh(){},onRecord(){},pending,refresh:async()=>{}
   }));
   const home=render(HomeFinance,false),savings=render(SavingsBalanceCard,false);
   for(const value of ['12,600.00','20,000.00','63.0%','7,400.00','aria-valuenow="63"']){
    assert.ok(home.includes(value)&&savings.includes(value),value);
   }
   for(const value of ['6,500.00','5,500.00','12,000.00','100.00']){
    assert.ok(home.includes(value)&&!savings.includes(value),value);
   }
   for(const component of [HomeFinance,SavingsBalanceCard]){
    assert.doesNotMatch(render(component,true),/\d,\d{3}\.\d{2}|100\.00|progressbar|63\.0%|duet-record|duet-history|contribution-value/);
   }
   assert.equal(home.match(/duet-record/g)?.length,1);
   assert.ok(render(WeddingFundCard,false,'ready',true).includes(locale==='ms'?'Semak permintaan':'Review request'));
   assert.doesNotMatch(render(HomeFinance,false,'offline'),/duet-record/);
   assert.doesNotMatch(render(HomeFinance,true,'updating'),/duet-record|duet-history/);
  }
 }finally{await vite.close();}
});
