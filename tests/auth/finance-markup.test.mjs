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
