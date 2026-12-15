// The data map: which stores hold personal data, which vendors receive it, and the
// problems the scanner found. Scans are merged so your own edits survive a rescan, and
// each project is compared only with its own last scan, so a company can scan every repo.

import { newId, now } from './util.js';
import { Refused } from './consent.js';
import { lockOrg, whole } from './db.js';
import { CATEGORIES } from '../scanner/classify.js';
import { CHECKS } from '../scanner/checks.js';

const text = (v, max = 200) => String(v ?? '').slice(0, max);
export const BY_HAND = 'Added by hand';

export async function importScan(outer, org, scan) {
  if (scan?.kind !== 'nyasi-scan' || !Array.isArray(scan.tables) || !Array.isArray(scan.vendors) || !Array.isArray(scan.findings)) {
    throw new Refused('This is not a scan file. Choose the nyasi-scan.json that the scanner saved.');
  }
  // Every list in the file holds objects. Anything else means it was cut short or edited.
  const lists = [scan.tables, scan.vendors, scan.findings, ...scan.tables.map((t) => t?.fields ?? []), ...scan.vendors.map((v) => v?.seen ?? [])];
  if (!lists.every((list) => Array.isArray(list) && list.every((x) => x && typeof x === 'object'))) throw new Refused('This scan file is damaged. Run the scan again and choose the new nyasi-scan.json.');
  if (scan.tables.length > 2000 || scan.findings.length > 20000) throw new Refused('This scan is too large to import.');
  return outer.tx(async (db) => {
    await lockOrg(db, org.id);
    const at = now();
    const project = text(scan.project, 100);
    const known = new Map((await db.all('select id, name, project from nyasi.stores where org_id = ?', org.id)).map((s) => [s.name, s]));
    const columns = await db.all('select f.id, f.store_id, f.name from nyasi.fields f join nyasi.stores s on s.id = f.store_id where s.org_id = ? and f.source is not null', org.id);
    const open = await db.all("select * from nyasi.findings where org_id = ? and project = ? and status <> 'fixed'", org.id, project);

    const added = new Map();
    const moved = new Map();
    const fields = [];
    const current = new Map();
    for (const t of scan.tables) {
      const name = text(t.name);
      const source = `${text(t.file)}:${whole(t.line) || 1}`;
      const store = known.get(name) || added.get(name);
      // A table two projects share belongs to the one that was scanned first.
      const mine = !store || store.project === project;
      const id = store?.id || newId('st');
      if (!store) added.set(name, { id, org_id: org.id, name, source, project, format: text(t.format, 40), person_key: t.key ? text(t.key) : null });
      else if (mine) moved.set(id, { id, source, format: text(t.format, 40) });
      if (mine && !current.has(id)) current.set(id, new Set());
      for (const f of t.fields ?? []) {
        if (!Object.hasOwn(CATEGORIES, f.category)) continue;
        current.get(id)?.add(text(f.name));
        fields.push({ id: newId('fd'), store_id: id, name: text(f.name), label: text(f.label), category: f.category, high: f.high ? 1 : 0, confidence: text(f.confidence, 10), source: `${text(f.file)}:${whole(f.line) || 1}` });
      }
    }
    await db.insert('stores', [...added.values()]);
    await db.update('stores', [...moved.values()]);
    // Columns that came from a scan and are gone from the schema leave the map too.
    await remove(db, 'fields', columns.filter((f) => current.has(f.store_id) && !current.get(f.store_id).has(f.name)));
    const counts = { stores: added.size, fields: await db.insert('fields', fields, 'on conflict (store_id, name) do nothing'), fixed: 0 };
    const seen = new Set(scan.tables.map((t) => text(t.name)));
    await remove(db, 'stores', [...known.values()].filter((s) => s.project === project && !seen.has(s.name)));

    const vendorRows = new Map(scan.vendors.map((v) => [text(v.name), {
      id: newId('vn'), org_id: org.id, name: text(v.name), purpose: text(v.purpose), home: text(v.home, 60),
      seen: (v.seen ?? []).slice(0, 5).map((s) => `${text(s.file)}:${whole(s.line) || 1}`).join(', '),
    }]));
    await db.insert('vendors', [...vendorRows.values()], 'on conflict (org_id, name) do update set seen = excluded.seen');

    // A problem that is no longer reported has been fixed. Line numbers move, so a
    // finding is matched on the same line first, then anywhere in the same file.
    const id = (check, f) => `${check}|${f.file}|${f.evidence || ''}`;
    const take = (test) => { const i = open.findIndex(test); return i < 0 ? null : open.splice(i, 1)[0]; };
    const still = [];
    const fresh = [];
    for (const raw of scan.findings) {
      if (!Object.hasOwn(CHECKS, raw.check)) continue;
      const f = { file: text(raw.file), line: whole(raw.line) || 1, evidence: raw.evidence ? text(raw.evidence) : null };
      const key = id(raw.check, f);
      const match = take((o) => id(o.check_id, o) === key && o.line === f.line) || take((o) => id(o.check_id, o) === key);
      if (match) still.push({ id: match.id, line: f.line, updated_at: at });
      else fresh.push({ id: newId('fn'), org_id: org.id, project, check_id: raw.check, severity: CHECKS[raw.check].severity, ...f, updated_at: at });
    }
    await db.update('findings', still);
    await db.insert('findings', fresh);
    counts.fixed = await db.update('findings', open.map((f) => ({ id: f.id, status: 'fixed', updated_at: at })));

    await db.insert('scans', [{ id: newId('sc'), org_id: org.id, at, project, summary: JSON.stringify({ ...counts, files: whole(scan.summary?.files) }) }]);
    return counts;
  });
}
const remove = (db, table, rows) => rows.length && db.run(`delete from nyasi.${table} where id in (select json_array_elements_text(?::json))`, JSON.stringify(rows.map((r) => r.id)));

