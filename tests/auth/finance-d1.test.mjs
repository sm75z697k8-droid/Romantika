import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,readdirSync} from 'node:fs';
import {createSetupStore} from '../../server/finance/setup.mjs';
import {createSummaryStore} from '../../server/finance/summary.mjs';
const require=createRequire(import.meta.url);
const {Miniflare}=createRequire(require.resolve('wrangler/package.json'))('miniflare');
test('isolated local D1 runtime: migration, atomic setup, concurrent partners and rollback',async()=>{
 const mf=new Miniflare({workers:[{name:'finance-rehearsal',modules:true,script:'export default {fetch(){return new Response("synthetic")}}',compatibilityDate:'2026-11-29',d1Databases:['DB']}]});
 try{
  const db=await mf.getD1Database('DB','finance-rehearsal');
  // D1 exec splits on newlines; preserve full trigger statements via prepared batches.
  const dir=new URL('../../server/migrations/',import.meta.url);
  const sql=[...readdirSync(dir).filter(x=>x.endsWith('.sql')).sort().map(x=>readFileSync(new URL(x,dir),'utf8')),readFileSync(new URL('../../server/finance/staged-ledger.sql',import.meta.url),'utf8')];
  for(const source of sql){
   const statements=[];let buf='',trigger=false;
   for(const line of source.split('\n')){
    const l=line.trim();if(!l||l.startsWith('--'))continue;
    if(/^CREATE TRIGGER/i.test(l))trigger=true;
    buf+=line+'\n';
    if(trigger){if(/END;\s*$/i.test(l)&&(/^END;$/i.test(l)||/^CREATE TRIGGER/i.test(l))){statements.push(buf.trim());buf='';trigger=false;}}
    else if(l.endsWith(';')){statements.push(buf.trim());buf='';}
   }
   assert.equal(buf.trim(),'');await db.batch(statements.map(s=>db.prepare(s)));
  }
  const now=2000000000;
  await db.batch([
   db.prepare("INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1)"),
   db.prepare("INSERT INTO profiles VALUES('owner','Synthetic Owner','en',1,100,101),('partner','Synthetic Partner','ms',1,100,101)"),
   db.prepare("INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103)"),
   db.prepare("INSERT INTO workspace_invitations VALUES('space','invite','invite-hash','partner@example.test',104,86504,NULL,NULL,NULL)"),
   db.prepare("UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner'"),
   ...['owner','partner'].map(s=>db.prepare('INSERT INTO auth_sessions VALUES(?,?,?,?,?,?,NULL)').bind(s+'-hash',s,'synthetic-only',now-1,now+100,now+100))
  ]);
  const setup=createSetupStore(db),summary=createSummaryStore(db),v={label:'Synthetic ASB',openingSen:5000,targetSen:30000,expectedRevision:0};
  await db.prepare("CREATE TRIGGER synthetic_failure BEFORE INSERT ON finance_goals BEGIN SELECT RAISE(ABORT,'test rollback'); END;").run();
  await assert.rejects(setup.create('owner','owner-hash',v,now));
  for(const t of ['finance_accounts','finance_events','finance_goals'])assert.equal((await db.prepare('SELECT count(*) n FROM '+t).first()).n,0);
  await db.prepare('DROP TRIGGER synthetic_failure').run();
  const results=await Promise.all([setup.create('owner','owner-hash',v,now),setup.create('partner','partner-hash',v,now)]);
  assert.deepEqual(results.sort(),['conflict','created']);
  const a=await summary.read('owner','owner-hash',now),b=await summary.read('partner','partner-hash',now);
  assert.deepEqual(a,b);assert.equal(a.balanceSen,5000);assert.equal(a.targetSen,30000);
  assert.equal(await summary.read('partner','owner-hash',now),null);
  await db.prepare("UPDATE auth_sessions SET revoked_at=1 WHERE subject='partner'").run();
  assert.equal(await summary.read('partner','partner-hash',now),null);
 }finally{await mf.dispose();}
});
