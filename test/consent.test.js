import assert from 'node:assert/strict';
import { createHash, createPublicKey, verify } from 'node:crypto';
import { test } from 'node:test';
import { currentNotice, draftNotice, evidence, history, languagesReady, linkPerson, publishNotice, purgeOldConsent, purposes, recordDecision, reword, stateOf, unpublished, verifyLog } from '../lib/consent.js';
import { addMonths, now } from '../lib/util.js';
import { addOrg, addPurpose, freshApp, withNotice } from './helpers.js';

const say = ({ app, db, org }, person, decisions, extra) => recordDecision(db, app.masterKey, org, { person, identity: 'visitor', version: 1, decisions, ...extra });
const ANON = 'anon_11111111-1111-4111-8111-111111111111';

test('a notice needs purposes, data and a contact', async () => {
  const { app, db, org } = await freshApp();
  await assert.rejects(() => publishNotice(db, org, app.baseUrl), /at least one purpose/);
  await addPurpose(db, org, 'offers', { items: [] });
  await assert.rejects(() => publishNotice(db, org, app.baseUrl), /List the data/);
});

test('a published notice is fixed, and publishing the same thing twice is refused', async () => {
  const x = await withNotice();
  assert.equal((await currentNotice(x.db, x.org.id)).version, 1);
  assert.deepEqual((await currentNotice(x.db, x.org.id)).content.languages, ['en', 'hi']);
  assert.equal(await unpublished(x.db, x.org, x.app.baseUrl), false);
  await assert.rejects(() => publishNotice(x.db, x.org, x.app.baseUrl), /Nothing has changed/);
  await assert.rejects(() => x.db.run("update nyasi.notices set content = '{}'"), /cannot be changed/);
  await assert.rejects(() => x.db.run('delete from nyasi.notices'), /cannot be deleted/);
});

test('choices are logged, and the latest one counts', async () => {
  const x = await withNotice();
  await say(x, ANON, { offers: true, analytics: false });
  await say(x, ANON, { offers: false }, { method: 'preferences', language: 'hi' });
  assert.equal((await stateOf(x.db, x.org.id, ANON)).offers.granted, false);
  assert.equal((await history(x.db, x.org.id, ANON)).length, 2);
  assert.deepEqual(await verifyLog(x.db, x.app.masterKey, x.org.id), { ok: true, entries: 2, purged: 0, problem: null });
});

test('bad choices are refused', async () => {
  const x = await withNotice();
  await assert.rejects(() => say(x, ANON, {}), /at least one/);
  await assert.rejects(() => say(x, ANON, { delivery: true }), /not a consent purpose/);
  await assert.rejects(() => say(x, ANON, { __proto__: null, nope: true }), /not a consent purpose/);
  await assert.rejects(() => say(x, ANON, { offers: 'yes' }), /true or false/);
  await assert.rejects(() => say(x, ANON, { offers: true }, { version: 9 }), /does not exist/);
  await assert.rejects(() => say(x, ANON, { offers: true }, { language: 'ta' }), /not available in that language/);
});

test('the database itself refuses edits to the log', async () => {
  const x = await withNotice();
  await say(x, ANON, { offers: true });
  await assert.rejects(() => x.db.run("update nyasi.consent_log set payload = '{}'"), /append-only/);
  await assert.rejects(() => x.db.run('delete from nyasi.consent_log'), /append-only/);
  await assert.rejects(() => x.db.run("update nyasi.consent_log set person = null, payload = null, purged_at = 'x', hash = 'y'"), /append-only/);
});

test('tampering is found even when the database protection is removed', async (t) => {
  const attacks = {
    'a changed choice': ["update nyasi.consent_log set payload = replace(payload, 'true', 'false') where seq = 2", /Entry 2: its details were changed/],
    'a removed entry': ['delete from nyasi.consent_log where seq = 2', /Entry 3: an entry before this one is missing/],
    'removed newest entries': ['delete from nyasi.consent_log where seq = 3', /newest entries are missing/],
    'a forged signature': ["update nyasi.consent_log set signature = (select signature from nyasi.consent_log where seq = 1) where seq = 2", /Entry 2: its signature/],
  };
  for (const [name, [sql, problem]] of Object.entries(attacks)) {
    await t.test(name, async () => {
      const x = await withNotice();
      for (let i = 0; i < 3; i++) await say(x, ANON, { offers: true });
      await x.db.run('drop trigger consent_log_fixed on nyasi.consent_log');
      await x.db.run('drop trigger consent_log_kept on nyasi.consent_log');
      await x.db.run(sql);
      const r = await verifyLog(x.db, x.app.masterKey, x.org.id);
      assert.equal(r.ok, false);
      assert.match(r.problem, problem);
    });
  }
});

