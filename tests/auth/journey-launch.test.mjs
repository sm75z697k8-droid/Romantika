import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createWorker } from '../../server/worker.mjs';
import { createJourneyStore } from '../../server/journey/handler.mjs';

const config = JSON.parse(readFileSync(new URL('../../wrangler.jsonc', import.meta.url), 'utf8'));
const origin = 'https://journey.example.test';
const id = '1'.repeat(64);

test('Journey release only enables private media, with no delivery or scheduled job', () => {
  assert.equal(config.vars.JOURNEY_ENABLED, 'true');
  assert.equal(config.vars.JOURNEY_SCHEMA_READY, 'true');
  assert.deepEqual(config.r2_buckets, [{ binding:'JOURNEY_MEDIA', bucket_name:'romantika-journey-private-v1' }]);
  for (const flag of ['PUSH_ENABLED','NOTIFICATIONS_ENABLED','PUSH_SCHEMA_READY']) {
    assert.equal(config.vars[flag], 'false');
  }
  assert.deepEqual(config.triggers?.crons ?? [], []);
  assert.equal(config.preview_urls, false);
});

test('Journey rejects deletion for both roles before any photo write or storage access', async () => {
  for (const subject of ['owner','partner']) {
    const worker = createWorker({resolveServices:async () => ({sessions:{authenticate:async () => ({subject})}})});
    const sql = [];
    const db = {prepare(query) {
      sql.push(query);
      return {bind:() => ({first:async () => ({workspace_id:'synthetic'})})};
    }};
    let storageAccess = 0;
    const env = {...config.vars, APP_ORIGIN:origin, AUTH_DB:db, JOURNEY_MEDIA:new Proxy({}, {
      get() { storageAccess++; throw new Error('Unexpected media access'); }
    })};
    const req = (method, path) => new Request(origin+path, {
      method, headers:{origin, cookie:'__Host-romantika_session='+id, 'content-type':'application/json'},
      body:JSON.stringify({action:'delete', id, expectedRevision:1})
    });
    const response = await worker.fetch(req('PATCH','/api/journey'),env);
    assert.equal(response.status,403);
    assert.match(response.headers.get('cache-control'),/no-store/);
    assert.equal((await response.json()).error,'photo_deletion_disabled');
    for (const path of ['/api/journey','/api/journey/photo/'+id]) {
      assert.equal((await worker.fetch(req('DELETE',path),env)).status,405);
    }
    assert.equal(await createJourneyStore(db).movePhoto(subject,id,{action:'delete',id},1),null);
    assert.equal(sql.length,1);
    assert.match(sql[0],/^SELECT workspace_id FROM workspace_members/);
    assert.equal(storageAccess,0);
  }
});
