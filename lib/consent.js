// Notices and the consent log.
//
// The log is a hash chain: each entry includes the hash of the one before, and every
// hash is signed. Changing or removing an old entry breaks every later one. The person
// gets a signed receipt too, so a copy of the evidence exists outside this database.

import { randomBytes } from 'node:crypto';
import { addMonths, checkHash, now, orgKeys, sha256, signHash } from './util.js';
import { lockOrg, settingsOf, whole } from './db.js';

/** Something the person can fix. The message is shown to them as it is. */
export class Refused extends Error { constructor(message, status = 400) { super(message); this.name = 'Refused'; this.status = status; } }
// By name, because Next.js can load this file into more than one bundle.
export const isRefused = (err) => err?.name === 'Refused';

// Same object, same text, whatever order the keys were added in.
export const stable = (v) => (Array.isArray(v) ? `[${v.map(stable).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().filter((k) => v[k] !== undefined).map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`
    : JSON.stringify(v));

// ---------------------------------------------------------------- Purposes and notices
export const purposes = async (db, orgId) => (await db.all('select * from nyasi.purposes where org_id = ? order by position, added', orgId))
  .map((p) => ({ ...p, needed: Boolean(p.needed), items: JSON.parse(p.items), words: JSON.parse(p.words) }));

/** A language counts only when every purpose has a title, a description and every data
    item, and the English has not changed since it was translated. */
export const languagesReady = (list) => {
  if (!list.length) return [];
  const codes = new Set(list.flatMap((p) => Object.keys(p.words)));
  return [...codes].filter((code) => list.every((p) => {
    const w = p.words[code];
    return w?.title && w?.service && !w.stale && (code === 'en' || (w.items || []).filter(Boolean).length === p.items.length);
  }));
};

/** New English words for a purpose. Translations of data items that are still listed are
    kept; a changed name or description marks the translation as needing another look. */
export function reword(before, en, items) {
  const words = { en };
  for (const [code, w] of Object.entries(before?.words || {})) {
    if (code === 'en') continue;
    const known = new Map((before.items || []).map((item, i) => [item, w.items?.[i]]));
    words[code] = { title: w.title, service: w.service, items: items.map((i) => known.get(i) || ''),
      ...(w.stale || before.words.en?.title !== en.title || before.words.en?.service !== en.service ? { stale: true } : {}) };
  }
  return words;
}

/** Opens the choices on the company's own site, where the visitor's browser keeps them. */
export function choicesLink({ site }) {
  if (!site) return null;
  const url = new URL(site);
  url.hash = 'nyasi-choices';
  return url.href;
}

export async function draftNotice(db, org, baseUrl) {
  const s = settingsOf(org);
  const list = await purposes(db, org.id);
  const languages = languagesReady(list);
  return {
    company: org.name,
    contact: { name: s.contactName, email: s.contactEmail, phone: s.contactPhone },
    links: { withdraw: choicesLink(s) || `${baseUrl}/c/${org.public_key}`, rights: `${baseUrl}/p/${org.slug}`, board: s.boardUrl },
    languages: ['en', ...languages.filter((l) => l !== 'en').sort()],
    purposes: list.map((p) => {
      const words = Object.fromEntries(['en', ...languages].map((code) => [code, {
        title: p.words[code]?.title || '', service: p.words[code]?.service || '', items: code === 'en' ? p.items : p.words[code]?.items || [],
      }]));
      // Lets the SDK ask again only about purposes that really changed. Adding a
      // translation is not a change of meaning, so only the English text counts.
      return { key: p.key, basis: p.basis, needed: p.needed, words, hash: sha256(stable([p.key, p.basis, p.needed, words.en])).slice(0, 16) };
    }),
  };
}

export async function noticeProblems(db, org) {
  const s = settingsOf(org);
  const list = await purposes(db, org.id);
  const out = [];
  if (!list.length) out.push('Add at least one purpose.');
  for (const p of list) {
    if (!p.words.en?.title || !p.words.en?.service) out.push(`Give "${p.words.en?.title || p.key}" a name and a description.`);
    if (!p.items.length) out.push(`List the data used for "${p.words.en?.title || p.key}".`);
  }
  if (!s.contactEmail) out.push('Add a privacy contact in Settings. The notice must show who to ask.');
  return out;
}

