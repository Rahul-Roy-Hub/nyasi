'use server';

import { redirect } from 'next/navigation';
import { action, openAction } from '../../../lib/act.js';
import { Refused } from '../../../lib/consent.js';
import { lockOrg, record, saveSettings, settingsOf } from '../../../lib/db.js';
import { newId, plural } from '../../../lib/util.js';
import { requireUser } from '../../../lib/session.js';
import { afterCheck, checkWebsite, isOwn } from '../../../lib/website.js';
import { VENDORS } from '../../../scanner/vendors.js';

const HOUR = 60 * 60_000;

// Reading a site takes a while, so the company is locked only once the answer is in.
export const checkSite = openAction(async ({ app, db: outer }, input) => {
  const { org, user } = await requireUser();
  app.limit(`website:${org.id}`, 20, HOUR);
  app.limit('website', 300, HOUR);
  const website = await checkWebsite(input.url);
  await outer.tx(async (db) => {
    const fresh = await lockOrg(db, org.id);
    await saveSettings(db, fresh, afterCheck(settingsOf(fresh), website));
    await record(db, org.id, user.name, `Checked the website ${new URL(website.url).hostname}`);
  });
  redirect('/dashboard/website');
});

export const addFound = action(async ({ db, org, actor }) => {
  const { website, site } = settingsOf(org);
  if (!website || !isOwn(website, site)) throw new Refused('Check your own website first.');
  const n = await db.insert('vendors', website.vendors.flatMap((found) => {
    const v = VENDORS.find((x) => x.id === found.id);
    return v ? [{ id: newId('vn'), org_id: org.id, name: v.name, purpose: v.purpose, home: v.home, seen: found.url }] : [];
  }), 'on conflict (org_id, name) do nothing');
  if (!n) return { ok: 'They are already on your list.' };
  await record(db, org.id, actor, `Added ${plural(n, 'vendor')} from the website check`);
  return { ok: `${plural(n, 'vendor')} added. Open Vendors to fill in the rest.` };
});
