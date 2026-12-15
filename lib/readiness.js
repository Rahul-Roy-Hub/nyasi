// Works out where the company stands on each requirement. "checked" results come from
// what the kit has seen or recorded itself, the company's website included. "declared" results rest on the company's own
// word. The two are always labelled, so nobody reading a report mistakes one for the other.

import { DEADLINE, GROUPS, LANGUAGES, MAX_GRIEVANCE_DAYS, MIN_RETENTION_MONTHS, REQUIREMENTS } from '../law/requirements.js';
import { DAY, addDays, day, daysUntil, newId, newToken, now, plural, sha256 } from './util.js';
import { settingsOf } from './db.js';
import { checkLog, currentNotice } from './consent.js';
import { labelsHeld, liveStores, openFindings, vendors } from './map.js';
import { fullDue, listBreaches } from './breach.js';
import { heldBack, listRequests } from './requests.js';
import { ownCheck, some } from './website.js';

// These use details the company typed in or ticked, which the kit has no way to check.
const ENTERED = new Set(['map.retention', 'consent.withdraw', 'rights.published', 'vendors.contract', 'vendors.erasure', 'vendors.transfer']);

const met = (note) => ({ status: 'met', note });
const partial = (note, fixAt) => ({ status: 'partial', note, fixAt });
const gap = (note, fixAt) => ({ status: 'gap', note, fixAt });
const na = (note) => ({ status: 'na', note });

const SITE = '/dashboard/website';

