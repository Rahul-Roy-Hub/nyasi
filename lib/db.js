// The database, which is Postgres. With DATABASE_URL set it is your Supabase project.
// Without it, a small Postgres runs inside Nyasi and keeps its files in the data folder.
// The demo and the tests use that one, so they need no account and no internet.
//
// Both are set up from the same files, in supabase/migrations.

import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const folder = () => join(/* turbopackIgnore: true */ process.cwd(), 'supabase');
export const migrations = () => readdirSync(join(folder(), 'migrations')).filter((f) => f.endsWith('.sql')).sort();

// ---------------------------------------------------------------- The two kinds of database
async function supabase({ url, password, max = 5 }) {
  const { default: { Pool, types } } = await import('pg');
  const u = new URL(url);
  const here = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
  const pool = new Pool({
    host: u.hostname, port: Number(u.port) || 5432, database: decodeURIComponent(u.pathname.slice(1)) || 'postgres',
    user: decodeURIComponent(u.username), password: password || decodeURIComponent(u.password),
    max, connectionTimeoutMillis: 15_000, idleTimeoutMillis: 60_000,
    // Supabase signs its own certificates. Checking them proves this really is Supabase.
    ssl: here ? false : { ca: readFileSync(join(folder(), 'supabase-ca.crt')), servername: u.hostname },
    types: { getTypeParser: (type, format) => (type === types.builtins.INT8 ? Number : types.getTypeParser(type, format)) },
  });
  // A connection that drops while idle is replaced on next use. Without this it would stop the server.
  pool.on('error', (err) => console.error('Database:', err.message));
  const ask = (on) => async (text, values) => { const r = await on.query(text, values); return { rows: r.rows, changes: r.rowCount }; };
  return {
    query: ask(pool),
    async tx(fn, mode = '') {
      const client = await pool.connect();
      let broken;
      try {
        await client.query(`begin ${mode}`);
        const result = await fn(ask(client));
        await client.query('commit');
        return result;
      } catch (err) {
        await client.query('rollback').catch((e) => { broken = e; });
        throw err;
      } finally { client.release(broken); }
    },
    close: () => pool.end(),
  };
}

async function builtIn({ dataDir }) {
  const { PGlite } = await import('@electric-sql/pglite');
  const { path, leave } = dataDir === ':memory:' ? { leave() {} } : claim(dataDir);
  const pg = await PGlite.create({ dataDir: path, parsers: { 20: Number } });
  // Supabase has these two. They are made here so the same files run on both.
  await pg.exec(`do $$ begin create role anon; create role authenticated; exception when duplicate_object then null; end $$;
    create schema if not exists nyasi_local; create table if not exists nyasi_local.done (file text primary key);`);
  const done = new Set((await pg.query('select file from nyasi_local.done')).rows.map((r) => r.file));
  for (const file of migrations().filter((f) => !done.has(f))) {
    await pg.transaction(async (t) => {
      await t.exec(readFileSync(join(folder(), 'migrations', file), 'utf8'));
      await t.query('insert into nyasi_local.done values ($1)', [file]);
    });
  }
  const ask = (on) => async (text, values) => { const r = await on.query(text, values); return { rows: r.rows, changes: r.affectedRows ?? 0 }; };
  return { query: ask(pg), tx: (fn) => pg.transaction((t) => fn(ask(t))), async close() { await pg.close(); leave(); } };
}

// Two programs writing to the same files would damage them, so the one using them leaves its number.
function claim(dataDir) {
  const path = join(/* turbopackIgnore: true */ dataDir, 'postgres');
  const note = join(/* turbopackIgnore: true */ dataDir, 'in-use');
  mkdirSync(dataDir, { recursive: true });
  const pid = existsSync(note) ? Number(readFileSync(note, 'utf8')) : 0;
  if (pid && pid !== process.pid) {
    let running = true;
    try { process.kill(pid, 0); } catch (err) { running = err.code === 'EPERM'; }
    if (running) throw new Error(`Nyasi is already running with the data in ${dataDir}. Stop it first. If it is not running, empty the file ${note}.`);
  }
  writeFileSync(note, String(process.pid));
  return { path, leave: () => writeFileSync(note, '') };
}

