'use server';

import { action } from '../../../lib/act.js';
import { Refused } from '../../../lib/consent.js';
import { record } from '../../../lib/db.js';
import { newId } from '../../../lib/util.js';

const clip = (v, n) => String(v ?? '').trim().slice(0, n);

export const saveVendor = action(async ({ db, org, actor }, input) => {
  const v = await db.get('select * from nyasi.vendors where id = ? and org_id = ?', clip(input.id, 60), org.id);
  if (!v) throw new Refused('That vendor is no longer listed.', 404);
  if (input.use === 'no' || input.use === 'yes') {
    await db.run('update nyasi.vendors set status = ? where id = ?', input.use === 'no' ? 'dismissed' : 'confirmed', v.id);
    await record(db, org.id, actor, input.use === 'no' ? `Marked ${v.name} as not used` : `Added ${v.name} back`);
    return;
  }
  await db.run("update nyasi.vendors set purpose = ?, country = ?, erasure = ?, contract = ?, security_clause = ?, status = 'confirmed' where id = ?",
    clip(input.purpose, 200), clip(input.country, 80) || null, clip(input.erasure, 500) || null, input.contract ? 1 : 0, input.security ? 1 : 0, v.id);
  await record(db, org.id, actor, `Updated vendor ${v.name}`);
  return { ok: 'Saved.' };
});

export const addVendor = action(async ({ db, org, actor }, input) => {
  const name = clip(input.name, 100);
  if (!name) throw new Refused('Enter the vendor’s name.');
  if (await db.get('select 1 as x from nyasi.vendors where org_id = ? and name = ?', org.id, name)) throw new Refused('This vendor is already listed.');
  await db.run("insert into nyasi.vendors (id, org_id, name, purpose, country, status) values (?, ?, ?, ?, ?, 'confirmed')", newId('vn'), org.id, name, clip(input.purpose, 200), clip(input.country, 80) || null);
  await record(db, org.id, actor, `Added vendor ${name}`);
  return { ok: `${name} added. Open it above to fill in the rest.` };
});
