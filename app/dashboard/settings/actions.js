'use server';

import { MAX_GRIEVANCE_DAYS } from '../../../law/requirements.js';
import { refresh } from 'next/cache';
import { action, openAction } from '../../../lib/act.js';
import { Refused } from '../../../lib/consent.js';
import { record, saveSettings } from '../../../lib/db.js';
import { requireUser } from '../../../lib/session.js';
import { isEmail, newId, newToken, now, orgKeys, sha256 } from '../../../lib/util.js';

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const whole = (v, min, max, message) => { const n = Number(v); if (!Number.isInteger(n) || n < min || n > max) throw new Refused(message); return n; };
const webAddress = (v, message) => {
  let u;
  try { u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`); } catch { throw new Refused(message); }
  if (!u.hostname.includes('.') && u.hostname !== 'localhost') throw new Refused(message);
  return u;
};

export const saveAll = action(async ({ db, org, actor }, input) => {
  const name = clip(input.name, 120);
  if (!name) throw new Refused('Enter the company name.');
  const contactEmail = clip(input.contactEmail, 254);
  if (contactEmail && !isEmail(contactEmail)) throw new Refused('The privacy contact’s email address is not valid.');
  if (!['yes', 'no', 'unsure'].includes(input.children)) throw new Refused('Choose whether under-18s use your product.');
  const site = clip(input.site, 200);
  const origins = [...new Set(clip(input.origins, 3000).split(/[\s,]+/).filter(Boolean).map((o) => webAddress(o, `“${o}” is not a web address. Use the form https://example.com`).origin))];
  await db.run('update nyasi.orgs set name = ? where id = ?', name, org.id);
  await saveSettings(db, org, {
    site: site && webAddress(site, 'The website address is not valid.').href.replace(/\/$/, ''), contactName: clip(input.contactName, 120), contactEmail, contactPhone: clip(input.contactPhone, 40),
    findBy: clip(input.findBy, 200) || 'the email address on your account',
    replyDays: whole(input.replyDays, 1, MAX_GRIEVANCE_DAYS, `Promise a reply within 1 to ${MAX_GRIEVANCE_DAYS} days. Rule 14(3) sets the upper limit for complaints.`),
    consentYears: whole(input.consentYears, 1, 30, 'Keep consent records for 1 to 30 years.'),
    origins, children: input.children, significant: Boolean(input.significant), portalLinked: Boolean(input.portalLinked), withdrawalsHandled: Boolean(input.withdrawalsHandled),
    boardUrl: webAddress(clip(input.boardUrl, 300), 'The Board’s web address is not valid.').href.replace(/\/$/, ''),
  });
  await record(db, org.id, actor, 'Changed settings');
  return { ok: 'Saved. If you changed the company name, website, contact or Board address, publish a new notice version.' };
});

export const createKey = action(async ({ db, org, actor }, input) => {
  const label = clip(input.label, 60);
  if (!label) throw new Refused('Say where the key will be used.');
  const key = `sk_${newToken()}`;
  await db.run('insert into nyasi.secret_keys (id, org_id, label, hash, hint, created_at) values (?, ?, ?, ?, ?, ?)', newId('ky'), org.id, label, sha256(key), key.slice(-4), now());
  await record(db, org.id, actor, `Created secret key: ${label}`);
  return { ok: 'Copy the key now. It is not shown again.', secret: key };
});

export const revokeKey = action(async ({ db, org, actor }, input) => {
  const k = await db.get('select * from nyasi.secret_keys where id = ? and org_id = ? and revoked_at is null', clip(input.id, 60), org.id);
  if (!k) throw new Refused('That key is already switched off.');
  await db.run('update nyasi.secret_keys set revoked_at = ? where id = ?', now(), k.id);
  await record(db, org.id, actor, `Switched off secret key: ${k.label}`);
});

export const showIdentity = action(async ({ app, db, org, actor }) => {
  await record(db, org.id, actor, 'Viewed the identity secret');
  return { ok: 'Save this on your server as NYASI_IDENTITY_SECRET.', secret: orgKeys(app.masterKey, org.id, org.identity_round).identitySecret };
});

export const replaceIdentity = action(async ({ app, db, org, actor }) => {
  await db.run('update nyasi.orgs set identity_round = identity_round + 1 where id = ?', org.id);
  await record(db, org.id, actor, 'Replaced the identity secret');
  return { ok: 'Replaced. Update your server now, because the old one no longer works.', secret: orgKeys(app.masterKey, org.id, org.identity_round + 1).identitySecret };
});

export const mailSent = action(async ({ db, org, actor }, input) => {
  const m = await db.get('select * from nyasi.outbox where id = ? and org_id = ? and sent_at is null', clip(input.id, 60), org.id);
  if (!m) throw new Refused('That email is no longer waiting.');
  await db.run('update nyasi.outbox set sent_at = ?, error = null where id = ?', now(), m.id);
  await record(db, org.id, actor, `Marked email as sent: ${m.subject}`);
});

// Waits for the mail server, so it must not hold the company's lock like the actions above.
export const sendNow = openAction(async ({ app }) => {
  const { org } = await requireUser();
  await app.sendMail(org.id);
  refresh();
});
