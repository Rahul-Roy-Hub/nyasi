import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { publishNotice, stateOf } from '../lib/consent.js';
import { saveSettings } from '../lib/db.js';
import { newId, newToken, now, orgKeys, sha256, signUser } from '../lib/util.js';
import { createClient, memoryStorage } from '../public/sdk/client.js';
import { scan, forUpload } from '../scanner/scan.js';
import { withNotice } from './helpers.js';

const routes = Object.fromEntries(await Promise.all(readdirSync(new URL('../app/v1', import.meta.url)).map(async (n) => [n, await import(`../app/v1/${n}/route.js`)])));
async function call(path, body, { headers = {}, method = body === undefined ? 'GET' : 'POST' } = {}) {
  const res = await routes[path.match(/^\/v1\/(\w+)/)[1]][method](new Request(`http://kit.test${path}`, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }));
  return { status: res.status, headers: res.headers, data: res.status === 204 ? null : await res.json() };
}
const secretKey = async ({ db, org }) => {
  const key = `sk_${newToken()}`;
  await db.run('insert into nyasi.secret_keys (id, org_id, label, hash, hint, created_at) values (?, ?, ?, ?, ?, ?)', newId('ky'), org.id, 'test', sha256(key), key.slice(-4), now());
  return { authorization: `Bearer ${key}` };
};
const signFor = ({ app, org }, user) => signUser(orgKeys(app.masterKey, org.id).identitySecret, user);
const ANON = 'anon_11111111-1111-4111-8111-111111111111';

test('the notice is public and needs a known key', async () => {
  const x = await withNotice();
  const r = await call(`/v1/notice?key=${x.org.public_key}`);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('access-control-allow-origin'), '*');
  assert.equal(r.data.purposes.length, 3);
  assert.equal(r.data.links.board, 'https://dpbi.gov.in');
  assert.equal((await call('/v1/notice?key=pk_wrong')).status, 401);
  assert.equal((await call('/v1/consent', undefined, { method: 'OPTIONS' })).status, 204);
});

test('nobody can answer for another person', async () => {
  const x = await withNotice();
  const body = { key: x.org.public_key, version: 1, decisions: { offers: true } };
  assert.equal((await call('/v1/consent', { ...body, person: 'user-1' })).status, 403);
  assert.equal((await call('/v1/consent', { ...body, person: 'user-1', sig: signFor(x, 'user-2') })).status, 403);
  assert.equal((await call('/v1/state', { key: x.org.public_key, person: 'user-1', sig: 'x' })).status, 403);
  assert.equal((await call('/v1/identify', { key: x.org.public_key, anon: ANON, user: ANON })).status, 400);
  assert.equal((await call('/v1/consent', { ...body, person: 'user-1', sig: signFor(x, 'user-1') })).status, 201);
  assert.equal((await x.db.get('select count(*) as n from nyasi.consent_log')).n, 1);
});

test('bad input gets a clear answer, not a crash', async () => {
  const x = await withNotice();
  for (const body of ['', 'nope', '[]', 'null', '{"key":5}', JSON.stringify({ key: x.org.public_key }), JSON.stringify({ key: x.org.public_key, person: ANON, version: { a: 1 }, decisions: 'x' })]) {
    const r = await call('/v1/consent', body);
    assert.ok(r.status >= 400 && r.status < 500, `${body} gave ${r.status}`);
    assert.equal(typeof r.data.error, 'string');
  }
  assert.equal((await call('/v1/consent', `"${'x'.repeat(30_000)}"`)).status, 413);
});

test('only listed websites can send choices once a list is set', async () => {
  const x = await withNotice();
  await saveSettings(x.db, x.org, { origins: ['https://shop.example'] });
  const body = { key: x.org.public_key, person: ANON, version: 1, decisions: { offers: true } };
  assert.equal((await call('/v1/consent', body, { headers: { origin: 'https://evil.example' } })).status, 403);
  assert.equal((await call('/v1/consent', body, { headers: { origin: 'https://shop.example' } })).status, 201);
});

test('too many calls from one address are slowed down', async () => {
  const x = await withNotice();
  let last;
  for (let i = 0; i < 601; i++) last = await call('/v1/state', { key: x.org.public_key, person: ANON }, { headers: { 'x-forwarded-for': '10.0.0.1' } });
  assert.equal(last.status, 429);
});

