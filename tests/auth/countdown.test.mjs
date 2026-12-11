import test from 'node:test';
import assert from 'node:assert/strict';
import {weddingCountdown as model} from '../../src/features/home/countdown.mjs';
import {malaysiaDay} from '../../src/features/workspace/milestone-state.mjs';
test('C4.1 countdown uses calendar days, singular, today and past without marriage inference',()=>{
 assert.deepEqual(model('2027-06-19','2026-12-11'),{kind:'future',date:'2027-06-19',days:190});
 assert.deepEqual(model('2026-12-12','2026-12-11'),{kind:'future',date:'2026-12-12',days:1});
 assert.deepEqual(model('2026-12-11','2026-12-11'),{kind:'today',date:'2026-12-11',days:0});
 assert.deepEqual(model('2026-12-10','2026-12-11'),{kind:'past',date:'2026-12-10',days:-1});
});
test('C4.1 leap years, century boundaries, year rollover and full supported range',()=>{
 for(const [date,today,days] of [['2028-03-01','2028-02-28',2],['2100-03-01','2100-02-28',1],['2000-03-01','2000-02-28',2],['2027-01-01','2026-12-31',1],['9999-12-31','1900-01-01',2958463]])assert.equal(model(date,today).days,days);
});
test('C4.1 changes at Malaysia midnight independent of UTC/local DST',()=>{
 const before=malaysiaDay(Date.parse('2026-12-11T15:59:59.999Z')),after=malaysiaDay(Date.parse('2026-12-11T16:00:00Z'));
 assert.equal(before,'2026-12-11');assert.equal(after,'2026-12-12');
 assert.equal(model('2026-12-12',before).kind,'future');assert.equal(model('2026-12-12',after).kind,'today');
 assert.equal(model('2027-03-15','2027-03-13').days,2);
});
test('C4.1 unset and malformed values stay distinct and never manufacture a date',()=>{
 assert.deepEqual(model(null,'2026-12-11'),{kind:'unset'});
 for(const x of ['',undefined,'2027-02-29','2026-02-31','1899-12-31','10000-01-01','2026-12-11T00:00:00Z'])assert.deepEqual(model(x,'2026-12-11'),{kind:'unavailable'});
 assert.deepEqual(model(null,'invalid'),{kind:'unavailable'});
});

test('C4.4 both Home wedding views share chronology validation',async()=>{
 const {relationshipMilestones}=await import('../../src/features/home/relationship-milestones.mjs');
 for(const [a,w,kind] of [['2026-12-10','2026-12-09','unavailable'],['2026-12-12','2026-12-11','unavailable'],['2026-12-11','2026-12-11','today'],[null,'2026-12-12','future'],['bad','2026-12-10','past'],['2026-12-10',null,'unset'],['2026-12-10','2027-02-29','unavailable']]){
  const countdown=model(w,'2026-12-11',a),timeline=relationshipMilestones(a,w,'2026-12-11',null).wedding;
  assert.equal(countdown.kind,kind);assert.equal(timeline.kind,kind);
  assert.equal(countdown.date,timeline.date);
 }
});
