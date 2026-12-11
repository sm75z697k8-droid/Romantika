import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {isContributionActivity,isContributionData,matchesContributionReceipt,canRecordContribution} from '../../src/features/finance/contribution-client.mjs';
import {accountActivity} from '../../src/features/finance/account-presentation.mjs';
import {summarize} from '../../server/finance/summary.mjs';
const key=n=>n.toString(16).padStart(64,'0'),accountId=key(1),eventId=key(2),now=2000000000;
const account={id:accountId,label:'Synthetic ASB',balanceSen:167000};
const event={eventId,originalId:eventId,accountId,label:account.label,kind:'contribution',amountSen:83500,createdAt:now,actor:'you',reversed:0,canReverse:1};
test('editor accepts only valid financial history and matching server receipts',()=>{
 assert.ok(isContributionData({accounts:[account],activity:[event]}));
 for(const bad of [{...event,actor:'partner'},{...event,kind:'reversal'},{...event,reversed:1},{...event,amountSen:0},{...event,createdAt:-1}])assert.equal(isContributionActivity(bad),false);
 assert.equal(isContributionData({accounts:[account,account],activity:[]}),false);
 assert.equal(isContributionData({accounts:[account],activity:[event,event]}),false);
 assert.ok(canRecordContribution(account,83500));assert.equal(canRecordContribution(account,0),false);assert.equal(canRecordContribution(account,1000000000000),false);
 const pending={payload:{action:'record',requestKey:key(3),accountId,amountSen:83500},accountId,amountSen:83500};
 const r={receipt:{eventId,accountId,kind:'contribution',amountSen:83500,relatedId:null,createdAt:now},replayed:false};
 assert.ok(matchesContributionReceipt(r,pending));
 assert.ok(matchesContributionReceipt({...r,replayed:true},pending));
 for(const bad of [{...r.receipt,amountSen:83501},{...r.receipt,accountId:key(9)},{...r.receipt,kind:'reversal'},{...r.receipt,relatedId:eventId}])assert.equal(matchesContributionReceipt({...r,receipt:bad},pending),false);
 const undo={payload:{action:'reverse',requestKey:key(4),eventId},accountId,amountSen:83500};
 const reversed={receipt:{...r.receipt,eventId:key(5),kind:'reversal',relatedId:eventId},replayed:false};
 assert.ok(matchesContributionReceipt(reversed,undo));assert.equal(matchesContributionReceipt(r,undo),false);
});
test('Savings activity merges contributions and exact linked reversals without misclassifying them as openings',()=>{
 const data={changes:[],openings:[{id:key(9),accountId,createdAt:now-1,amountSen:167000,actor:'you'}],contributions:[{...event,eventId:key(5),kind:'reversal',reversed:1,canReverse:0,createdAt:now+1},event]};
 assert.deepEqual(accountActivity(data,accountId).map(x=>[x.kind,x.delta]),[['contribution_reversal',-83500],['contribution',83500],['opening',167000]]);
});
test('actual contribution section masks all amounts, hides editor, handles disconnected and disabled states',async()=>{
 const vite=await createServer({server:{middlewareMode:true,hmr:false},appType:'custom',logLevel:'silent'});
 try{
 const {ContributionSection}=await vite.ssrLoadModule('/src/features/finance/ContributionSection.tsx');
 const base=summarize([{id:accountId,balanceSen:290500,targetSen:3000000,revision:1}],now);
 const connected={...base,contributions:{youSen:83500,partnerSen:40000,combinedSen:123500,unallocatedSen:2000,partnerState:'connected'}};
 const disconnected={...base,contributions:{youSen:83500,partnerSen:null,combinedSen:83500,unallocatedSen:2000,partnerState:'not_connected'}};
 const render=(summary,hidden,locale='en',status='ready')=>renderToStaticMarkup(createElement(ContributionSection,{view:{status,summary,receivedAt:1000},locale,hidden,refresh:async()=>{},name:'Synthetic Owner',partnerName:'Synthetic Partner',role:'owner'}));
 const shown=render(connected,false),hidden=render(connected,true);
 for(const value of ['835.00','400.00','1,235.00','20.00']){assert.ok(shown.includes(value),value);assert.ok(!hidden.includes(value),value);}
 assert.ok(shown.includes('Our individual net contributions'));assert.ok(!shown.includes('<small>Net contributions</small>'));assert.ok(!shown.includes('contribution-connection-status'));
 assert.ok(shown.includes('Synthetic Partner'));assert.ok(!hidden.includes('contribution-editor-title'));
 assert.ok(render(disconnected,false).includes('Not connected'));assert.ok(!render(disconnected,false).includes('Synthetic Partner'));
 assert.equal(render(base,false),'');assert.equal(render(null,true,'en','disabled'),'');
 assert.ok(render(connected,false,'ms').includes('Dibina bersama'));assert.ok(render(connected,false,'ms').includes('Sumbangan bersih individu kita'));assert.ok(render(disconnected,false,'ms').includes('Belum dihubungkan'));
 assert.ok(render(connected,false,'en','offline').includes('not current'));
 }finally{await vite.close();}
});
