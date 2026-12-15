'use server';

import { MIN_RETENTION_MONTHS } from '../../../law/requirements.js';
import { action } from '../../../lib/act.js';
import { Refused } from '../../../lib/consent.js';
import { record } from '../../../lib/db.js';
import { BY_HAND, importScan } from '../../../lib/map.js';
import { newId, now, plural } from '../../../lib/util.js';
import { CATEGORIES, classify } from '../../../scanner/classify.js';

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const months = (v) => {
  if (!clip(v, 10)) return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n < MIN_RETENTION_MONTHS || n > 1200) throw new Refused(`Keep data for at least ${MIN_RETENTION_MONTHS} months. Rule 8(3) asks for one year.`);
  return n;
};
const lines = (v) => [...new Set(String(v ?? '').split(/[\n,]/).map((x) => clip(x, 100)).filter(Boolean))].slice(0, 100);
const addFields = (db, storeId, labels) => db.insert('fields', labels.map((label) => {
  const category = classify(label)?.category || 'contact';
  return { id: newId('fd'), store_id: storeId, name: label, label, category, high: CATEGORIES[category].high ? 1 : 0, confidence: 'high', status: 'confirmed' };
}), "on conflict (store_id, name) do update set status = 'confirmed'");
const storeOf = async (db, org, id) => {
  const store = await db.get('select * from nyasi.stores where id = ? and org_id = ?', clip(id, 60), org.id);
  if (!store) throw new Refused('That store is no longer in the map.', 404);
  return store;
};

export const uploadScan = action(async ({ db, org, actor }, { file }) => {
  if (!file?.size) throw new Refused('Choose the nyasi-scan.json file first.');
  if (file.size > 10_000_000) throw new Refused('This file is larger than 10 MB, which is more than a scan should be.');
  let scan;
  try { scan = JSON.parse(await file.text()); } catch { throw new Refused('This file is not valid JSON. Choose nyasi-scan.json.'); }
  const n = await importScan(db, org, scan);
  await record(db, org.id, actor, 'Imported a scan');
  return { ok: `Scan added. ${plural(n.stores, 'new store')}, ${plural(n.fields, 'new field')}${n.fixed ? `, ${plural(n.fixed, 'problem')} fixed since last time` : ''}.` };
});

export const confirmAll = action(async ({ db, org, actor }) => {
  await db.run("update nyasi.fields set status = 'confirmed' where status = 'suggested' and store_id in (select id from nyasi.stores where org_id = ?)", org.id);
  await db.run("update nyasi.vendors set status = 'confirmed' where status = 'suggested' and org_id = ?", org.id);
  await record(db, org.id, actor, 'Confirmed every suggestion in the data map');
});

export const saveStore = action(async ({ db, org, actor }, input, form) => {
  const store = await storeOf(db, org, input.id);
  const keep = new Set(form.getAll('field'));
  const retention = months(input.months);
  await db.run("update nyasi.fields set status = case when id in (select json_array_elements_text(?::json)) then 'confirmed' else 'dismissed' end where store_id = ?", JSON.stringify([...keep]), store.id);
  await addFields(db, store.id, lines(input.more));
  await db.run('update nyasi.stores set retention_months = ?, retention_reason = ?, person_key = ? where id = ?', retention, clip(input.reason, 300) || null, clip(input.key, 100) || null, store.id);
  await record(db, org.id, actor, `Updated ${store.name} in the data map`);
  return { ok: 'Saved.' };
});

export const addStore = action(async ({ db, org, actor }, input) => {
  const name = clip(input.name, 100);
  const labels = lines(input.data);
  if (!name || !labels.length) throw new Refused('Enter a name and at least one kind of data.');
  if (await db.get('select 1 as x from nyasi.stores where org_id = ? and name = ?', org.id, name)) throw new Refused('A store with this name is already in the map.');
  const id = newId('st');
  await db.run('insert into nyasi.stores (id, org_id, name, source, format, person_key, retention_months) values (?, ?, ?, ?, ?, ?, ?)', id, org.id, name, BY_HAND, BY_HAND, clip(input.key, 100) || null, months(input.months));
  await addFields(db, id, labels);
  await record(db, org.id, actor, `Added ${name} to the data map`);
  return { ok: `${name} is in the map.` };
});

export const removeStore = action(async ({ db, org, actor }, input) => {
  const store = await storeOf(db, org, input.id);
  if (store.format !== BY_HAND) throw new Refused('This store came from a scan. It leaves the map when it leaves your schema.');
  await db.run('delete from nyasi.stores where id = ?', store.id);
  await record(db, org.id, actor, `Removed ${store.name} from the data map`);
});

export const settleFinding = action(async ({ db, org, actor }, input) => {
  const note = clip(input.note, 300);
  if (input.status === 'accepted' && !note) throw new Refused('Say how it is handled, so the next person knows.');
  if (!['open', 'accepted'].includes(input.status)) throw new Refused('Unknown status.');
  const f = await db.get('select * from nyasi.findings where id = ? and org_id = ?', clip(input.id, 60), org.id);
  if (!f) throw new Refused('That problem is no longer listed.', 404);
  await db.run('update nyasi.findings set status = ?, note = ?, updated_at = ? where id = ?', input.status, note || null, now(), f.id);
  await record(db, org.id, actor, `${input.status === 'open' ? 'Reopened' : 'Marked as handled'}: ${f.file}:${f.line}`);
});
