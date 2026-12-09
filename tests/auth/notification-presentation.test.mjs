import test from 'node:test';
import assert from 'node:assert/strict';
import {parseInbox,parsePreferences,redactInbox,groupInbox,dayKey,preferencePayload} from '../../src/features/notifications/notification-state.mjs';
const preferences={revision:1,contributions:true,corrections:true,showAmounts:true,badge:true};
const item={eventId:'a'.repeat(64),kind:'contribution',createdAt:Date.parse('2026-12-09T16:05:00Z')/1000,readAt:null,amountSen:83500};
test('notification DTO is allowlisted, validated, and redacted without modifying server data',()=>{
 const v={preferences,items:[{...item,secret:'private'}],unread:1,recipientId:'not exposed'};
 const result=parseInbox(v);assert.deepEqual(result,{preferences,items:[item],unread:1});
 assert.equal(redactInbox(result).items[0].amountSen,null);assert.equal(result.items[0].amountSen,83500);
 for(const invalid of [{...v,unread:0},{...v,items:[item,item]},{...v,items:[{...item,amountSen:-1}]},{...v,preferences:{...preferences,showAmounts:false}},{...v,items:[{...item,eventId:'wrong'}]},{...v,items:[{...item,kind:'expense'}]}])assert.equal(parseInbox(invalid),null);
 assert.equal(parsePreferences({...preferences,revision:-1}),null);
 assert.deepEqual(preferencePayload(preferences),{expectedRevision:1,contributions:true,corrections:true,showAmounts:true,badge:true});
});
test('notification day groups use Malaysian calendar boundary and preserve server order',()=>{
 const earlier={...item,eventId:'b'.repeat(64),createdAt:Date.parse('2026-12-09T15:59:00Z')/1000};
 assert.notEqual(dayKey(item.createdAt),dayKey(earlier.createdAt));
 assert.deepEqual(groupInbox([item,earlier]).map(g=>g.items),[[item],[earlier]]);
});
