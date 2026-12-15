// Breach workflow built on Rule 7: tell the Board without delay, tell each affected
// person without delay, then send the Board a full report within 72 hours.

import { BOARD_REPORT_HOURS, BREACH_FIELDS, CERTIN_HOURS } from '../law/requirements.js';
import { addHours, dayTime, newId, now, plural } from './util.js';
import { Refused } from './consent.js';
import { record, settingsOf } from './db.js';
import { newRef, signature } from './requests.js';

export const REPORTS = [
  { id: 'board', column: 'board_at', title: 'First report to the Board', cite: 'Rule 7(2)(a)', done: 'First report sent to the Board' },
  { id: 'users', column: 'users_at', title: 'Message to affected people', cite: 'Rule 7(1)', done: 'Affected people told' },
  { id: 'full', column: 'full_at', title: 'Full report to the Board', cite: 'Rule 7(2)(b)', done: 'Full report sent to the Board' },
];
const GAP = '[still to fill in]';

const shape = (b) => b && { ...b, practice: Boolean(b.practice), fields: JSON.parse(b.fields) };
export const getBreach = async (db, orgId, id) => shape(await db.get('select * from nyasi.breaches where id = ? and org_id = ?', id, orgId));
export const listBreaches = async (db, orgId) => (await db.all('select * from nyasi.breaches where org_id = ? order by closed_at is not null, aware_at desc', orgId)).map(shape);
export const timeline = (db, id) => db.all('select * from nyasi.breach_log where breach_id = ? order by id', id);
const log = (db, id, actor, entry) => db.run('insert into nyasi.breach_log (breach_id, at, actor, entry) values (?, ?, ?, ?)', id, now(), actor, entry);

export const fullDue = (b) => b.extended_to || addHours(b.aware_at, BOARD_REPORT_HOURS);
export const certinDue = (b) => addHours(b.aware_at, CERTIN_HOURS);
export const missing = (b, report) => BREACH_FIELDS.filter((f) => f.to.includes(report) && !b.fields[f.id]?.trim());

export async function openBreach(outer, org, { title, practice, awareAt, actor }) {
  const name = String(title || '').trim().slice(0, 150);
  if (!name) throw new Refused('Give the breach a short name.');
  if (!awareAt) throw new Refused('Enter when you found out. The 72 hours start then.');
  if (Date.parse(awareAt) > Date.now() + 60_000) throw new Refused('The time you found out cannot be in the future.');
  const id = newId('br');
  await outer.tx(async (db) => {
    await db.run('insert into nyasi.breaches (id, org_id, ref, title, practice, aware_at, created_at) values (?, ?, ?, ?, ?, ?, ?)', id, org.id, newRef('B'), name, practice ? 1 : 0, awareAt, now());
    await log(db, id, actor, `${practice ? 'Practice breach' : 'Breach'} opened. Found out on ${dayTime(awareAt)}.`);
    await record(db, org.id, actor, `Opened ${practice ? 'practice ' : ''}breach: ${name}`);
  });
  return id;
}

export async function saveBreach(outer, b, input, actor) {
  if (b.closed_at) throw new Refused('This breach is closed.');
  const changed = [];
  const fields = { ...b.fields };
  for (const f of BREACH_FIELDS) {
    if (input[f.id] === undefined) continue;
    const v = String(input[f.id]).trim().slice(0, 5000);
    if (v !== (fields[f.id] || '')) { fields[f.id] = v; changed.push(f.label.toLowerCase()); }
  }
  let { people } = b;
  if (input.people !== undefined) {
    const v = String(input.people).trim();
    if (v && !/^\d{1,10}$/.test(v)) throw new Refused('Enter the number of people as digits only.');
    people = v ? Number(v) : null;
    if (people !== b.people) changed.push('number of people');
  }
  if (!changed.length) return false;
  await outer.tx(async (db) => {
    await db.run('update nyasi.breaches set fields = ?, people = ? where id = ?', JSON.stringify(fields), people, b.id);
    await log(db, b.id, actor, `Updated: ${changed.join(', ')}.`);
  });
  return true;
}

