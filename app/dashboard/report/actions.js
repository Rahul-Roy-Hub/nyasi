'use server';

import { requirement } from '../../../law/requirements.js';
import { action } from '../../../lib/act.js';
import { Refused } from '../../../lib/consent.js';
import { record } from '../../../lib/db.js';
import { createReport } from '../../../lib/readiness.js';
import { now } from '../../../lib/util.js';

export const share = action(async ({ app, db, org, actor }, input) => {
  const days = Number(input.days);
  if (![7, 30, 90].includes(days)) throw new Refused('Choose how long the link should work.');
  const token = await createReport(db, app.masterKey, org, { label: input.label, days });
  await record(db, org.id, actor, `Shared a readiness report${input.label ? `: ${input.label.trim().slice(0, 100)}` : ''}`);
  return { ok: 'Copy the link now. It is not shown again.', secret: `${app.baseUrl}/report/${token}` };
});

export const switchOff = action(async ({ db, org, actor }, input) => {
  const r = await db.get('select * from nyasi.reports where id = ? and org_id = ?', String(input.id), org.id);
  if (!r) throw new Refused('That link was not found.', 404);
  await db.run('update nyasi.reports set revoked_at = ? where id = ?', now(), r.id);
  await record(db, org.id, actor, `Switched off report link: ${r.label}`);
});

export const declare = action(async ({ db, org, actor }, input) => {
  const r = requirement(input.id);
  if (r?.how !== 'declared') throw new Refused('Nyasi works this one out by itself.');
  const note = String(input.note ?? '').trim().slice(0, 1000);
  if (!['met', 'partial', 'gap'].includes(input.status)) throw new Refused('Choose where you stand.');
  if (input.status !== 'gap' && !note) throw new Refused('Add a short note. It is what makes the answer believable.');
  await db.run(`insert into nyasi.declarations (org_id, requirement, status, note, by_name, at) values (?, ?, ?, ?, ?, ?)
    on conflict do update set status = excluded.status, note = excluded.note, by_name = excluded.by_name, at = excluded.at`, org.id, r.id, input.status, note, actor, now());
  await record(db, org.id, actor, `Answered: ${r.title}`);
  return { ok: 'Saved.' };
});