test('the server can check, record and follow choices with a secret key', async () => {
  const x = await withNotice();
  const headers = await secretKey(x);
  assert.equal((await call('/v1/check', { user: 'u', purpose: 'offers' })).status, 401);
  assert.deepEqual((await call('/v1/check', { user: 'u', purpose: 'offers' }, { headers })).data, { allowed: false, basis: 'consent', since: null });
  assert.equal((await call('/v1/check', { user: 'u', purpose: 'delivery' }, { headers })).data.allowed, true);
  assert.equal((await call('/v1/check', { user: 'u', purpose: 'nope' }, { headers })).status, 404);
  assert.equal((await call('/v1/consent', { user: 'u', decisions: { offers: true }, method: 'phone' }, { headers })).status, 201);
  assert.equal((await call('/v1/check', { user: 'u', purpose: 'offers' }, { headers })).data.allowed, true);

  const first = (await call('/v1/changes?after=0', undefined, { headers })).data;
  assert.deepEqual(first.changes[0].decisions, { offers: true });
  assert.deepEqual((await call(`/v1/changes?after=${first.next}`, undefined, { headers })).data, { changes: [], next: first.next });
  assert.match((await x.db.get('select payload from nyasi.consent_log')).payload, /"method":"server:phone"/);

  // The purpose now means something else, so the old yes no longer covers it.
  await x.db.run(`update nyasi.purposes set items = '["Phone number","Health"]' where key = 'offers'`);
  await publishNotice(x.db, x.org, x.app.baseUrl);
  assert.equal((await call('/v1/check', { user: 'u', purpose: 'offers' }, { headers })).data.allowed, false);

  await x.db.run('update nyasi.secret_keys set revoked_at = ?', now());
  assert.equal((await call('/v1/check', { user: 'u', purpose: 'offers' }, { headers })).status, 401);
});

test('an app can file a request, and a scan can be pushed', async () => {
  const x = await withNotice();
  const headers = await secretKey(x);
  assert.match((await call('/v1/requests', { user: 'u', type: 'erasure' }, { headers })).data.ref, /^R-/);
  assert.equal((await x.db.get('select status from nyasi.requests')).status, 'open');
  const r = await call('/v1/scans', forUpload(await scan('examples/chai-shop')), { headers });
  assert.equal(r.status, 201);
  assert.ok(r.data.stores > 3);
  assert.equal((await call('/v1/scans', { kind: 'other' }, { headers })).status, 400);
});

// ---------------------------------------------------------------- The SDK against the real routes
const fetchKit = async (url, init) => { const u = new URL(url); const h = routes[u.pathname.split('/')[2]][init?.method || 'GET']; return h(new Request(url, init)); };
const visit = (x, storage = memoryStorage(), send = fetchKit) => createClient({ baseUrl: 'http://kit.test', key: x.org.public_key, storage, fetch: send }).load();

test('SDK: nothing is on until the person says yes, and the answer is remembered', async () => {
  const x = await withNotice();
  const storage = memoryStorage();
  const c = await visit(x, storage);
  assert.equal(c.needsDecision(), true);
  assert.deepEqual(c.decisions(), { offers: false, analytics: false });
  const receipt = await c.decide({ offers: true, analytics: false }, { language: 'hi' });
  assert.equal(receipt.seq, 1);
  const again = await visit(x, storage);
  assert.equal(again.needsDecision(), false);
  assert.deepEqual(again.decisions(), { offers: true, analytics: false });
});

test('SDK: asks again only about what changed', async () => {
  const x = await withNotice();
  const storage = memoryStorage();
  await (await visit(x, storage)).decide({ offers: true, analytics: true });
  await x.db.run(`update nyasi.purposes set items = '["Phone number","Email"]' where key = 'offers'`);
  await publishNotice(x.db, x.org, x.app.baseUrl);
  const c = await visit(x, storage);
  assert.equal(c.needsDecision(), true);
  assert.deepEqual(c.decisions(), { offers: false, analytics: true });
});

test('SDK: a withdrawal counts at once and is sent when the connection is back', async () => {
  const x = await withNotice();
  const storage = memoryStorage();
  let online = true;
  const send = (...a) => (online ? fetchKit(...a) : Promise.reject(new TypeError('offline')));
  const c = await visit(x, storage, send);
  await c.decide({ offers: true });
  online = false;
  await assert.rejects(c.decide({ offers: false, analytics: true }));
  assert.deepEqual(c.decisions(), { offers: false, analytics: false });
  online = true;
  await visit(x, storage, send);
  const rows = (await x.db.all('select payload from nyasi.consent_log order by seq')).map((r) => JSON.parse(r.payload).decisions);
  assert.deepEqual(rows, [{ offers: true }, { offers: false }]);
});

test('SDK: signing in brings earlier choices along, signing out forgets them', async () => {
  const x = await withNotice();
  const c = await visit(x);
  await c.decide({ offers: true, analytics: false });
  await c.identify('user-1', signFor(x, 'user-1'));
  assert.equal(c.person, 'user-1');
  assert.deepEqual(c.decisions(), { offers: true, analytics: false });
  await c.decide({ offers: false });
  await c.reset();
  assert.match(c.person, /^anon_/);
  assert.equal(c.needsDecision(), true);

  const phone = await createClient({ baseUrl: 'http://kit.test', key: x.org.public_key, fetch: fetchKit }).load({ person: 'user-1', sig: signFor(x, 'user-1') });
  assert.deepEqual(phone.decisions(), { offers: false, analytics: false });
  assert.equal(phone.needsDecision(), false);
});