export async function evaluate(db, masterKey, org) {
  const s = settingsOf(org);
  const [stores, vendorList, findings, notice, breaches, requests, held, labels, log, answers, { last_scan: lastScan, live }] = await Promise.all([
    liveStores(db, org.id), vendors(db, org.id), openFindings(db, org.id), currentNotice(db, org.id), listBreaches(db, org.id), listRequests(db, org.id),
    heldBack(db, org.id), labelsHeld(db, org.id), checkLog(db, masterKey, org.id), db.all('select * from nyasi.declarations where org_id = ?', org.id),
    db.get(`select (select max(at) from nyasi.scans where org_id = ?) as last_scan,
      exists (select 1 from nyasi.consent_log where org_id = ? and payload like '%"method":"notice"%') as live`, org.id, org.id),
  ]);
  const count = (...ids) => findings.filter((f) => ids.includes(f.check_id)).length;
  const asks = notice?.content.purposes.filter((p) => p.basis === 'consent') || [];
  const time = Date.now();
  // What a website shows can reveal a gap. It cannot prove that a duty is met, so it never does that here.
  const web = ownCheck(s, time);

  const vendorShare = (test, label) => {
    if (!vendorList.length && web?.vendors.length) return gap(`None are listed, but ${web.host} uses ${some(web.vendors.map((v) => v.name))}.`, SITE);
    if (!vendorList.length) return stores.length ? met('No vendors are listed.') : gap('Scan your code or add your vendors first.');
    const n = vendorList.filter(test).length;
    const note = `${n} of ${plural(vendorList.length, 'vendor')} ${label}.`;
    return n === vendorList.length ? met(note) : n ? partial(note) : gap(note);
  };

  const auto = {
    'map.inventory': () => {
      const asked = [...new Set(web?.forms.flatMap((f) => f.data))];
      if (!stores.length) return gap(`No data stores have been mapped yet.${asked.length ? ` Forms on ${web.host} ask for: ${some(asked, 5)}.` : ''}`);
      const waiting = stores.flatMap((x) => x.fields).filter((f) => f.status === 'suggested').length;
      if (waiting) return partial(`${plural(stores.length, 'store')} mapped, with ${plural(waiting, 'field')} still to confirm.`);
      if (lastScan && time - Date.parse(lastScan) > 90 * DAY) return partial(`The last scan was on ${day(lastScan)}. Scan again to catch changes.`);
      return met(`${plural(stores.length, 'store')} mapped and confirmed.${lastScan ? ` Last scan ${day(lastScan)}.` : ''}`);
    },
    'map.retention': () => {
      if (!stores.length) return gap('Map your data stores first.');
      const short = stores.find((x) => x.retention_months && x.retention_months < MIN_RETENTION_MONTHS);
      if (short) return gap(`${short.name} is kept for less than one year.`);
      const without = stores.filter((x) => !x.retention_months).length;
      if (without === stores.length) return gap('No store has a retention period.');
      if (without) return partial(`${plural(without, 'store')} without a retention period.`);
      const late = held.filter((x) => Date.parse(x.erase_on) < time).length;
      return late ? partial(`${plural(late, 'scheduled deletion')} overdue.`) : met(`Set for all ${plural(stores.length, 'store')}.`);
    },
    'consent.notice': () => {
      if (!notice) return gap(`No notice has been published.${web?.says('notice') === 'gap' ? ` The website check saw none on ${web.host}, which needs one.` : ''}`);
      const named = new Set(notice.content.purposes.flatMap((p) => p.words.en.items));
      const unnamed = labels.filter((l) => !named.has(l));
      if (unnamed.length) return partial(`Version ${notice.version} is live but leaves out data you hold: ${unnamed.slice(0, 4).join(', ')}${unnamed.length > 4 ? ` and ${unnamed.length - 4} more` : ''}.`);
      return met(`Version ${notice.version}, published ${day(notice.published_at)}, covers all the data in the map.`);
    },
    'consent.links': () => {
      const parts = [['withdraw', 'taking back consent'], ['rights', 'people’s rights'], ['board', 'complaints to the Board']];
      const [there, absent] = ['met', 'gap'].map((x) => parts.filter(([id]) => web?.says(id) === x).map(([, words]) => words));
      const onSite = [there.length && `covers ${some(there)}`, absent.length && `does not mention ${some(absent)}`].filter(Boolean).join(', but ');
      if (!notice) return gap(`No notice has been published.${onSite ? ` ${web.host} ${onSite}.` : ''}`);
      const { board, rights, withdraw } = notice.content.links;
      return board && rights && withdraw ? met('All three links are in the live notice.') : gap('The live notice is missing a link.');
    },
    'consent.languages': () => {
      if (!notice) return gap('No notice has been published.');
      const n = notice.content.languages.length;
      return n >= LANGUAGES.length ? met(`All ${LANGUAGES.length} languages are published.`) : partial(`${n} of ${LANGUAGES.length} languages are published.`);
    },
    'consent.affirmative': () => {
      const bad = count('preticked-consent', 'tracker-before-consent');
      if (bad) return gap(`The scanner found ${plural(bad, 'pre-ticked box or unguarded tracker', 'pre-ticked boxes or unguarded trackers')}.`, '/dashboard/map');
      const loose = [web?.says('trackers') === 'gap' && 'trackers with nothing to hold them back', web?.says('preticked') === 'gap' && 'a box ticked in advance'].filter(Boolean);
      if (loose.length) return gap(`The website check found ${some(loose)} on ${web.host}.`, SITE);
      if (!notice) return gap('No notice has been published.');
      if (!asks.length) return na('No purpose relies on consent.');
      return live ? met('Every choice starts switched off, and each purpose is asked separately.') : partial('The notice is ready, but no choices have come in from the site or app yet.');
    },
    'consent.withdraw': () => {
      if (!notice) return web?.says('withdraw') === 'met' ? partial(`${web.host} mentions taking back consent, but there is no notice with a button for it.`, '/dashboard/consent') : gap('No notice has been published.');
      if (!asks.length) return na('No purpose relies on consent.');
      if (!live) return partial('The SDK offers withdrawal in the same place as consent, but it is not live yet.');
      return s.withdrawalsHandled ? met('Withdrawal sits next to consent, and the company states that its backend acts on it.') : partial('People can withdraw. Confirm in Settings that your backend stops processing when they do.');
    },
    'consent.proof': () => {
      if (!log.entries) return notice && !asks.length ? na('No purpose relies on consent.') : gap('The consent log is empty.');
      return log.ok ? met(`${plural(log.entries, 'log entry', 'log entries')}, and the chain is intact.`) : gap(`The consent log failed its check. ${log.problem}.`);
    },
    'rights.published': () => {
      if (!s.contactEmail) return gap('The request page needs a privacy contact.');
      return s.portalLinked ? met('The request page is live, and the company states that its site links to it.') : partial(`The request page is ready. ${web?.says('rights') === 'met' ? `${web.host} already tells people about their rights. ` : web?.says('rights') === 'gap' ? `The website check found nothing about these rights on ${web.host}. ` : ''}Link to the page from your site, then confirm in Settings.`);
    },
    'rights.contact': () => {
      if (!s.contactName || !s.contactEmail) return gap('No privacy contact has been set.');
      if (web?.says('contact') === 'gap' && !s.portalLinked) return partial(`${s.contactName} is set, but the website check found no privacy contact on ${web.host}.`, SITE);
      return met(`${s.contactName} is shown on the notice, the request page and every reply.`);
    },
    'rights.period': () => {
      if (s.replyDays > MAX_GRIEVANCE_DAYS) return gap('The response time is over 90 days.');
      if (web?.says('period') === 'gap' && !s.portalLinked) return partial(`The request page promises a reply within ${s.replyDays} days. The website check found no such promise of ${MAX_GRIEVANCE_DAYS} days or less on ${web.host}.`, SITE);
      return met(`The request page promises a reply within ${s.replyDays} days.`);
    },
    'rights.ontime': () => {
      const real = requests.filter((r) => r.verified_at);
      const late = real.filter((r) => Date.parse(r.due_at) < (r.closed_at ? Date.parse(r.closed_at) : time));
      const open = late.filter((r) => !r.closed_at).length;
      if (open) return gap(`${plural(open, 'request')} overdue.`);
      if (late.length) return partial(`${late.length} of ${plural(real.length, 'request')} answered late.`);
      return met(real.length ? `${plural(real.filter((r) => r.closed_at).length, 'request')} answered, none late.` : 'No requests so far. The process is in place.');
    },
    'breach.plan': () => {
      const done = breaches.find((b) => b.practice && b.closed_at);
      if (done) return met(`Practice breach completed on ${day(done.closed_at)}.`);
      return breaches.some((b) => b.practice) ? partial('A practice breach has been started.') : gap('No practice breach has been run.');
    },
    'breach.ontime': () => {
      const real = breaches.filter((b) => !b.practice);
      if (!real.length) return met('No breaches have been recorded.');
      const late = real.filter((b) => Date.parse(fullDue(b)) < (b.full_at ? Date.parse(b.full_at) : time)).length;
      if (late) return gap(`${plural(late, 'full report')} missed the time limit.`);
      const open = real.filter((b) => !b.closed_at).length;
      return open ? partial(`${plural(open, 'breach', 'breaches')} being handled, within the time limit.`) : met(`${plural(real.length, 'breach', 'breaches')} reported in time.`);
    },
    'vendors.contract': () => vendorShare((v) => v.contract && v.security_clause, 'have a contract with security duties'),
    'vendors.erasure': () => vendorShare((v) => v.erasure, 'have a deletion method'),
    'vendors.transfer': () => vendorShare((v) => v.country, 'have a confirmed storage country'),
  };

  const declared = new Map(answers.map((d) => [d.requirement, d]));
  const results = REQUIREMENTS.map((r) => {
    const base = { id: r.id, group: r.group, title: r.title, why: r.why, cite: r.cite, how: r.how, source: r.how === 'auto' && !ENTERED.has(r.id) ? 'checked' : 'declared' };
    if (r.how === 'auto') return { ...base, ...auto[r.id]() };
    if (r.group === 'children' && s.children === 'no') return { ...base, ...na('The company states that under-18s do not use its product.') };
    if (r.group === 'sdf' && !s.significant) return { ...base, ...na('The company has not been notified as one.') };
    const d = declared.get(r.id);
    const out = { ...base, ...(d ? { status: d.status, note: d.note, by: d.by_name, at: d.at } : { ...gap('Nobody has answered this yet.'), source: null }) };
    // A statement cannot outrank something the scanner can see.
    if (r.id === 'security.protect' && out.status === 'met') {
      const n = count('plain-id-column', 'id-number-in-code', 'public-files', 'contacts-in-repo', 'personal-data-in-logs', 'personal-data-in-url');
      if (n) { out.status = 'partial'; out.note = `${out.note} The scanner still shows ${plural(n, 'open problem')}.`.trim(); }
    }
    if (r.id === 'security.protect' && web?.says('secure') === 'gap') {
      if (out.status === 'met') out.status = 'partial';
      out.note = `${out.note} The website check found pages or forms without encryption on ${web.host}.`.trim();
    }
    return out;
  });
  const apply = results.filter((r) => r.status !== 'na');
  const total = (status) => apply.filter((r) => r.status === status).length;
  return {
    results,
    groups: GROUPS.map((g) => ({ ...g, results: results.filter((r) => r.group === g.id) })),
    totals: { total: apply.length, met: total('met'), partial: total('partial'), gaps: total('gap'), checked: apply.filter((r) => r.status === 'met' && r.source === 'checked').length },
    days: daysUntil(DEADLINE),
  };
}

