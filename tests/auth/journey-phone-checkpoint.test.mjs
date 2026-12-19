import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {test} from 'node:test';
import {createRehearsalDatabase,snapshot} from '../../tools/data-assurance/rehearsal.mjs';
import {makeCopies,publicCode,readRecipient,digest,inspectArchive} from '../../tools/data-assurance/phone/keys.mjs';
import {validateSnapshot} from '../../tools/data-assurance/phone/records.mjs';
import {checkpoint,checkpointReceipt,verifyCheckpointReadback} from '../../tools/data-assurance/phone/capture.mjs';
import {restorePhoneCheckpoint} from '../../tools/data-assurance/phone/restore.mjs';

function seed(t) {
  const db = createRehearsalDatabase({finance:true,contributions:true});
  t.after(()=>db.close());
  db.exec(`
    INSERT INTO auth_allowed_users VALUES('owner',1),('partner',1);
    INSERT INTO profiles VALUES('owner','Owner ✨','en',1,100,101),('partner','Test Partner','ms',1,100,101);
    INSERT INTO workspaces VALUES('space','owner',NULL,NULL,102,103);
    INSERT INTO workspace_invitations VALUES('space','demo','example','partner@example.test',104,86504,NULL,NULL,NULL);
    UPDATE workspace_invitations SET accepted_at=105,accepted_by='partner';
    INSERT INTO finance_accounts VALUES('acct','space','owner','Sample','wedding','shared',106);
    INSERT INTO finance_events VALUES(1,'opening','space','owner','${'1'.repeat(64)}','opening',5000,NULL,'acct',NULL,107);
    INSERT INTO finance_events VALUES(2,'deposit','space','partner','${'2'.repeat(64)}','contribution',1234,NULL,'acct',NULL,108);
    INSERT INTO finance_contribution_attributions VALUES('deposit','space','partner');
  `);
  return db;
}
const envelope = row => ({success:true,result:[{success:true,meta:{changed_db:false,rows_written:0},results:[row]}]});
const password = randomUUID();
const copies = await makeCopies(password);
const code = await publicCode(copies.a,copies.b,password,password);
const opts = {code,confirmedId:copies.id,quiet:true,notifications:false,journey:false};

test('J5.3 phone files must be distinct, password-protected, authentic and paired before producing the public code',async()=>{
  const other = await makeCopies(password);
  assert.equal((await readRecipient(code)).key.type,'public');
  assert.equal((await readRecipient(code)).id,copies.id);
  assert.match(code,/^RPK1\.[a-zA-Z0-9_-]{563}\.[a-f0-9]{32}$/);
  assert(!code.includes(password) && !copies.a.includes(password));
  for(const [one,two,pass] of [
    [copies.a,other.b,password],[copies.a,copies.a,password],[copies.b,copies.a,password],
    [copies.a,copies.b,randomUUID()],[copies.a,copies.b.slice(1),password],
    [copies.a,copies.a.replace('"role":"A"','"role":"B"'),password]
  ])await assert.rejects(publicCode(one,two,password,pass));
  await assert.rejects(makeCopies('too short'));
  await assert.rejects(readRecipient(copies.a));
  await assert.rejects(readRecipient(code.slice(0,-1)+(code.endsWith('0')?'1':'0')));
});