test('SDK: a withdrawal on one device reaches the others', async () => {
  const x = await withNotice();
  const sig = signFor(x, 'user-1');
  const storage = memoryStorage();
  const laptop = await visit(x, storage);
  await laptop.identify('user-1', sig);
  await laptop.decide({ offers: true, analytics: true });
  const phone = await visit(x);
  await phone.identify('user-1', sig);
  await phone.decide({ offers: false });

  const later = await visit(x, storage);
  assert.deepEqual(later.decisions(), { offers: false, analytics: true });
  assert.equal(later.needsDecision(), false);
  // Without an answer from the server, the last choices known here stay in use.
  const away = await visit(x, storage, (url, init) => (url.endsWith('/v1/state') ? Promise.reject(new TypeError('offline')) : fetchKit(url, init)));
  assert.deepEqual(away.decisions(), { offers: false, analytics: true });
});

test('SDK: a withdrawal still waiting to be sent is not undone by what the server remembers', async () => {
  const x = await withNotice();
  const storage = memoryStorage();
  let blocked = false;
  const send = (url, init) => (blocked && url.endsWith('/v1/consent') ? Promise.reject(new TypeError('offline')) : fetchKit(url, init));
  const c = await visit(x, storage, send);
  await c.identify('user-1', signFor(x, 'user-1'));
  await c.decide({ offers: true });
  blocked = true;
  await assert.rejects(c.decide({ offers: false }));
  assert.equal((await visit(x, storage, send)).has('offers'), false);
});

test('SDK: an old withdrawal never replaces a newer yes', async () => {
  const x = await withNotice();
  const storage = memoryStorage();
  let online = true;
  const send = (...a) => (online ? fetchKit(...a) : Promise.reject(new TypeError('offline')));
  const c = await visit(x, storage, send);
  await c.decide({ offers: true });
  online = false;
  await assert.rejects(c.decide({ offers: false }));
  online = true;
  await c.decide({ offers: true });
  await visit(x, storage, send);
  const rows = (await x.db.all('select payload from nyasi.consent_log order by seq')).map((r) => JSON.parse(r.payload).decisions.offers);
  assert.deepEqual(rows, [true, false, true]);
  assert.equal((await stateOf(x.db, x.org.id, c.person)).offers.granted, true);
});

test('SDK: on a shared device, one person’s choices never count for the next', async () => {
  const x = await withNotice();
  const storage = memoryStorage();
  const c = await visit(x, storage);
  await c.identify('user-1', signFor(x, 'user-1'));
  await c.decide({ offers: true, analytics: true });
  const down = (url, init) => (url.endsWith('/v1/state') ? Promise.reject(new TypeError('offline')) : fetchKit(url, init));
  const open = (send, as) => createClient({ baseUrl: 'http://kit.test', key: x.org.public_key, storage, fetch: send }).load(as);
  await assert.rejects(open(down, { person: 'user-2', sig: signFor(x, 'user-2') }));
  const next = await open(down, { person: 'user-2', sig: signFor(x, 'user-2') });
  assert.deepEqual(next.decisions(), { offers: false, analytics: false });
});

test('SDK: an answer given while the choices are being fetched is kept', async () => {
  const x = await withNotice();
  const sig = signFor(x, 'user-1');
  let hold = null;
  const send = async (url, init) => { const res = await fetchKit(url, init); if (hold && url.endsWith('/v1/state')) await hold; return res; };
  const storage = memoryStorage();
  await (await (await visit(x, storage)).identify('user-1', sig)).decide({ offers: true });
  const c = await visit(x, storage, send);
  let release;
  hold = new Promise((r) => { release = r; });
  await x.db.run('update nyasi.orgs set identity_round = 2 where id = ?', x.org.id);
  const refreshing = c.identify('user-1', signUser(orgKeys(x.app.masterKey, x.org.id, 2).identitySecret, 'user-1'));
  await new Promise((r) => setTimeout(r, 100));
  await c.decide({ offers: false });
  release();
  await refreshing;
  assert.equal(c.has('offers'), false);
});

test('SDK: a new signature replaces the old one, and a wrong one is refused', async () => {
  const x = await withNotice();
  const storage = memoryStorage();
  const c = await visit(x, storage);
  await c.identify('user-1', signFor(x, 'user-1'));
  await assert.rejects(c.identify('user-1', 'wrong'), /could not be confirmed/);
  await c.decide({ offers: true });
  await x.db.run('update nyasi.orgs set identity_round = 2 where id = ?', x.org.id);
  const next = await visit(x, storage);
  assert.equal(next.has('offers'), true);
  await next.identify('user-1', signUser(orgKeys(x.app.masterKey, x.org.id, 2).identitySecret, 'user-1'));
  assert.ok(await next.decide({ offers: false }));
});

test('the notice links to the choices on the company’s own site', async () => {
  const x = await withNotice();
  assert.equal((await call(`/v1/notice?key=${x.org.public_key}`)).data.links.withdraw, `http://kit.test/c/${x.org.public_key}`);
  await saveSettings(x.db, x.org, { site: 'https://shop.example/in' });
  await publishNotice(x.db, x.org, x.app.baseUrl);
  assert.equal((await call(`/v1/notice?key=${x.org.public_key}`)).data.links.withdraw, 'https://shop.example/in#nyasi-choices');
});
