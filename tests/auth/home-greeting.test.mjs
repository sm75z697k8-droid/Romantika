import test from 'node:test';
import assert from 'node:assert/strict';
import {homeGreeting} from '../../src/features/home/greeting.mjs';
const at=(iso,locale='en',name='Alya')=>homeGreeting(new Date(iso),locale,name);
test('greeting uses Malaysia time independently of browser timezone',()=>{
 for(const [iso,expected] of [['2026-12-02T21:00:00Z','Good morning'],['2026-12-03T04:00:00Z','Good afternoon'],['2026-12-03T09:59:59Z','Good afternoon'],['2026-12-03T10:00:00Z','Good evening'],['2026-12-03T16:00:00Z','Good evening']])assert.equal(at(iso).greeting,expected);
});
test('MYT civil date changes at local midnight',()=>{
 assert.equal(at('2026-12-03T15:59:59Z').dateTime,'2026-12-03');
 assert.equal(at('2026-12-03T16:00:00Z').dateTime,'2026-12-04');
 assert.equal(at('2026-12-03T16:00:00Z').date,'Friday, 4 December');
});
test('Malay greetings follow local day periods',()=>{
 for(const [iso,expected] of [['2026-12-03T00:00:00Z','Selamat pagi'],['2026-12-03T04:00:00Z','Selamat tengah hari'],['2026-12-03T07:00:00Z','Selamat petang'],['2026-12-03T11:00:00Z','Selamat malam']])assert.equal(at(iso,'ms').greeting,expected);
 assert.match(at('2026-12-03T04:00:00Z','ms').date,/Disember/i);
});
test('display name is sourced from profile and only trimmed; no guessed identity',()=>{
 assert.equal(at('2026-12-03T04:00:00Z','en','  Nur Alya  ').name,'Nur Alya');
 assert.equal(at('2026-12-03T04:00:00Z','en','').name,'');
 assert.equal(at('2026-12-03T04:00:00Z','en','李').name,'李');
});

test('time period and supporting sentence change deterministically in English',()=>{
 for(const [iso,period,note] of [['2026-12-03T00:00:00Z','morning','A new day, a little closer to forever.'],['2026-12-03T04:00:00Z','afternoon','Every little step brings us closer.'],['2026-12-03T10:00:00Z','evening','Another day of building our tomorrow.'],['2026-12-03T11:00:00Z','night','Our dreams are worth every little step.']]){const x=homeGreeting(new Date(iso),'en','Alya',true);assert.equal(x.period,period);assert.equal(x.note,note);}
});
test('unconnected workspace receives positive localized copy without invitation pressure',()=>{
 const now=new Date('2026-12-03T04:00:00Z');
 assert.equal(homeGreeting(now,'en','Alya',false).note,'Every beautiful future begins somewhere.');
 assert.equal(homeGreeting(now,'ms','Alya',false).note,'Setiap masa depan yang indah bermula dengan satu langkah.');
 assert.notEqual(homeGreeting(now,'ms','Alya',true).note,homeGreeting(now,'ms','Alya',false).note);
});
test('long Unicode display names are preserved without truncation',()=>{
 const name='Nur Aisyah ' + '李'.repeat(48);assert.equal(at('2026-12-03T04:00:00Z','ms',name).name,name);
});
