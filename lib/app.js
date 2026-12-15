// The running app: database, keys, mail queue and rate limits. One per process.

import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { hkdfSync, randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { Refused, purgeOldConsent } from './consent.js';
import { openDb } from './db.js';
import { flush, trimOutbox } from './mail.js';
import { purgeOldRequests } from './requests.js';

function loadMasterKey(dataDir, given) {
  if (given) {
    if (given.length < 32) throw new Error('NYASI_MASTER_KEY must be at least 32 characters.');
    return Buffer.from(given);
  }
  if (dataDir === ':memory:') return randomBytes(32);
  const path = join(/* turbopackIgnore: true */ dataDir, 'master.key');
  if (!existsSync(path)) {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(path, randomBytes(32).toString('base64url'), { mode: 0o600 });
    try { chmodSync(path, 0o600); } catch { /* Windows keeps its own permissions */ }
  }
  return Buffer.from(readFileSync(path, 'utf8').trim());
}

// The database and the master key are kept in different places, so check that they belong
// together. With the wrong key, every consent record would look forged.
const keyCheck = (masterKey) => async (db) => {
  const mine = Buffer.from(hkdfSync('sha256', masterKey, '', 'which-key', 32)).toString('hex');
  const { value } = await db.get("insert into nyasi.about (name, value) values ('master key', ?) on conflict (name) do update set name = excluded.name returning value", mine);
  if (value !== mine) throw new Error('This database was started with a different master key. Put the right master.key in the data folder, or set NYASI_MASTER_KEY.');
};

// Counts per key in a fixed window. In memory, so it resets on restart.
function limiter() {
  const hits = new Map();
  return (key, max, windowMs) => {
    const time = Date.now();
    if (hits.size > 50_000) for (const [k, v] of hits) if (v.until < time) hits.delete(k);
    const h = hits.get(key);
    if (!h || h.until < time) { hits.set(key, { n: 1, until: time + windowMs }); return; }
    if (++h.n > max) throw new Refused('Too many attempts. Wait a few minutes and try again.', 429);
  };
}

export function createApp({ dataDir = 'data', databaseUrl, databasePassword, baseUrl = 'http://localhost:4100', masterKey, smtpUrl, mailFrom, smtpPlain = false, allowSignup = true, trustProxy = false, demo = false } = {}) {
  const key = loadMasterKey(dataDir, masterKey);
  const app = {
    baseUrl: baseUrl.replace(/\/$/, ''), secure: baseUrl.startsWith('https:'), masterKey: key,
    db: openDb({ url: databaseUrl, password: databasePassword, dataDir, onOpen: keyCheck(key) }), limit: limiter(), smtpUrl, mailFrom, smtpPlain, allowSignup, trustProxy, demo,
  };
  let sending = Promise.resolve();
  app.sendMail = (retry) => { sending = sending.then(() => flush(app.db, app, retry)).catch((e) => console.error('Mail:', e.message)); return sending; };
  app.housekeeping = async () => {
    for (const org of await app.db.all('select * from nyasi.orgs')) { await purgeOldConsent(app.db, org); await purgeOldRequests(app.db, org); }
    await trimOutbox(app.db);
  };
  return app;
}

const SLOT = Symbol.for('nyasi.app');
export const setApp = (app) => { globalThis[SLOT] = app; };
export function getApp() {
  const { env } = process;
  const demo = env.NYASI_DEMO === 'true';
  return (globalThis[SLOT] ??= createApp({
    // Anyone may look around the demo, so it never opens the real database.
    databaseUrl: demo ? undefined : env.DATABASE_URL, databasePassword: env.DATABASE_PASSWORD,
    dataDir: env.DATA_DIR || 'data', baseUrl: env.BASE_URL || `http://localhost:${env.PORT || 4100}`, masterKey: env.NYASI_MASTER_KEY,
    smtpUrl: env.SMTP_URL, mailFrom: env.MAIL_FROM || 'privacy@localhost', allowSignup: env.ALLOW_SIGNUP !== 'false', trustProxy: env.TRUST_PROXY === 'true', demo,
  }));
}
export const ipOf = (app, headers) => (headers.get('x-forwarded-for') || '').split(',').at(app.trustProxy ? -1 : 0).trim() || 'unknown';
