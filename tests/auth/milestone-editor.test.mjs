import test from 'node:test';
import assert from 'node:assert/strict';
import {malaysiaDay,dateDistance,dateErrors,changedDates} from '../../src/features/workspace/milestone-state.mjs';
test('Milestones use Malaysia calendar midnight and leap-day distance',()=>{
 assert.equal(malaysiaDay(Date.parse('2026-12-02T15:59:59Z')),'2026-12-02');
 assert.equal(malaysiaDay(Date.parse('2026-12-02T16:00:00Z')),'2026-12-03');
 assert.equal(dateDistance('2024-03-01','2024-02-28'),2);
 assert.equal(dateDistance('2024-02-29','2024-03-01'),-1);
 assert.equal(dateDistance('2026-02-29','2026-03-01'),null);
});
test('Milestones validate optional and past dates and identify specific errors',()=>{
 const today='2026-12-03';
 assert.deepEqual(dateErrors({anniversary:'',weddingDate:''},today),{anniversary:null,weddingDate:null});
 assert.equal(dateErrors({anniversary:'2026-12-04',weddingDate:''},today).anniversary,'future');
 assert.equal(dateErrors({anniversary:'2025-01-01',weddingDate:'2024-01-01'},today).weddingDate,'chronology');
 assert.equal(dateErrors({anniversary:'2024-01-01',weddingDate:'2025-01-01'},today).weddingDate,null);
 assert.equal(dateErrors({anniversary:'2025-02-29',weddingDate:''},today).anniversary,'invalid');
});
test('Clearing an existing date is a change; unchanged or restored drafts are clean',()=>{
 const original={anniversary:'2020-02-29',weddingDate:'2028-01-01'};
 assert.equal(changedDates({...original},original),false);
 assert.equal(changedDates({...original,anniversary:''},original),true);
 assert.equal(changedDates({anniversary:'',weddingDate:''},{anniversary:'',weddingDate:''}),false);
});
