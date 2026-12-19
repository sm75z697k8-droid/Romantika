// For a supervised, read-only V4 checkpoint. No credentials, target, logging,
// SQL input, network code or production binding live in this module.
import {digest, readRecipient, sealForOwner} from './keys.mjs';
import {fields, validateSnapshot} from './records.mjs';

const acceptedSchemas = new Set([
  // Reference migrations 001–010 and reviewed historical spacing, respectively.
  '037185ae7b5289a615d9f62704f92a07f7c7f80acb57f3c8422ce18ddc3c0557',
  'ad67d0e7840a6d4f768d4818674e6fc8ef037af59500ebe8b75219db6c020e9f'
]);
const schemaSQL = "SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE name NOT LIKE 'sqlite_%' AND name NOT IN ('_cf_KV','d1_migrations') AND tbl_name NOT IN ('_cf_KV','d1_migrations') ORDER BY type,name";
const encode = str => new TextEncoder().encode(str);
const stop = () => { throw Error('Checkpoint refused'); };
function aggregate(columns, query) {
  const entries = columns.map(c => "'" + c + "'," + c).join(',');
  return '(SELECT json_group_array(json_object(' + entries + ')) FROM (' + query + '))';
}
const tables = Object.keys(fields);
const columns = tables.map(table => {
  const names = fields[table].split(' ');
  const order = table === 'finance_goals' ? 'workspace_id,revision' : names[0];
  const select = 'SELECT ' + names.join(',') + ' FROM ' + table + ' ORDER BY ' + order + ' LIMIT 10001';
  return aggregate(names,select) + ' AS ' + table;
});
const ddl = aggregate(['type','name','tbl_name','sql'],schemaSQL) + ' AS definitions';
// Keep all nine durable projections and their schema in one SQLite read.
// An extra row over the per-table limit causes rejection, never truncation.
// A single owner's decryption key must not confer access to a partner's
// private accounts or unlinked identities. Abort the entire read on ambiguity.
const scope = [
  '(SELECT count(*) FROM workspaces)=1',
  'NOT EXISTS (SELECT 1 FROM auth_allowed_users u WHERE NOT EXISTS (SELECT 1 FROM workspace_members m WHERE m.user_id=u.subject))',
  'NOT EXISTS (SELECT 1 FROM finance_accounts a JOIN workspaces w ON w.id=a.workspace_id WHERE a.visibility<>\'shared\' AND a.created_by<>w.owner_id)'
].join(' AND ');
const statement = 'SELECT ' + [ddl,'(SELECT count(*) FROM pragma_foreign_key_check) AS violations',...columns].join(', ') + ' WHERE ' + scope;

export async function checkpoint({query,code,confirmedId,quiet,notifications,journey}) {
  try {
    if (quiet !== true || notifications !== false || journey !== false || typeof query !== 'function') stop();
    const recipient = await readRecipient(code);
    if (confirmedId !== recipient.id) stop();
    async function read() {
      const reply = await query(statement);
      const item = reply?.result?.[0], row = item?.results?.[0];
      if (reply?.success !== true || reply.result.length !== 1 || item.success !== true ||
          item.meta?.changed_db !== false || item.meta?.rows_written !== 0 || item.results.length !== 1 ||
          row.violations !== 0 || Object.keys(row).length !== tables.length + 2) stop();
      if (!acceptedSchemas.has(await digest(encode(row.definitions)))) stop();
      const data = Object.fromEntries(tables.map(t => [t,JSON.parse(row[t])]));
      const snapshot = {format:'romantika-durable-v4',data};
      validateSnapshot(snapshot);
      if (data.auth_allowed_users.some(u => !data.workspace_members.some(m => m.user_id === u.subject)) ||
          data.finance_accounts.some(a => a.visibility !== 'shared' && a.created_by !== data.workspaces[0].owner_id)) stop();
      const serialized = JSON.stringify(snapshot);
      if (encode(serialized).length > 1048576) stop();
      return serialized;
    }
    const first = await read();
    if (first !== await read()) stop();
    return await sealForOwner(JSON.parse(first),code);
  } catch { stop(); }
}

// Save this receipt privately before sending the archive to a new destination.
// Its digest must come from the seal, never from the object being checked.
export async function checkpointReceipt(sealed) {
  const {archive,sha256} = sealed ?? {};
  if (typeof archive !== 'string' || archive.length > 1500000 ||
      typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256)) stop();
  const data = encode(archive);
  if (!data.length || data.length > 1500000 || await digest(data) !== sha256) stop();
  return Object.freeze({sha256,byteLength:data.length});
}

// Some transports return a UTF-8 string for JSON even with an octet-stream
// upload. Compare exact bytes. Never trim, parse/reserialize, or retry a write.
export async function verifyCheckpointReadback(receipt, read) {
  const {sha256,byteLength} = receipt ?? {};
  if (typeof sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(sha256) ||
      !Number.isSafeInteger(byteLength) || byteLength < 1 || byteLength > 1500000 ||
      typeof read !== 'function') stop();
  let verified = false;
  try {
    const response = await read();
    const data = typeof response === 'string' && response.length <= byteLength ? encode(response) : response;
    verified = data instanceof Uint8Array && data.byteLength === byteLength && await digest(data) === sha256;
  } catch {
    // Do not forward upstream errors or bodies. Preserve the original digest.
  }
  return {verified,sha256,byteLength};
}
