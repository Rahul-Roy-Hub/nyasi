import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createApp, getApp, setApp } from '../lib/app.js';
import { loadBackup, saveBackup } from '../lib/backup.js';
import { checkLog, recordDecision, verifyLog } from '../lib/consent.js';
import { importScan } from '../lib/map.js';
import { createRequest } from '../lib/requests.js';
import { forUpload, scan } from '../scanner/scan.js';
import { addOrg, freshApp, withNotice } from './helpers.js';

const inTemp = async (fn) => { const dir = mkdtempSync(join(tmpdir(), 'nyasi-test-')); try { await fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };
const choose = (x, person, offers) => recordDecision(x.db, x.app.masterKey, x.org, { person, identity: 'visitor', version: 1, decisions: { offers } });

test('visitors and the Supabase web API cannot read any table', async () => {
  const { db } = await freshApp();
  const tables = await db.all("select tablename as name, rowsecurity as locked from pg_catalog.pg_tables where schemaname = 'nyasi'");
  assert.equal(tables.length, 21);
  assert.deepEqual(tables.filter((t) => !t.locked), []);
  for (const role of ['anon', 'authenticated']) {
    await db.run(`set role ${role}`);
    for (const t of tables) await assert.rejects(db.all(`select * from nyasi.${t.name}`), /permission denied/);
    await db.run('reset role');
    // Even if someone opened the tables by mistake, the second lock shows no rows.
    await db.run(`grant usage on schema nyasi to ${role}`);
    await db.run(`grant select on all tables in schema nyasi to ${role}`);
    await db.run(`set role ${role}`);
    assert.deepEqual(await db.all('select * from nyasi.orgs'), []);
    await db.run('reset role');
  }
});

test('a transaction saves everything or nothing', async () => {
  const { app, db } = await freshApp();
  await assert.rejects(db.tx(async (t) => { await addOrg({ ...app, db: t }, 'Half done'); throw new Error('stop'); }), /stop/);
  assert.equal((await db.get('select count(*) as n from nyasi.orgs')).n, 1);
});

test('choices sent at the same moment each get their own place in the log', async () => {
  const x = await withNotice();
  await Promise.all(Array.from({ length: 12 }, (_, i) => choose(x, `user-${i}`, i % 2 === 0)));
  assert.deepEqual(await verifyLog(x.db, x.app.masterKey, x.org.id), { ok: true, entries: 12, purged: 0, problem: null });
});

test('the quick check of the log finds what the full check finds', async (t) => {
  const attacks = {
    nothing: 'select 1', 'a changed choice': "update nyasi.consent_log set payload = replace(payload, 'true', 'false') where seq = 1",
    'a cleared choice': 'update nyasi.consent_log set payload = null where seq = 1', 'a removed entry': 'delete from nyasi.consent_log where seq = 2',
    'a removed last entry': 'delete from nyasi.consent_log where seq = 3', 'a new time': "update nyasi.consent_log set at = '2020' where seq = 2",
    'a forged last signature': 'update nyasi.consent_log set signature = (select signature from nyasi.consent_log where seq = 1) where seq = 3',
    'an emptied log': 'delete from nyasi.consent_log',
  };
  for (const [name, sql] of Object.entries(attacks)) {
    await t.test(name, async () => {
      const x = await withNotice();
      for (const person of ['a', 'b', 'c']) await choose(x, person, true);
      for (const trigger of ['consent_log_fixed', 'consent_log_kept']) await x.db.run(`drop trigger ${trigger} on nyasi.consent_log`);
      await x.db.run(sql);
      const quick = await checkLog(x.db, x.app.masterKey, x.org.id);
      assert.equal(quick.ok, name === 'nothing');
      assert.deepEqual(quick, await verifyLog(x.db, x.app.masterKey, x.org.id));
    });
  }
});

test('odd characters and numbers do not crash the database', async () => {
  const x = await withNotice();
  await createRequest(x.db, x.org, { type: 'grievance', email: 'a@b.example', details: 'zero \0 and half an emoji \ud83d' }, { baseUrl: 'http://kit.test' });
  assert.match((await x.db.get('select details from nyasi.requests')).details, /^zero {2}and half/);
  for (const version of [1.5, 1e300, '1; drop table', {}, null, 9e15]) await assert.rejects(recordDecision(x.db, x.app.masterKey, x.org, { person: 'a', version, decisions: { offers: true } }), /does not exist/);
  await importScan(x.db, x.org, { kind: 'nyasi-scan', project: 'p', vendors: [{ name: 'A' }, { name: 'A' }], tables: [{ name: 't\ud83d\0', line: 1.5 }, { name: 't\ud83d\0' }], findings: [{ check: 'public-files', file: 'f', line: 1e300 }] });
  assert.equal((await x.db.get('select line from nyasi.findings')).line, 1);
});

test('a backup brings everything back, and only with the right master key', () => inTemp(async (dir) => {
  const x = await withNotice({ masterKey: 'k'.repeat(40) });
  await importScan(x.db, x.org, forUpload(await scan('examples/chai-shop')));
  await createRequest(x.db, x.org, { type: 'erasure', email: 'a@b.example' }, { baseUrl: 'http://kit.test' });
  await choose(x, 'नाम', true);
  const file = join(dir, 'one.gz');
  const rows = await saveBackup(x.db, file);
  await assert.rejects(saveBackup(x.db, file), /EEXIST/);
  await assert.rejects(loadBackup(x.db, file), /already has companies/);

  const open = (masterKey) => createApp({ dataDir: ':memory:', masterKey });
  await assert.rejects(loadBackup(open('z'.repeat(40)).db, file), /needs the master key/);
  const back = open('k'.repeat(40));
  assert.equal(await loadBackup(back.db, file), rows);
  const dump = async (db) => {
    const out = {};
    for (const { name } of await db.all("select tablename as name from pg_catalog.pg_tables where schemaname = 'nyasi' order by 1")) out[name] = await db.all(`select * from nyasi.${name} t order by t::text`);
    return out;
  };
  assert.deepEqual(await dump(back.db), await dump(x.db));
  assert.equal((await verifyLog(back.db, back.masterKey, x.org.id)).ok, true);
  await choose({ ...x, app: back, db: back.db }, 'later', false);
  await createRequest(back.db, x.org, { type: 'access', email: 'a@b.example' }, { baseUrl: 'http://kit.test' });
}));

test('data on this computer survives a restart, and a wrong key or a second copy is refused', () => inTemp(async (dir) => {
  const first = createApp({ dataDir: dir });
  await addOrg(first, 'Kept');
  await first.db.close();
  const second = createApp({ dataDir: dir });
  assert.equal((await second.db.get('select name from nyasi.orgs')).name, 'Kept');
  await second.db.close();
  const wrong = createApp({ dataDir: dir, masterKey: 'w'.repeat(40) });
  await assert.rejects(wrong.db.get('select 1'), /different master key/);
  await wrong.db.close();
}));

test('the demo never opens the real database', async () => {
  const before = { ...process.env };
  try {
    await inTemp(async (dir) => {
      // Nothing listens on this address, so using it would fail.
      Object.assign(process.env, { NYASI_DEMO: 'true', DATABASE_URL: 'postgresql://postgres@127.0.0.1:9/postgres', DATA_DIR: dir });
      setApp(undefined);
      const app = getApp();
      assert.equal((await app.db.get('select count(*) as n from nyasi.orgs')).n, 0);
      await app.db.close();
      delete process.env.NYASI_DEMO;
      setApp(undefined);
      await assert.rejects(getApp().db.get('select 1'), /ECONNREFUSED|connect/);
    });
  } finally { process.env = before; setApp(undefined); }
});