// ---------------------------------------------------------------- One way to use both
const seen = new Map();
/** Queries are written with ? for each value. Postgres wants $1, $2 and so on. */
const numbered = (sql) => {
  if (!seen.has(sql)) { let n = 0; seen.set(sql, sql.replace(/\?/g, () => `$${++n}`)); }
  return seen.get(sql);
};
// Postgres text cannot hold the character with code zero.
const clean = (v) => (typeof v === 'string' ? v.replaceAll('\0', '') : v ?? null);
const asJson = (rows) => JSON.stringify(rows, (_, v) => (typeof v === 'string' ? clean(v).toWellFormed() : v));

function handle(query, more) {
  const ask = (sql, values) => query(numbered(sql), values.map(clean));
  const db = {
    get: async (sql, ...values) => (await ask(sql, values)).rows[0],
    all: async (sql, ...values) => (await ask(sql, values)).rows,
    /** Returns how many rows changed. */
    run: async (sql, ...values) => (await ask(sql, values)).changes,
    /** Adds many rows in one trip. Every row has the same columns. */
    async insert(table, rows, conflict = '') {
      if (!rows.length) return 0;
      const columns = Object.keys(rows[0]).join(', ');
      return db.run(`insert into nyasi.${table} (${columns}) select ${columns} from json_populate_recordset(null::nyasi.${table}, ?) ${conflict}`, asJson(rows));
    },
    /** Changes many rows in one trip. Every row has an id and the same columns. */
    async update(table, rows) {
      if (!rows.length) return 0;
      const columns = Object.keys(rows[0]).filter((c) => c !== 'id').map((c) => `${c} = r.${c}`).join(', ');
      return db.run(`update nyasi.${table} t set ${columns} from json_populate_recordset(null::nyasi.${table}, ?) r where r.id = t.id`, asJson(rows));
    },
  };
  return Object.assign(db, more(db));
}

/** Inside a transaction, queries wait their turn and nested transactions join the outer one. */
async function within(query, fn) {
  let last = Promise.resolve();
  const inTurn = (...a) => { const mine = last.then(() => query(...a)); last = mine.catch(() => {}); return mine; };
  const db = handle(inTurn, (self) => ({ tx: (f) => f(self), still: (f) => f(self) }));
  try { return await fn(db); } finally { await last; }
}

/** Opens on first use, so a database that is briefly out of reach does not stop the server. */
export function openDb({ url, password, dataDir = 'data', max, onOpen }) {
  let opening;
  const open = () => (opening ??= (async () => {
    const base = await (url ? supabase({ url, password, max }) : builtIn({ dataDir }));
    try { await onOpen?.(handle(base.query, () => ({}))); } catch (err) {
      await base.close();
      throw err.code === '42P01' ? new Error('Nyasi’s tables are not in this database yet. Run "npx supabase db push" to create them.') : err;
    }
    return base;
  })().catch((err) => { opening = null; throw err; }));
  return handle(async (...a) => (await open()).query(...a), () => ({
    /** Everything inside succeeds together or not at all. Use the db passed in, not the outer one. */
    tx: async (fn) => (await open()).tx((query) => within(query, fn)),
    /** For reading several things as they stood at one moment. */
    still: async (fn) => (await open()).tx((query) => within(query, fn), 'isolation level repeatable read read only'),
    async close() { const base = await opening?.catch(() => null); opening = null; await base?.close(); },
  }));
}

/** Makes others wait until this transaction ends, so two changes to one company never mix. */
export const lockOrg = (db, id) => db.get('select * from nyasi.orgs where id = ? for no key update', id);

/** A whole number from outside, or 0. The database refuses anything else. */
export const whole = (v) => (Number.isSafeInteger(Number(v)) ? Number(v) : 0);

// ---------------------------------------------------------------- Company settings and activity
export const settingsOf = (org) => ({
  site: '', contactName: '', contactEmail: '', contactPhone: '', findBy: 'the email address on your account',
  replyDays: 30, consentYears: 7, origins: [], children: 'unsure', significant: false,
  boardUrl: 'https://dpbi.gov.in', portalLinked: false, withdrawalsHandled: false, website: null, ownWebsite: null, ...JSON.parse(org.settings),
});
export async function saveSettings(db, org, changes) {
  const next = JSON.stringify({ ...JSON.parse(org.settings), ...changes });
  await db.run('update nyasi.orgs set settings = ? where id = ?', next, org.id);
  org.settings = next;
}
export const record = (db, orgId, actor, action) =>
  db.run('insert into nyasi.audit (org_id, at, actor, action) values (?, ?, ?, ?)', orgId, new Date().toISOString(), actor, action);
