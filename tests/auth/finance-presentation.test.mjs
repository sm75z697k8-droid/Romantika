import test from 'node:test';
import assert from 'node:assert/strict';
import {accountActivity,actionEligibility,activityDay,accountIconKind,archivedAt} from '../../src/features/finance/account-presentation.mjs';
test('activity shows signed corrections and resets without presenting metadata as money movement',()=>{
 const data={changes:[
 {requestKey:'reset',accountId:'a',action:'reset',beforeSen:150000,afterSen:0,createdAt:4},
 {requestKey:'rename',accountId:'a',action:'rename',beforeSen:150000,afterSen:150000,createdAt:3},
 {requestKey:'correct',accountId:'a',action:'correct',beforeSen:167000,afterSen:150000,createdAt:2},
 {requestKey:'restore',accountId:'b',action:'restore',beforeSen:0,afterSen:0,createdAt:5}
 ],openings:[{id:'a-open',accountId:'a',amountSen:167000,createdAt:1},{id:'b-open',accountId:'b',amountSen:167000,createdAt:6}]};
 const rows=accountActivity(data,'a');
 assert.deepEqual(rows.map(x=>[x.kind,x.delta]),[['reset',-150000],['rename',null],['correct',-17000],['opening',167000]]);
 assert.equal(rows.filter(x=>x.delta!==null).reduce((n,x)=>n+x.delta,0),0);
 assert.equal(accountActivity(data)[0].key,'b-open');
 assert.equal(data.changes[0].afterSen,0);
});
test('account presentation eligibility matches lifecycle rules and does not modify source',()=>{
 const active={archived:0,openingOnly:1,balanceSen:167000};
 assert.deepEqual(actionEligibility(active,1),{rename:true,correct:true,reset:true,archive:false,restore:false});
 assert.equal(actionEligibility({...active,openingOnly:0},1).correct,false);
 assert.equal(actionEligibility({...active,balanceSen:0},1).archive,true);
 assert.equal(actionEligibility({...active,archived:1,balanceSen:0},1).restore,false);
 assert.equal(actionEligibility({...active,archived:1,balanceSen:0},0).restore,true);
 assert.equal(active.balanceSen,167000);
});
test('activity dates use Malaysia civil day and limits latest records',()=>{
 assert.equal(activityDay(Date.parse('2026-12-03T16:01:00Z')/1000),'4 December 2026');
 const data={changes:[],openings:Array.from({length:25},(_,i)=>({id:String(i),accountId:'a',createdAt:i,amountSen:1}))};
 const rows=accountActivity(data);assert.equal(rows.length,20);assert.equal(rows[0].key,'24');
});

test('account icon hints do not require financial metadata',()=>{
 assert.equal(accountIconKind('ASB wedding'),'investment');
 assert.equal(accountIconKind('Maybank'),'bank');
 assert.equal(accountIconKind('Tunai'),'cash');
 assert.equal(accountIconKind('Our dream'),'wallet');
});
test('archive date is derived from latest lifecycle change, not account creation',()=>{
 const data={changes:[{accountId:'a',action:'reset',createdAt:10,revision:1},{accountId:'a',action:'restore',createdAt:11,revision:2},{accountId:'a',action:'archive',createdAt:11,revision:3},{accountId:'b',action:'archive',createdAt:100,revision:1}]};
 assert.equal(archivedAt(data,'a'),11);
 assert.equal(archivedAt({changes:data.changes.slice(0,2)},'a'),null);
 assert.equal(archivedAt(data,'unknown'),null);
});
test('activity preview limit preserves signed entries and default history',()=>{
 const data={changes:[],openings:Array.from({length:8},(_,i)=>({id:String(i),accountId:'a',createdAt:i,amountSen:100}))};
 assert.equal(accountActivity(data,null,3).length,3);
 assert.equal(accountActivity(data).length,8);
 assert.equal(accountActivity(data,null,3)[0].delta,100);
});
