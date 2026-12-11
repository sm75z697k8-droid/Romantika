import test from 'node:test';
import assert from 'node:assert/strict';
import {relationshipMilestones as model} from '../../src/features/home/relationship-milestones.mjs';
import {malaysiaDay} from '../../src/features/workspace/milestone-state.mjs';
test('C4.2 elapsed calendar days use anniversary as day zero, independent of account connection',()=>{
 for(const partner of ['Synthetic',null,undefined]){
  const x=model('2026-12-11','2027-06-19','2026-12-11',partner);
  assert.deepEqual(x.start,{kind:'saved',date:'2026-12-11',days:0});
  assert.equal(model('2026-12-10',null,'2026-12-11',partner).start.days,1);
 }
});
test('C4.2 leap years, centuries, year rollover and maximum supported range',()=>{
 for(const [start,today,days] of [['2028-02-28','2028-03-01',2],['2100-02-28','2100-03-01',1],['2000-02-28','2000-03-01',2],['2026-12-31','2027-01-01',1],['1900-01-01','9999-12-31',2958463]])assert.equal(model(start,null,today,null).start.days,days);
});
test('C4.2 relationship duration advances on Malaysia midnight, not UTC or DST',()=>{
 const before=malaysiaDay(Date.parse('2026-12-11T15:59:59.999Z')),after=malaysiaDay(Date.parse('2026-12-11T16:00:00Z'));
 assert.equal(model('2026-12-10',null,before,null).start.days,1);
 assert.equal(model('2026-12-10',null,after,null).start.days,2);
 assert.equal(model('2027-03-13',null,'2027-03-15',null).start.days,2);
});
test('C4.2 absent, malformed, future anniversary and inconsistent chronology never manufacture dates or durations',()=>{
 assert.deepEqual(model(null,null,'2026-12-11',null).start,{kind:'unset'});
 for(const start of ['2027-02-29','2026-12-12','',undefined,'1899-12-31'])assert.deepEqual(model(start,null,'2026-12-11',null).start,{kind:'unavailable'});
 assert.deepEqual(model('2026-12-10','2026-12-09','2026-12-11',null).wedding,{kind:'unavailable'});
 assert.deepEqual(model('2026-12-10','2026-12-11','invalid',null).start,{kind:'unavailable'});
 assert.deepEqual(model(null,'2027-02-29','2026-12-11',null).wedding,{kind:'unavailable'});
});
test('C4.2 planned wedding states never confirm a completed wedding; account state is separate',()=>{
 for(const [date,kind] of [[null,'unset'],['2026-12-12','future'],['2026-12-11','today'],['2026-12-10','past']])assert.equal(model(null,date,'2026-12-11',null).wedding.kind,kind);
 assert.equal(model(null,null,'2026-12-11','Synthetic').connection,'connected');
 assert.equal(model(null,null,'2026-12-11',null).connection,'unconnected');
 for(const name of [undefined,'','   '])assert.equal(model(null,null,'2026-12-11',name).connection,'unknown');
});