test('an export can be checked without this code', async () => {
  const x = await withNotice();
  await say(x, ANON, { offers: true });
  await say(x, 'anon_22222222-2222-4222-8222-222222222222', { offers: false });
  const file = JSON.parse(JSON.stringify(await evidence(x.db, x.app.masterKey, x.org)));
  const sha = (v) => createHash('sha256').update(v).digest('hex');
  let prev = '0'.repeat(64);
  for (const e of file.entries) {
    assert.equal(sha(e.payload), e.payload_hash);
    assert.equal(sha(`${e.seq}|${e.at}|${prev}|${e.payload_hash}`), e.hash);
    assert.ok(verify(null, Buffer.from(e.hash), createPublicKey(file.publicKey), Buffer.from(e.signature, 'base64url')));
    prev = e.hash;
  }
  assert.equal((await evidence(x.db, x.app.masterKey, x.org, ANON)).entries.length, 1);
});

test('choices made before sign-in carry over, newest first', async () => {
  const x = await withNotice();
  await say(x, 'user-1', { offers: true }, { identity: 'signed' });
  await say(x, ANON, { offers: false, analytics: true });
  await linkPerson(x.db, x.app.masterKey, x.org, ANON, 'user-1');
  const s = await stateOf(x.db, x.org.id, 'user-1');
  assert.deepEqual([s.offers.granted, s.analytics.granted], [false, true]);
  assert.equal(await linkPerson(x.db, x.app.masterKey, x.org, ANON, 'user-1'), null);
  assert.ok((await verifyLog(x.db, x.app.masterKey, x.org.id)).ok);
});

test('old records are cleared, but not while a consent is still in use', async () => {
  const x = await withNotice();
  await say(x, ANON, { offers: false });
  await say(x, 'still-on', { offers: true });
  assert.equal(await purgeOldConsent(x.db, x.org, addMonths(now(), 83)), 0);
  assert.equal(await purgeOldConsent(x.db, x.org, addMonths(now(), 85)), 1);
  const [gone, kept] = await x.db.all('select * from nyasi.consent_log order by seq');
  assert.deepEqual([gone.person, gone.payload, kept.person], [null, null, 'still-on']);
  assert.deepEqual(await verifyLog(x.db, x.app.masterKey, x.org.id), { ok: true, entries: 2, purged: 1, problem: null });
});

test('companies have separate logs', async () => {
  const x = await withNotice();
  const other = await addOrg(x.app, 'Other Co');
  await say(x, ANON, { offers: true });
  assert.deepEqual(await stateOf(x.db, other.id, ANON), {});
  await assert.rejects(() => recordDecision(x.db, x.app.masterKey, other, { person: ANON, version: 1, decisions: { offers: true } }), /Publish a notice first/);
});

test('a translation is held back once the English changes, and follows its data items', async () => {
  const x = await withNotice();
  const p = (await purposes(x.db, x.org.id)).find((q) => q.key === 'offers');
  const same = reword(p, p.words.en, ['Email', 'Phone number']);
  assert.deepEqual(same.hi.items, ['', 'फ़ोन नंबर']);
  assert.equal(same.hi.stale, undefined);
  await x.db.run('update nyasi.purposes set words = ? where id = ?', JSON.stringify(reword(p, { ...p.words.en, service: 'Something else' }, p.items)), p.id);
  assert.deepEqual(languagesReady(await purposes(x.db, x.org.id)), ['en']);
  assert.deepEqual((await draftNotice(x.db, x.org, x.app.baseUrl)).languages, ['en']);
});
