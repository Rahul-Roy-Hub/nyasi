// Saves everything in the database to one file, or puts such a file back.
//
//   npm run backup                          saves data/backups/nyasi-2026-12-16.gz
//   npm run backup -- D:\safe\nyasi.gz      saves wherever you say
//   npm run restore -- D:\safe\nyasi.gz     fills an empty database from a backup

import { existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { getApp } from '../lib/app.js';
import { loadBackup, saveBackup } from '../lib/backup.js';
import { isoDay, now, plural } from '../lib/util.js';

for (const file of ['.env.local', '.env']) if (existsSync(file)) process.loadEnvFile(file);
const { env } = process;
const dataDir = env.DATA_DIR || 'data';
const restore = process.argv[2] === '--restore';
const given = process.argv[restore ? 3 : 2];
const stop = (message) => { console.error(message); process.exit(1); };

if (!env.DATABASE_URL && !restore && !existsSync(join(dataDir, 'postgres'))) stop(`There is no database in ${resolve(dataDir)}, and DATABASE_URL is not set.`);
if (restore && !given) stop('Say which backup to restore: npm run restore -- D:\\safe\\nyasi.gz');
const file = resolve(given || join(dataDir, 'backups', `nyasi-${isoDay(now())}.gz`));
if (restore && !existsSync(file)) stop(`${file} does not exist.`);
if (!restore && existsSync(file)) stop(`${file} already exists. Move it or choose another name.`);

const { db } = getApp();
try {
  if (restore) console.log(`Restored ${plural(await loadBackup(db, file), 'row')} from ${file}`);
  else {
    mkdirSync(dirname(file), { recursive: true });
    console.log(`Saved ${plural(await saveBackup(db, file), 'row')} to ${file}`);
    if (!env.NYASI_MASTER_KEY) console.log(`Also keep a copy of ${resolve(dataDir, 'master.key')}, in a different place. Without it, the backup cannot be restored.`);
  }
} catch (err) { stop(err.message); } finally { await db.close(); }