export async function stores(db, orgId) {
  const [list, fields] = await Promise.all([
    db.all('select * from nyasi.stores where org_id = ? order by name', orgId),
    db.all("select f.* from nyasi.fields f join nyasi.stores s on s.id = f.store_id where s.org_id = ? order by f.status = 'dismissed', f.category = 'link', f.added", orgId),
  ]);
  const byStore = Map.groupBy(fields, (f) => f.store_id);
  return list.map((s) => ({ ...s, fields: byStore.get(s.id) || [] }));
}
export const liveStores = async (db, orgId) => (await stores(db, orgId))
  .map((s) => ({ ...s, fields: s.fields.filter((f) => f.status !== 'dismissed') }))
  .filter((s) => s.fields.length);
export const vendors = (db, orgId, all = false) => db.all(`select * from nyasi.vendors where org_id = ? ${all ? '' : "and status <> 'dismissed'"} order by status = 'dismissed', name`, orgId);
export const openFindings = (db, orgId) => db.all("select * from nyasi.findings where org_id = ? and status = 'open' order by severity, file, line", orgId);

/** The kinds of data actually held, in plain labels, for use in notices and replies. */
export const labelsHeld = async (db, orgId) => (await db.all(`select distinct f.label from nyasi.fields f join nyasi.stores s on s.id = f.store_id
  where s.org_id = ? and f.status <> 'dismissed' and f.category <> 'link' order by f.label`, orgId)).map((r) => r.label);

const ident = (n) => (/^[a-z_][a-z0-9_]*$/.test(n) ? n : `"${n.replace(/"/g, '""')}"`);
const NOT_SQL = new Set(['Mongoose', BY_HAND]);

/** A starting-point query for looking up or deleting one person's rows. */
export function suggestSql(store, use) {
  if (NOT_SQL.has(store.format) || !store.person_key) return null;
  const param = /^_?id$/i.test(store.person_key) ? 'person_id' : store.person_key.replace(/\W/g, '_').toLowerCase();
  const where = `WHERE ${ident(store.person_key)} = :${param};`;
  if (use === 'erase') return `DELETE FROM ${ident(store.name)} ${where}`;
  // Login secrets are never part of what a person is sent.
  const cols = store.fields.filter((f) => f.category !== 'link' && f.category !== 'credentials').map((f) => ident(f.name));
  return cols.length ? `SELECT ${cols.join(', ')} FROM ${ident(store.name)} ${where}` : null;
}
