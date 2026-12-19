// Shared with the offline owner tool and Node 24. No I/O or persistence.
// Only publicCode() returns a value intended for transfer to the operator.
const rsa = { name: 'RSA-OAEP', hash: 'SHA-256' };
const aes = { name: 'AES-GCM', length: 256 };
const te = new TextEncoder();
const keyFormat = 'romantika-phone-key-v1';
const archiveFormat = 'romantika-phone-archive-v1';
const coreFormat = 'romantika-durable-v4';
const maxPlain = 1024 * 1024;
const fresh = size => crypto.getRandomValues(new Uint8Array(size));
const utf8 = text => te.encode(text);
const bytes = value => utf8(JSON.stringify(value));
const assert = ok => { if (!ok) throw Error('Verification failed'); };
const shape = (obj, names) => assert(obj && typeof obj === 'object' && !Array.isArray(obj)
  && Object.keys(obj).sort().join(' ') === names.split(' ').sort().join(' '));
function b64(buffer) {
  const data = new Uint8Array(buffer);
  let result = '';
  for (let i = 0; i < data.length; i += 16384) result += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(result);
}
function binary(s, min, max = min) {
  assert(typeof s === 'string' && s.length <= Math.ceil(max / 3) * 4);
  const b = Uint8Array.from(atob(s), ch => ch.charCodeAt(0));
  assert(b.length >= min && b.length <= max && b64(b) === s);
  return b;
}
function join(a, b) {
  const out = new Uint8Array(a.length + b.length);
  out.set(a); out.set(b, a.length);
  return out;
}
export async function digest(data) {
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf), n => n.toString(16).padStart(2, '0')).join('');
}
function parseExact(raw, max) {
  assert(typeof raw === 'string' && raw.length > 0 && raw.length <= max);
  const x = JSON.parse(raw);
  assert(JSON.stringify(x) === raw);
  return x;
}
async function publicInfo(spki) {
  const encoded = binary(spki, 400, 450);
  const key = await crypto.subtle.importKey('spki', encoded, rsa, true, ['encrypt', 'wrapKey']);
  assert(key.algorithm.modulusLength === 3072 && b64(key.algorithm.publicExponent) === 'AQAB');
  assert(b64(await crypto.subtle.exportKey('spki', key)) === spki);
  const id = (await digest(encoded)).slice(0, 32);
  return {key, id, code: 'RPK1.' + spki.replaceAll('+','-').replaceAll('/','_').replace(/=+$/, '') + '.' + id};
}
export async function readRecipient(code) {
  assert(typeof code === 'string' && /^RPK1\.[A-Za-z0-9_-]{534,600}\.[a-f0-9]{32}$/.test(code));
  const token = code.split('.')[1].replaceAll('-', '+').replaceAll('_', '/');
  const info = await publicInfo(token.padEnd(Math.ceil(token.length / 4) * 4, '='));
  assert(info.code === code);
  return {key: info.key, id: info.id};
}
async function wrappingKey(password, salt) {
  assert(typeof password === 'string' && /^[!-~]{20,128}$/.test(password));
  const pass = utf8(password);
  try {
    const material = await crypto.subtle.importKey('raw', pass, 'PBKDF2', false, ['deriveKey']);
    return await crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', iterations:600000, salt},
      material, aes, false, ['wrapKey', 'unwrapKey']);
  } finally { pass.fill(0); }
}
function keyParams(role, spki, salt, iv) {
  return {name:'AES-GCM', iv, additionalData: bytes([keyFormat, role, spki, b64(salt)]), tagLength:128};
}
export async function makeCopies(password) {
  assert(typeof password === 'string' && /^[!-~]{20,128}$/.test(password));
  const pair = await crypto.subtle.generateKey({...rsa, modulusLength:3072, publicExponent:new Uint8Array([1,0,1])},
    true, ['wrapKey','unwrapKey','encrypt','decrypt']);
  const spki = b64(await crypto.subtle.exportKey('spki', pair.publicKey));
  async function protect(role) {
    const salt = fresh(32), iv = fresh(12);
    const key = await wrappingKey(password, salt);
    const wrapped = await crypto.subtle.wrapKey('pkcs8', pair.privateKey, key, keyParams(role,spki,salt,iv));
    return JSON.stringify({format:keyFormat, role, spki, salt:b64(salt), iv:b64(iv), wrapped:b64(wrapped)});
  }
  return {id:(await publicInfo(spki)).id, a:await protect('A'), b:await protect('B')};
}
async function openKey(raw, password) {
  const file = parseExact(raw, 6000);
  shape(file, 'format role spki salt iv wrapped');
  const {format, role, spki, salt, iv, wrapped} = file;
  assert(format === keyFormat && (role === 'A' || role === 'B'));
  const info = await publicInfo(spki);
  const params = keyParams(role, spki, binary(salt,32), binary(iv,12));
  const protection = await wrappingKey(password, binary(salt,32));
  const privateKey = await crypto.subtle.unwrapKey('pkcs8',binary(wrapped,1500,3000),protection,
    params, rsa, false, ['unwrapKey','decrypt']);
  // Challenge both halves, including after file import on a different device.
  const nonce = fresh(32);
  const test = await crypto.subtle.encrypt({name:rsa.name}, info.key, nonce);
  const opened = await crypto.subtle.decrypt({name:rsa.name}, privateKey, test);
  assert(b64(opened) === b64(nonce));
  return {privateKey, id:info.id, code:info.code, role};
}
export async function publicCode(a, b, password, recoveryPassword) {
  const first = await openKey(a, password);
  const second = await openKey(b, recoveryPassword);
  assert(first.role === 'A' && second.role === 'B' && first.code === second.code);
  return first.code;
}

