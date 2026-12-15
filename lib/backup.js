// A backup is one compressed text file: a first line about the backup, then one line per row.
// It is read as the database stood at one moment, so with Supabase Nyasi can keep running.

import { createReadStream, createWriteStream } from 'node:fs';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { createGunzip, createGzip } from 'node:zlib';
import { migrations } from './db.js';

// Each table after the ones it refers to.
const TABLES = ['orgs', 'users', 'secret_keys', 'scans', 'stores', 'fields', 'vendors', 'findings', 'purposes', 'notices', 'consent_log', 'consent_state',
  'requests', 'request_steps', 'breaches', 'breach_log', 'declarations', 'reports', 'outbox', 'audit'];
const KIND = 'nyasi-backup';
const AT_ONCE = 1000;

/** Saves everything to a new file. Returns how many rows went in. */
export async function saveBackup(outer, file) {
  let rows = 0;
  await outer.still(async (db) => {
    const there = (await db.all("select tablename as name from pg_catalog.pg_tables where schemaname = 'nyasi' and tablename <> 'about'")).map((t) => t.name);
    const missed = there.filter((t) => !TABLES.includes(t));
    if (missed.length) throw new Error(`The backup does not know these tables: ${missed.join(', ')}. Add them to lib/backup.js.`);
    async function* lines() {
      const { value: key } = await db.get("select value from nyasi.about where name = 'master key'");
      yield `${JSON.stringify({ kind: KIND, at: new Date().toISOString(), tables: migrations(), key })}\n`;
      for (const table of TABLES) {
        await db.run(`declare rows no scroll cursor for select * from nyasi.${table}`);
        for (let part; (part = await db.all(`fetch ${AT_ONCE} from rows`)).length;) {
          rows += part.length;
          yield part.map((row) => `${JSON.stringify([table, row])}\n`).join('');
        }
        await db.run('close rows');
      }
    }
    // "wx" refuses to write over a file that is already there.
    await pipeline(Readable.from(lines()), createGzip(), createWriteStream(file, { flags: 'wx', mode: 0o600 }));
  });
  return rows;
}

/** Puts a backup into an empty database. All of it, or nothing. */
export async function loadBackup(outer, file) {
  let rows = 0;
  await outer.tx(async (db) => {
    if (await db.get('select 1 as x from nyasi.orgs limit 1')) throw new Error('This database already has companies in it. Restore into an empty one.');
    let head;
    let batch = [];
    let table;
    const put = async () => { await db.insert(table, batch); rows += batch.length; batch = []; };
    for await (const line of createInterface({ input: createReadStream(file).pipe(createGunzip()), crlfDelay: Infinity })) {
      const item = JSON.parse(line);
      if (!head) {
        head = item;
        if (head.kind !== KIND) throw new Error('This is not a Nyasi backup.');
        const newer = head.tables.filter((t) => !migrations().includes(t));
        if (newer.length) throw new Error('This backup comes from a newer version of Nyasi. Update Nyasi first.');
        const { value } = await db.get("select value from nyasi.about where name = 'master key'");
        if (value !== head.key) throw new Error('This backup needs the master key it was made with. Put that master.key in the data folder, or set NYASI_MASTER_KEY.');
        continue;
      }
      if (!TABLES.includes(item[0])) throw new Error(`This backup has an unknown table: ${item[0]}`);
      if (item[0] !== table || batch.length >= AT_ONCE) { if (batch.length) await put(); [table] = item; }
      batch.push(item[1]);
    }
    if (batch.length) await put();
    // Numbered rows carry on from where the backup stopped.
    for (const [t, column] of [['fields', 'added'], ['purposes', 'added'], ['outbox', 'added'], ['breach_log', 'id'], ['audit', 'id']]) {
      await db.get(`select setval(pg_get_serial_sequence('nyasi.${t}', '${column}'), (select coalesce(max(${column}), 0) + 1 from nyasi.${t}), false)`);
    }
  });
  return rows;
}