// The order someone starting from zero should work in.
const ORDER = ['map.inventory', 'rights.contact', 'consent.notice', 'consent.affirmative', 'security.protect', 'rights.published', 'vendors.contract',
  'map.retention', 'consent.withdraw', 'breach.plan', 'security.access', 'security.logs', 'children.consent', 'children.tracking'];
const WHERE = { map: '/dashboard/map', consent: '/dashboard/consent', rights: '/dashboard/settings', breach: '/dashboard/breaches', vendors: '/dashboard/vendors' };
export const linkFor = (r) => (r.how === 'declared' ? `/dashboard/report#${r.id}`
  : r.fixAt || { 'rights.ontime': '/dashboard/requests', 'consent.withdraw': '/dashboard/settings', 'consent.proof': '/dashboard/consent/install' }[r.id] || WHERE[r.group]);
export function nextSteps(readiness, n = 5) {
  const rank = (r) => (ORDER.includes(r.id) ? ORDER.indexOf(r.id) : 50) + (r.status === 'partial' ? 8 : 0);
  return readiness.results.filter((r) => r.status === 'gap' || r.status === 'partial').sort((a, b) => rank(a) - rank(b)).slice(0, n);
}

/** A report is a frozen copy: later changes in the dashboard do not alter what was shared. */
export async function createReport(db, masterKey, org, { label, days }) {
  const s = settingsOf(org);
  const token = newToken();
  const at = now();
  const { totals, groups } = await evaluate(db, masterKey, org);
  const [firms, data] = await Promise.all([vendors(db, org.id), labelsHeld(db, org.id)]);
  const snapshot = {
    company: org.name, site: s.site, contact: { name: s.contactName, email: s.contactEmail }, at, totals,
    groups: groups.map((g) => ({ title: g.title, results: g.results.map(({ title, cite, status, note, source, at: when }) => ({ title, cite, status, note, source, at: when })) })),
    vendors: firms.map((v) => ({ name: v.name, purpose: v.purpose, country: v.country })),
    data,
  };
  await db.run('insert into nyasi.reports (id, org_id, label, token_hash, snapshot, created_at, expires_at) values (?, ?, ?, ?, ?, ?, ?)',
    newId('rp'), org.id, String(label || '').trim().slice(0, 100) || 'Readiness report', sha256(token), JSON.stringify(snapshot), at, addDays(at, days));
  return token;
}
export const listReports = (db, orgId) => db.all('select id, label, created_at, expires_at, revoked_at, views from nyasi.reports where org_id = ? order by created_at desc', orgId);
export async function openReport(db, token) {
  const r = await db.get('select * from nyasi.reports where token_hash = ?', sha256(token));
  if (!r || r.revoked_at || r.expires_at < now()) return null;
  await db.run('update nyasi.reports set views = views + 1 where id = ?', r.id);
  return { ...r, snapshot: JSON.parse(r.snapshot) };
}