test('J5.3 V4 reads are atomic and reproducible, both key copies recover exact durable fields without reviving access',async t=>{
  const db=seed(t), before=snapshot(db), calls=[];
  const query=sql=>{calls.push(sql);return envelope(db.prepare(sql).get())};
  const sealed=await checkpoint({...opts,query});
  assert.equal(calls.length,2);
  assert.equal(calls[0],calls[1]);
  assert.match(calls[0],/^SELECT /);
  assert.doesNotMatch(calls[0],/;|--|\b(enabled|auth_sessions|workspace_invitations|recipient_email|encrypted_credentials|push_devices|journey_photos)\b|SELECT \*/);
  assert.doesNotMatch(sealed.archive,/Owner ✨|Test Partner|partner@example|auth_allowed_users|finance_events/);
  const second=await checkpoint({...opts,query});
  assert.notEqual(second.sha256,sealed.sha256);
  for(const copy of [copies.a,copies.b]){
    await inspectArchive(sealed.archive,sealed.sha256,copy,password,payload=>{
      assert.equal(validateSnapshot(payload),true);
      assert.deepEqual(payload,before);
    });
    const restored=await restorePhoneCheckpoint({...sealed,copy,password});
    try{
      assert.deepEqual(snapshot(restored),before);
      assert.equal(restored.prepare('SELECT balance_sen n FROM finance_account_balances').get().n,6234);
      assert.equal(restored.prepare('SELECT sum(enabled) n FROM auth_allowed_users').get().n,0);
      for(const name of ['auth_sessions','auth_activations','workspace_invitations','auth_password_resets']){
        assert.equal(restored.prepare('SELECT count(*) n FROM '+name).get().n,0);
      }
      assert.equal(restored.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
      assert.deepEqual(restored.prepare('PRAGMA foreign_key_check').all(),[]);
    }finally{restored.close()}
  }
  assert.deepEqual(before,snapshot(db));
  assert.equal(db.prepare('SELECT sum(enabled) n FROM auth_allowed_users').get().n,2);
  assert.equal(db.prepare('SELECT count(*) n FROM workspace_invitations').get().n,1);
});

test('J5.3 wrong recipients and unsafe gates stop before reading, schema drift and changing sources return no archive',async t=>{
  const db=seed(t);
  let reads=0;
  const query=sql=>{reads++;return envelope(db.prepare(sql).get())};
  for(const bad of [{code:copies.a},{confirmedId:'other'},{quiet:false},{notifications:true},{journey:true}]){
    await assert.rejects(checkpoint({...opts,query,...bad}),/Checkpoint refused/);
  }
  assert.equal(reads,0);
  for(const alter of [
    r=>{r.success=false},r=>{r.result[0].meta.rows_written=1},r=>{r.result[0].meta.changed_db=true},
    r=>{r.result[0].results[0].violations=1},r=>{r.result[0].results[0].profiles='[]'},
    r=>{r.result[0].results[0].finance_events='[{"amount_sen":1.1}]'},
    r=>{r.result[0].results[0].auth_allowed_users='[{"subject":"owner","enabled":1}]'},
    r=>{r.result[0].results[0].finance_goals='[{"workspace_id":"w"}]'},
    r=>{r.result[0].results[0].auth_sessions='[]'}
  ])await assert.rejects(checkpoint({...opts,query:sql=>{const r=query(sql);alter(r);return r}}),/Checkpoint refused/);
  let turn=0;
  await assert.rejects(checkpoint({...opts,query:sql=>{
    if(turn++)db.exec("UPDATE profiles SET display_name='Other' WHERE user_id='owner'");
    return query(sql);
  }}),/Checkpoint refused/);
  assert.equal(turn,2);
  db.exec('CREATE TABLE unexpected (id INTEGER)');
  await assert.rejects(checkpoint({...opts,query}),/Checkpoint refused/);
});

test('J5.3 a private partner account or unrelated identity stops the whole checkpoint', async t=>{
  const db=seed(t);
  const check=async()=>{
    let rows;
    await assert.rejects(checkpoint({...opts,query:sql=>{
      rows=db.prepare(sql).all();
      return {success:true,result:[{success:true,meta:{changed_db:false,rows_written:0},results:rows}]};
    }}),/Checkpoint refused/);
    assert.deepEqual(rows,[]);
  };
  db.exec("SAVEPOINT fixture; INSERT INTO finance_accounts VALUES('other','space','partner','Only mine','wedding','private',109)");
  await check();
  db.exec("ROLLBACK TO fixture; INSERT INTO auth_allowed_users VALUES('unrelated',0)");
  await check();
});

test('J5.3 exact text and binary readback pass, failed reads preserve the original receipt without exposing contents',async t=>{
  const db=seed(t);
  const sealed=await checkpoint({...opts,query:sql=>envelope(db.prepare(sql).get())});
  const receipt=await checkpointReceipt(sealed);
  const raw=Buffer.from(sealed.archive);
  assert.deepEqual(receipt,{sha256:sealed.sha256,byteLength:raw.length});
  assert(Object.isFrozen(receipt));
  for(const value of [sealed.archive,new Uint8Array(raw),Buffer.concat([Buffer.of(0),raw]).subarray(1)]){
    assert.deepEqual(await verifyCheckpointReadback(receipt,async()=>value),{verified:true,...receipt});
  }
  const altered=Buffer.from(raw);altered[altered.length-3]^=1;
  const invalid=[altered,raw.subarray(1),sealed.archive+'\n','\ufeff'+sealed.archive,JSON.parse(sealed.archive),null];
  for(const value of invalid) {
    assert.deepEqual(await verifyCheckpointReadback(receipt,async()=>value),{verified:false,...receipt});
  }
  let calls=0;
  const failed=await verifyCheckpointReadback(receipt,async()=>{calls++;throw Error('private upstream details')});
  assert.deepEqual(failed,{verified:false,...receipt});
  assert.equal(calls,1);
  await assert.rejects(checkpointReceipt({...sealed,archive:sealed.archive+'\n'}),/Checkpoint refused/);
  await assert.rejects(verifyCheckpointReadback({...receipt,sha256:''},()=>calls++),/Checkpoint refused/);
  assert.equal(calls,1);
});

test('J5.3 reject wrong password, digest substitution, altered metadata, wrapped key and encrypted payload',async t=>{
  const db=seed(t);
  const sealed=await checkpoint({...opts,query:sql=>envelope(db.prepare(sql).get())});
  const recover=overrides=>restorePhoneCheckpoint({...sealed,copy:copies.b,password,...overrides});
  await assert.rejects(recover({password:randomUUID()}),/Recovery refused/);
  await assert.rejects(recover({sha256:'0'.repeat(64)}),/Recovery refused/);
  const modify=s=>(s[0]==='A'?'B':'A')+s.slice(1);
  for(const change of [
    x=>{x.captured='2001-01-01T00:00:00.000Z'},x=>{x.wrapped=modify(x.wrapped)},
    x=>{x.envelope.ciphertext=modify(x.envelope.ciphertext)},x=>{x.envelope.iv=modify(x.envelope.iv)},
    x=>{x.envelope.tag=modify(x.envelope.tag)},x=>{x.extra=true}
  ]){
    const box=JSON.parse(sealed.archive);change(box);
    const archive=JSON.stringify(box);
    await assert.rejects(recover({archive,sha256:await digest(Buffer.from(archive))}),/Recovery refused/);
  }
});
