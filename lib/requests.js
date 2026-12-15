// Requests from people about their own data: see, correct, delete, complain, nominate.

import { randomInt } from 'node:crypto';
import { BASES, MIN_RETENTION_MONTHS, REQUEST_TYPES } from '../law/requirements.js';
import { addDays, addMonths, day, isEmail, isoDay, newId, newToken, now, sha256 } from './util.js';
import { Refused, purposes } from './consent.js';
import { record, settingsOf } from './db.js';
import { labelsHeld, liveStores, suggestSql, vendors } from './map.js';
import { queue } from './mail.js';

/** How long someone has to open the link in their email. */
export const CONFIRM_DAYS = 30;

export const typeOf = (id) => REQUEST_TYPES.find((t) => t.id === id);
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newRef = (prefix) => `${prefix}-${Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')}`;
const clip = (v, n) => String(v ?? '').trim().slice(0, n);

export async function createRequest(outer, org, input, { baseUrl, verifiedBy = null } = {}) {
  const type = typeOf(input.type);
  if (!type) throw new Refused('Choose what you would like us to do.');
  const email = clip(input.email, 254).toLowerCase();
  if (email ? !isEmail(email) : !verifiedBy) throw new Refused('Enter a valid email address so we can reply.');
  const details = clip(input.details, 4000);
  if (type.id === 'correction' && !details) throw new Refused('Tell us what is wrong and what it should say.');
  if (type.id === 'grievance' && !details) throw new Refused('Tell us what went wrong.');
  let nominee = null;
  if (type.id === 'nomination') {
    nominee = { name: clip(input.nomineeName, 120), contact: clip(input.nomineeContact, 254), relation: clip(input.nomineeRelation, 60) };
    if (!nominee.name || !nominee.contact) throw new Refused('Enter the name and contact details of the person you are nominating.');
  }
  const at = now();
  const due = addDays(at, settingsOf(org).replyDays);
  const id = newId('rq');
  const ref = newRef('R');
  const verify = verifiedBy ? null : newToken();
  const track = newToken();
  await outer.tx(async (db) => {
    await db.run(`insert into nyasi.requests (id, org_id, ref, type, email, person, details, nominee, created_at, due_at, status, verified_at, verified_by, verify_hash, track_hash)
      values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, org.id, ref, type.id, email || null, clip(input.person, 200) || null, details || null,
    nominee ? JSON.stringify(nominee) : null, at, due, verifiedBy ? 'open' : 'unverified', verifiedBy ? at : null, verifiedBy, verify && sha256(verify), sha256(track));
    await addSteps(db, org, id, type.id, at);
    if (verify) {
      await queue(db, org.id, {
        to: email, about: `request:${id}`, subject: `Confirm your request to ${org.name} (${ref})`,
        body: [`Hello,`, `Someone asked ${org.name} to act on the personal data linked to this email address.`, `Request: ${type.label}\nReference: ${ref}`,
          `If this was you, confirm it here within ${CONFIRM_DAYS} days:\n${baseUrl}/p/${org.slug}/confirm/${verify}`, 'If it was not you, ignore this email and nothing will happen.', signature(org)].join('\n\n'),
      });
    }
    await record(db, org.id, verifiedBy || 'Public form', `Received ${type.staff.toLowerCase()} request ${ref}`);
  });
  return { id, ref, track, due };
}

/** Rule 9: every reply must carry the privacy contact's details. */
export function signature(org) {
  const s = settingsOf(org);
  return `Privacy contact for ${org.name}:\n${[s.contactName, s.contactEmail, s.contactPhone].filter(Boolean).join(', ') || '[set this in Settings]'}`;
}

const ONE_YEAR = 'The law asks us to keep records for one year after they were last used (DPDP Rules, rule 8(3))';

async function addSteps(db, org, requestId, type, at) {
  const [live, firms] = await Promise.all([liveStores(db, org.id), vendors(db, org.id)]);
  const held = (s) => [...new Set(s.fields.filter((f) => f.category !== 'link').map((f) => f.label))].join(', ') || 'Linked records';
  const perStore = (make) => live.map((s) => ({ kind: 'store', hint: held(s), ...make(s) }));
  const perVendor = (make) => firms.map((v) => ({ kind: 'vendor', ...make(v) }));
  const steps = {
    access: () => [
      ...perStore((s) => ({ title: `Collect from ${s.name}`, sql: suggestSql(s, 'read') })),
      { kind: 'reply', title: 'Check the vendor list in the reply', hint: 'The person is entitled to know who received their data and what was shared.' },
    ],
    // Rule 8(3): data and logs stay for a year after they were last used, even when the
    // account is deleted, and that includes copies held by vendors. So each step starts
    // with a reason and a date.
    erasure: () => [
      ...perStore((s) => ({
        title: `Delete from ${s.name}`, sql: suggestSql(s, 'erase'), reason: s.retention_reason || ONE_YEAR, erase_on: addMonths(at, s.retention_months || MIN_RETENTION_MONTHS),
      })),
      ...perVendor((v) => ({ title: `Delete from ${v.name}`, hint: v.erasure || 'No deletion method saved yet. Add one under Vendors.', reason: ONE_YEAR, erase_on: addMonths(at, MIN_RETENTION_MONTHS) })),
    ],
    correction: () => [
      ...perStore((s) => ({ title: `Check ${s.name}`, sql: suggestSql(s, 'read') })),
      ...perVendor((v) => ({ title: `Update ${v.name} if it holds the wrong detail`, hint: v.purpose })),
    ],
    nomination: () => [{ kind: 'reply', title: 'Save the nominee on the account', hint: 'They can act if the person dies or can no longer act for themselves.' }],
    grievance: () => [{ kind: 'reply', title: 'Look into the complaint and decide what to do', hint: 'If the person is unhappy with your answer, they can go to the Board.' }],
  }[type]();
  await db.insert('request_steps', steps.map((s, i) => ({
    id: newId('rs'), request_id: requestId, position: i, kind: s.kind, title: s.title, hint: s.hint || null, sql: s.sql || null, reason: s.reason || null, erase_on: s.erase_on || null,
  })));
}

export async function getRequest(db, orgId, id) {
  const [r, steps] = await Promise.all([
    db.get('select * from nyasi.requests where id = ? and org_id = ?', id, orgId),
    db.all('select * from nyasi.request_steps where request_id = ? order by position', id),
  ]);
  return r && { ...r, nominee: r.nominee && JSON.parse(r.nominee), steps };
}
export const listRequests = (db, orgId) => db.all("select * from nyasi.requests where org_id = ? order by status in ('done','declined'), due_at", orgId);

export const byConfirmToken = (db, org, token) => db.get('select * from nyasi.requests where org_id = ? and verify_hash = ?', org.id, sha256(token));
export async function confirmRequest(db, org, r, by = 'Email link') {
  if (r.purged_at) throw new Refused('This request was not confirmed in time, so its details have been cleared. Ask the person to send it again.');
  const changed = await db.run("update nyasi.requests set status = 'open', verified_at = ?, verified_by = ? where id = ? and status = 'unverified'", now(), by, r.id);
  if (changed) await record(db, org.id, by === 'Email link' ? 'Public form' : by, `Identity confirmed for request ${r.ref}`);
}

export async function setStep(db, request, stepId, status, { reason, eraseOn } = {}) {
  if (!request.steps.some((s) => s.id === stepId)) throw new Refused('That step was not found.', 404);
  if (['done', 'declined'].includes(request.status)) throw new Refused('This request is closed.');
  if (status === 'kept') {
    if (!clip(reason, 300)) throw new Refused('Say why this data must be kept.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(eraseOn || '') || Number.isNaN(Date.parse(eraseOn))) throw new Refused('Choose the date it will be deleted.');
    await db.run("update nyasi.request_steps set status = 'kept', reason = ?, erase_on = ?, erased_at = null where id = ?", clip(reason, 300), `${eraseOn}T00:00:00.000Z`, stepId);
  } else if (['todo', 'done'].includes(status)) await db.run('update nyasi.request_steps set status = ? where id = ?', status, stepId);
  else throw new Refused('Unknown step status.');
}

/** Settles every open deletion step with the reason and date it started with. */
export async function scheduleRest(db, request) {
  if (request.type !== 'erasure') throw new Refused('Only deletion requests have dates to schedule.');
  if (['done', 'declined'].includes(request.status)) throw new Refused('This request is closed.');
  await db.update('request_steps', request.steps.filter((s) => s.status === 'todo').map((s) => ({
    id: s.id, status: 'kept', reason: s.reason || ONE_YEAR, erase_on: `${isoDay(s.erase_on || addMonths(request.created_at, MIN_RETENTION_MONTHS))}T00:00:00.000Z`, erased_at: null,
  })));
}

/** First draft of the reply, filled in from the data map, purposes and vendors. */
export async function draftReply(db, org, r) {
  const wrap = (body) => ['Hello,', ...body, `If you are not satisfied with this answer, you can complain to the Data Protection Board of India: ${settingsOf(org).boardUrl}`,
    `${signature(org)}\nReference: ${r.ref}`].join('\n\n');
  const list = (title, rows, none) => `${title}\n${(rows.length ? rows : [none]).map((x) => `- ${x}`).join('\n')}`;
  if (r.type === 'access') {
    const [labels, uses, firms] = await Promise.all([labelsHeld(db, org.id), purposes(db, org.id), vendors(db, org.id)]);
    return wrap(['Here is a summary of the personal data we hold about you and how we use it.',
      list('Data we hold:', labels.map((l) => `${l}: [fill in]`), '[fill in]'),
      list('What we use it for:', uses.map((p) => `${p.words.en?.title || p.key}: ${p.items.join(', ')}. Ground: ${BASES.find((b) => b.id === p.basis)?.label.toLowerCase()}`), '[fill in]'),
      list('Companies that receive some of this data:', firms.map((v) => `${v.name} (${v.purpose.toLowerCase() || 'service'}): [fill in what was shared]`), 'None')]);
  }
  if (r.type === 'erasure') {
    // Named by kind of data, because table names mean nothing to the person.
    const data = (steps) => [...new Set(steps.filter((s) => s.kind === 'store').flatMap((s) => s.hint.split(', ')))].join(', ');
    const firms = (steps) => steps.filter((s) => s.kind === 'vendor').map((s) => s.title.replace('Delete from ', '')).join(', ');
    const gone = r.steps.filter((s) => s.status === 'done');
    const kept = Object.entries(Object.groupBy(r.steps.filter((s) => s.status === 'kept'), (s) => `${day(s.erase_on)}|${s.reason}`)).flatMap(([group, steps]) => {
      const [date, reason] = [group.slice(0, group.indexOf('|')), group.slice(group.indexOf('|') + 1)];
      return [...(data(steps) ? [`On ${date}: ${data(steps)}. Reason: ${reason}`] : []), ...(firms(steps) ? [`On ${date}: copies held by ${firms(steps)}. Reason: ${reason}`] : [])];
    });
    return wrap([
      'We have acted on your request to delete your data.',
      ...(data(gone) ? [`Already deleted: ${data(gone)}.`] : []), ...(firms(gone) ? [`Already deleted by companies that work for us: ${firms(gone)}.`] : []),
      ...(kept.length ? [list(`We have stopped using ${gone.length ? 'the rest' : 'your data'}. We have to keep it for a while, and will delete it on these dates:`, kept)] : []),
    ]);
  }
  if (r.type === 'correction') return wrap(['We have corrected your details as you asked:\n- [fill in what changed]']);
  if (r.type === 'nomination') return wrap([`We have recorded ${r.nominee?.name || 'your nominee'} as the person who can use your data rights if you die or can no longer act for yourself. You can change this at any time by writing to us.`]);
  return wrap(['Thank you for telling us about this. We looked into it.', 'What we found:\n[fill in]', 'What we have done about it:\n[fill in]']);
}

export async function closeRequest(outer, org, r, { outcome, reply, actor }) {
  const answer = clip(reply, 20000);
  if (r.status !== 'open') throw new Refused(r.status === 'unverified' ? 'Confirm who this person is before you answer.' : 'This request is already closed.');
  if (!answer) throw new Refused('Write a reply first.');
  if (/\[(?:fill in|set this)[^\]]*\]/.test(answer)) throw new Refused('The reply still has [gaps] to fill in.');
  const left = r.steps.filter((s) => s.status === 'todo').length;
  if (outcome !== 'declined' && left) throw new Refused(left === 1 ? 'Finish the last step first.' : `Finish the ${left} steps left first.`);
  const declined = outcome === 'declined';
  await outer.tx(async (db) => {
    await db.run('update nyasi.requests set status = ?, closed_at = ?, reply = ? where id = ?', declined ? 'declined' : 'done', now(), answer, r.id);
    if (r.email) await queue(db, org.id, { to: r.email, about: `request:${r.id}`, subject: `Your request to ${org.name} (${r.ref})`, body: answer });
    await record(db, org.id, actor, `${declined ? 'Declined' : 'Completed'} request ${r.ref}`);
  });
}

/** Data kept back after an erasure request that still has to be deleted. */
export const heldBack = (db, orgId) => db.all(`select s.*, r.ref from nyasi.request_steps s join nyasi.requests r on r.id = s.request_id
  where r.org_id = ? and r.type = 'erasure' and s.status = 'kept' and s.erased_at is null and r.status <> 'declined' order by s.erase_on`, orgId);

/** Our own copy of someone's request is personal data too. A request nobody confirmed may carry
    a stranger's address, so it is cleared much sooner, and its links stop working. */
export function purgeOldRequests(outer, org, at = now()) {
  const cutoff = addMonths(at, -12 * settingsOf(org).consentYears);
  return outer.tx(async (db) => {
    const gone = await db.all(`update nyasi.requests r set email = null, person = null, details = null, nominee = null, reply = null, verify_hash = null, track_hash = null, purged_at = ?
      where org_id = ? and purged_at is null and ((status = 'unverified' and created_at < ?) or (closed_at < ?
      and not exists (select 1 from nyasi.request_steps s where s.request_id = r.id and s.status = 'kept' and s.erased_at is null))) returning id`, at, org.id, addDays(at, -CONFIRM_DAYS), cutoff);
    // An email about it that never went out holds the same details.
    if (gone.length) await db.run('delete from nyasi.outbox where org_id = ? and sent_at is null and about in (select json_array_elements_text(?::json))', org.id, JSON.stringify(gone.map((r) => `request:${r.id}`)));
    return gone.length;
  });
}