// A published notice never changes, so each one is fetched once and kept. Every visitor to a
// customer's website needs it, and with all the languages it can be large.
const kept = new Map();
async function contentOf(db, orgId, version) {
  const key = `${orgId}|${version}`;
  if (!kept.has(key)) {
    const row = await db.get('select content from nyasi.notices where org_id = ? and version = ?', orgId, version);
    if (!row) return null;
    if (kept.size > 500) kept.clear();
    kept.set(key, JSON.parse(row.content));
  }
  return kept.get(key);
}
export async function currentNotice(db, orgId) {
  const row = await db.get('select version, published_at, hash from nyasi.notices where org_id = ? order by version desc limit 1', orgId);
  return row ? { ...row, content: await contentOf(db, orgId, row.version) } : null;
}

export const unpublished = async (db, org, baseUrl) => {
  const [draft, live] = await Promise.all([draftNotice(db, org, baseUrl), currentNotice(db, org.id)]);
  return sha256(stable(draft)) !== live?.hash;
};

export async function publishNotice(outer, org, baseUrl) {
  const problems = await noticeProblems(outer, org);
  if (problems.length) throw new Refused(problems[0]);
  return outer.tx(async (db) => {
    await lockOrg(db, org.id);
    const content = stable(await draftNotice(db, org, baseUrl));
    const hash = sha256(content);
    const last = await db.get('select version, hash from nyasi.notices where org_id = ? order by version desc limit 1', org.id);
    if (last?.hash === hash) throw new Refused('Nothing has changed since the last version.');
    const version = (last?.version || 0) + 1;
    await db.run('insert into nyasi.notices (org_id, version, published_at, content, hash) values (?, ?, ?, ?, ?)', org.id, version, now(), content, hash);
    return version;
  });
}

