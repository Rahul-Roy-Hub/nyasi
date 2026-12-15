'use server';

import { redirect } from 'next/navigation';
import { openAction } from '../../../lib/act.js';
import { Refused } from '../../../lib/consent.js';
import { byConfirmToken, confirmRequest, createRequest } from '../../../lib/requests.js';

const HOUR = 3_600_000;
const orgOf = async (db, slug) => {
  const org = await db.get('select * from nyasi.orgs where slug = ?', String(slug));
  if (!org) throw new Refused('This page is no longer in use.', 404);
  return org;
};

export const ask = openAction(async ({ app, db, ip }, input) => {
  // People never see this field, so only a bot fills it in.
  if (input.website) return { ok: 'Thank you.' };
  const org = await orgOf(db, input.slug);
  app.limit(`ask:${ip}`, 8, HOUR);
  app.limit(`ask-org:${org.id}`, 100, HOUR);
  const { track } = await createRequest(db, org, input, { baseUrl: app.baseUrl });
  app.sendMail();
  redirect(`/p/${org.slug}/status/${track}`);
});

export const confirmIt = openAction(async ({ app, db, ip }, input) => {
  app.limit(`confirm:${ip}`, 30, HOUR);
  const org = await orgOf(db, input.slug);
  const r = await byConfirmToken(db, org, String(input.token));
  if (!r) throw new Refused('This link is not valid.', 404);
  await confirmRequest(db, org, r);
  redirect(`/p/${org.slug}/confirm/${input.token}`);
});