export async function markSent(outer, org, b, reportId, actor) {
  const report = REPORTS.find((r) => r.id === reportId);
  if (!report || b.closed_at) throw new Refused('This report cannot be marked as sent.');
  if (b[report.column]) throw new Refused('This is already marked as sent.');
  const gaps = missing(b, reportId);
  if (gaps.length) throw new Refused(`Fill in "${gaps[0].label}" first.`);
  if (reportId === 'full' && !b.board_at) throw new Refused('Send the first report to the Board before the full one.');
  // Rule 7(2)(b)(vi): the full report has to cover what people were told.
  if (reportId === 'full' && !b.users_at) throw new Refused('Tell the affected people first. The full report must say how you did.');
  await outer.tx(async (db) => {
    await db.run(`update nyasi.breaches set ${report.column} = ? where id = ?`, now(), b.id);
    await log(db, b.id, actor, `${report.done}.`);
    await record(db, org.id, actor, `${report.done} (${b.ref})`);
  });
}

export async function settleCertin(db, b, { skip, reason }, actor) {
  if (b.closed_at || b.certin_at || b.certin_skip) throw new Refused('The CERT-In step is already settled.');
  if (skip) {
    const why = String(reason || '').trim().slice(0, 300);
    if (!why) throw new Refused('Say why CERT-In does not need a report.');
    await db.run('update nyasi.breaches set certin_skip = ? where id = ?', why, b.id);
    await log(db, b.id, actor, `CERT-In report not needed: ${why}`);
  } else {
    await db.run('update nyasi.breaches set certin_at = ? where id = ?', now(), b.id);
    await log(db, b.id, actor, 'Reported to CERT-In.');
  }
}

export async function extend(db, b, until, actor) {
  if (b.closed_at || b.full_at) throw new Refused('The full report has already been sent.');
  if (!until || Date.parse(until) <= Date.parse(addHours(b.aware_at, BOARD_REPORT_HOURS))) throw new Refused('The new time must be later than the 72-hour limit.');
  await db.run('update nyasi.breaches set extended_to = ? where id = ?', until, b.id);
  await log(db, b.id, actor, `The Board allowed more time, until ${dayTime(until)}.`);
}

export async function closeBreach(outer, org, b, actor) {
  if (b.closed_at) throw new Refused('This breach is already closed.');
  const left = REPORTS.find((r) => !b[r.column]);
  if (left) throw new Refused(`"${left.title}" has not been sent yet.`);
  if (!b.certin_at && !b.certin_skip) throw new Refused('Settle the CERT-In step first.');
  await outer.tx(async (db) => {
    await db.run('update nyasi.breaches set closed_at = ? where id = ?', now(), b.id);
    await log(db, b.id, actor, 'Breach closed.');
    await record(db, org.id, actor, `Closed breach ${b.ref}`);
  });
}

/** Plain-text drafts. Missing details show as gaps so they cannot go out unnoticed. */
export function draft(org, b, reportId) {
  const f = (id) => b.fields[id]?.trim() || GAP;
  const s = settingsOf(org);
  const tag = b.practice ? ['PRACTICE ONLY. DO NOT SEND.'] : [];
  const part = (title, body) => `${title}\n${body}`;
  if (reportId === 'users') {
    return [...tag, `Important: a security incident at ${org.name} involving your data`,
      part('What happened', f('nature')), part('When', f('timing')), part('What was affected', f('extent')), part('What this could mean for you', f('consequences')),
      part('What we are doing', f('mitigation')), part('What you can do', f('safety')), signature(org)].join('\n\n');
  }
  const full = reportId === 'full';
  return [...tag, part(`${full ? 'Detailed report' : 'First report'} of a personal data breach`, 'Digital Personal Data Protection Rules, 2025, rule 7(2)'),
    [`Data Fiduciary: ${org.name}`, ...(s.site ? [`Website: ${s.site}`] : []), `Contact: ${[s.contactName, s.contactEmail, s.contactPhone].filter(Boolean).join(', ') || GAP}`,
      `Our reference: ${b.ref}`, `Became aware: ${dayTime(b.aware_at)}`].join('\n'),
    part('Nature', f('nature')), part('Extent', f('extent') + (b.people != null ? `\nPeople affected: ${b.people.toLocaleString('en-IN')}` : '')),
    part('Timing', f('timing')), part('Location', f('location')), part('Likely impact', f('impact')),
    ...(full ? [part('Events, circumstances and reasons', f('cause')), part('Measures to reduce risk', f('mitigation')), part('Findings about who caused it', f('culprit')),
      part('Steps to prevent it happening again', f('remedy')),
      part('How affected people were told', b.users_at ? `${b.people != null ? plural(b.people, 'person', 'people') : 'Affected people'} told on ${dayTime(b.users_at)}. The message is attached.` : '[not sent yet]')] : []),
  ].join('\n\n');
}