// ---------------------------------------------------------------- Log
export const ANON = /^anon_[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const GENESIS = '0'.repeat(64);
const entryHash = (e) => sha256(`${e.seq}|${e.at}|${e.prev_hash}|${e.payload_hash}`);

function append(outer, masterKey, orgId, person, body) {
  return outer.tx(async (db) => {
    // Locked, so two choices made at the same moment cannot take the same place in the chain.
    const org = await lockOrg(db, orgId);
    const e = { seq: org.log_seq + 1, at: now(), prev_hash: org.log_hash || GENESIS };
    // The random salt goes when the entry is purged, so the hash left behind cannot be
    // used to test guesses about who it was.
    const payload = stable({ ...body, person, seq: e.seq, at: e.at, salt: randomBytes(16).toString('hex') });
    e.payload_hash = sha256(payload);
    e.hash = entryHash(e);
    const signature = signHash(orgKeys(masterKey, orgId).privateKey, e.hash);
    await db.run('insert into nyasi.consent_log (org_id, seq, at, person, payload, payload_hash, prev_hash, hash, signature) values (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      orgId, e.seq, e.at, person, payload, e.payload_hash, e.prev_hash, e.hash, signature);
    await db.run('update nyasi.orgs set log_seq = ?, log_hash = ? where id = ?', e.seq, e.hash, orgId);
    await db.insert('consent_state', Object.entries(body.decisions).map(([purpose, granted]) => ({ org_id: orgId, person, purpose, granted: granted ? 1 : 0, seq: e.seq, at: e.at })),
      'on conflict (org_id, person, purpose) do update set granted = excluded.granted, seq = excluded.seq, at = excluded.at');
    return { seq: e.seq, at: e.at, hash: e.hash, signature };
  });
}

export async function recordDecision(db, masterKey, org, { person, identity, version, language = 'en', decisions, method = 'notice', givenAt }) {
  const notice = await db.get('select version, hash from nyasi.notices where org_id = ? and version = ?', org.id, whole(version));
  if (!notice) throw new Refused('That notice version does not exist. Publish a notice first.');
  const content = await contentOf(db, org.id, notice.version);
  const askable = new Set(content.purposes.filter((p) => p.basis === 'consent').map((p) => p.key));
  const keys = decisions && typeof decisions === 'object' && !Array.isArray(decisions) ? Object.keys(decisions) : [];
  if (!keys.length) throw new Refused('Send at least one decision.');
  for (const k of keys) {
    if (!askable.has(k)) throw new Refused(`"${String(k).slice(0, 60)}" is not a consent purpose in notice version ${notice.version}.`);
    if (typeof decisions[k] !== 'boolean') throw new Refused('Each decision must be true or false.');
  }
  if (!content.languages.includes(language)) throw new Refused('The notice was not available in that language.');
  return append(db, masterKey, org.id, person, {
    kind: 'decision', identity, decisions, language, method: String(method).slice(0, 40), given_at: givenAt,
    notice: { version: notice.version, hash: notice.hash },
  });
}

export const stateOf = async (db, orgId, person) => Object.fromEntries(
  (await db.all('select purpose, granted, seq, at from nyasi.consent_state where org_id = ? and person = ?', orgId, person))
    .map((r) => [r.purpose, { granted: Boolean(r.granted), seq: r.seq, at: r.at }]));

/** Each choice with the fingerprint of the purpose it was given for, so a purpose that
    has changed since can be told apart. */
export async function choicesOf(db, orgId, person) {
  const rows = await db.all(`select s.purpose, s.granted, s.at, (l.payload::json #>> '{notice,version}')::bigint as version
    from nyasi.consent_state s join nyasi.consent_log l on l.org_id = s.org_id and l.seq = s.seq where s.org_id = ? and s.person = ?`, orgId, person);
  return Object.fromEntries(await Promise.all(rows.map(async (r) => {
    const asked = (await contentOf(db, orgId, r.version))?.purposes.find((p) => p.key === r.purpose);
    return [r.purpose, { granted: Boolean(r.granted), at: r.at, hash: asked?.hash || null }];
  })));
}

/** Someone who chose before signing in has now signed in. The most recent choice wins. */
export function linkPerson(outer, masterKey, org, anon, user) {
  return outer.tx(async (db) => {
    await lockOrg(db, org.id);
    const before = await stateOf(db, org.id, anon);
    const mine = await stateOf(db, org.id, user);
    const carry = Object.entries(before).filter(([k, v]) => !mine[k] || (v.seq > mine[k].seq && v.granted !== mine[k].granted));
    if (!carry.length) return null;
    const { payload } = await db.get('select payload from nyasi.consent_log where org_id = ? and seq = ?', org.id, Math.max(...carry.map(([, v]) => v.seq)));
    const source = JSON.parse(payload);
    return append(db, masterKey, org.id, user, {
      kind: 'link', identity: 'signed', from: anon, decisions: Object.fromEntries(carry.map(([k, v]) => [k, v.granted])),
      language: source.language, method: 'sign-in', notice: source.notice,
    });
  });
}

export const history = async (db, orgId, person) => (await db.all('select * from nyasi.consent_log where org_id = ? and person = ? order by seq', orgId, person))
  .map((e) => ({ ...e, payload: JSON.parse(e.payload) }));

/** Re-computes the whole chain. Returns { ok, entries, purged, problem }. */
export function verifyEntries(entries, publicKey, head) {
  let prev = GENESIS;
  let purged = 0;
  let expected = 1;
  for (const e of entries) {
    const bad = (why) => ({ ok: false, entries: entries.length, purged, problem: `Entry ${e.seq}: ${why}` });
    if (e.seq !== expected++) return bad('an entry before this one is missing');
    if (e.prev_hash !== prev) return bad('it does not follow from the entry before it');
    if (e.purged_at) purged++;
    else if ((e.payload_now ?? sha256(e.payload ?? '')) !== e.payload_hash) return bad('its details were changed after it was written');
    if (entryHash(e) !== e.hash) return bad('its fingerprint does not match');
    if (!checkHash(publicKey, e.hash, e.signature)) return bad('its signature is not valid');
    prev = e.hash;
  }
  if (head && (head.seq !== entries.length || (head.seq && head.hash !== prev))) {
    return { ok: false, entries: entries.length, purged, problem: 'The newest entries are missing' };
  }
  return { ok: true, entries: entries.length, purged, problem: null };
}

// The database works out the fingerprint of each entry's details, so the details stay there.
const DETAILS_NOW = "encode(sha256(convert_to(payload, 'UTF8')), 'hex')";
/** The full check: every entry and every signature. */
export const verifyLog = (outer, masterKey, orgId) => outer.still(async (db) => {
  const head = await db.get('select log_seq as seq, log_hash as hash from nyasi.orgs where id = ?', orgId);
  const entries = await db.all(`select seq, at, payload_hash, prev_hash, hash, signature, purged_at, ${DETAILS_NOW} as payload_now from nyasi.consent_log where org_id = ? order by seq`, orgId);
  return verifyEntries(entries, orgKeys(masterKey, orgId).publicKey, head);
});

/** The same answer for pages that open often. The database follows the chain, and only the
    newest signature is checked here: it covers every entry before it. */
export async function checkLog(db, masterKey, orgId) {
  const r = await db.get(`with log as (
      select seq, purged_at, seq = row_number() over w and prev_hash = coalesce(lag(hash) over w, ?) and (purged_at is not null or ${DETAILS_NOW} = payload_hash)
        and hash = encode(sha256(convert_to(concat_ws('|', seq, at, prev_hash, payload_hash), 'UTF8')), 'hex') as fine
      from nyasi.consent_log where org_id = ? window w as (order by seq))
    select (select count(*) from log) as entries, (select count(purged_at) from log) as purged, not exists (select 1 from log where fine is not true) as fine,
      o.log_seq, o.log_hash, l.hash, l.signature
    from nyasi.orgs o left join nyasi.consent_log l on l.org_id = o.id and l.seq = o.log_seq where o.id = ?`, GENESIS, orgId, orgId);
  const signed = !r.log_seq || (r.hash === r.log_hash && checkHash(orgKeys(masterKey, orgId).publicKey, r.hash, r.signature));
  return r.fine && r.entries === r.log_seq && signed ? { ok: true, entries: r.entries, purged: r.purged, problem: null } : verifyLog(db, masterKey, orgId);
}

/** Everything needed to prove one person's consent, or the whole log, without this server. */
export async function evidence(db, masterKey, org, person = null) {
  const what = 'select seq, at, person, payload, payload_hash, prev_hash, hash, signature, purged_at from nyasi.consent_log where org_id = ?';
  const entries = await (person ? db.all(`${what} and person = ? order by seq`, org.id, person) : db.all(`${what} order by seq`, org.id));
  const notices = await db.all('select version, published_at, hash, content from nyasi.notices where org_id = ? order by version', org.id);
  const versions = new Set(entries.filter((e) => e.payload).map((e) => JSON.parse(e.payload).notice.version));
  return {
    kind: person ? 'nyasi-consent-person' : 'nyasi-consent-log',
    company: org.name,
    exportedAt: now(),
    howToCheck: 'payload_hash = sha256(payload). hash = sha256(seq|at|prev_hash|payload_hash). signature = Ed25519 over hash, using publicKey.',
    publicKey: orgKeys(masterKey, org.id).publicKey,
    notices: notices.filter((n) => !person || versions.has(n.version)).map((n) => ({ ...n, content: JSON.parse(n.content) })),
    entries,
  };
}

/** Clears people whose last activity is older than the retention period and who have nothing switched on. */
export function purgeOldConsent(outer, org, at = now()) {
  const cutoff = addMonths(at, -12 * settingsOf(org).consentYears);
  return outer.tx(async (db) => {
    await lockOrg(db, org.id);
    const people = await db.all(`select l.person from nyasi.consent_log l where l.org_id = ? and l.person is not null
      and not exists (select 1 from nyasi.consent_state s where s.org_id = l.org_id and s.person = l.person and s.granted = 1)
      group by l.person having max(l.at) < ?`, org.id, cutoff);
    if (!people.length) return 0;
    const list = JSON.stringify(people.map((p) => p.person));
    await db.run('update nyasi.consent_log set person = null, payload = null, purged_at = ? where org_id = ? and person in (select json_array_elements_text(?::json))', at, org.id, list);
    await db.run('delete from nyasi.consent_state where org_id = ? and person in (select json_array_elements_text(?::json))', org.id, list);
    return people.length;
  });
}

export const newPurposeKey = async (db, orgId, title) => {
  const base = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'purpose';
  let key = base;
  for (let n = 2; await db.get('select 1 as x from nyasi.purposes where org_id = ? and key = ?', orgId, key); n++) key = `${base}-${n}`;
  return key;
};