// V4 uses the repository's own envelope. Only the random data key is transported
// with RSA-OAEP. A separately delivered file digest authenticates the source.
async function label(id, captured, envelope) {
  return {name:rsa.name, label:bytes([archiveFormat,id,captured,await digest(bytes(envelope))])};
}
export async function sealForOwner(snapshot, code) {
  const {key, id} = await readRecipient(code);
  assert(snapshot?.format === coreFormat);
  const payload = bytes(snapshot);
  try {
    assert(payload.length <= maxPlain);
    const dataKey = await crypto.subtle.generateKey(aes,true,['encrypt','decrypt']);
    const iv = fresh(12);
    const sealed = new Uint8Array(await crypto.subtle.encrypt(
      {name:aes.name,iv,additionalData:utf8(coreFormat),tagLength:128},dataKey,payload));
    const envelope = {format:coreFormat,iv:b64(iv),tag:b64(sealed.slice(-16)),ciphertext:b64(sealed.slice(0,-16))};
    const captured = new Date().toISOString();
    const wrapped = await crypto.subtle.wrapKey('raw',dataKey,key,await label(id,captured,envelope));
    const archive = JSON.stringify({format:archiveFormat,id,captured,wrapped:b64(wrapped),envelope});
    return {archive, sha256:await digest(utf8(archive))};
  } finally { payload.fill(0); }
}
export async function inspectArchive(raw, sha256, keyFile, password, verify) {
  assert(typeof verify === 'function' && /^[a-f0-9]{64}$/.test(sha256) && typeof raw === 'string' && raw.length <= 1500000);
  assert(await digest(utf8(raw)) === sha256);
  const box = parseExact(raw, 1500000);
  shape(box, 'format id captured wrapped envelope');
  const {format,id,captured,wrapped,envelope} = box;
  assert(format === archiveFormat && typeof captured === 'string' && new Date(captured).toISOString() === captured);
  shape(envelope,'format iv tag ciphertext');
  assert(envelope.format === coreFormat);
  const recipient = await openKey(keyFile,password);
  assert(recipient.id === id);
  const key = await crypto.subtle.unwrapKey('raw', binary(wrapped,384), recipient.privateKey,
    await label(id,captured,envelope), aes, false, ['decrypt']);
  assert(key.algorithm.length === 256);
  const data = new Uint8Array(await crypto.subtle.decrypt(
    {name:aes.name,iv:binary(envelope.iv,12),additionalData:utf8(coreFormat),tagLength:128},
    key, join(binary(envelope.ciphertext,1,maxPlain),binary(envelope.tag,16))));
  try {
    const snapshot = parseExact(new TextDecoder('utf-8',{fatal:true}).decode(data),maxPlain);
    assert(snapshot.format === coreFormat);
    return await verify(snapshot,captured);
  } finally { data.fill(0); }
}
