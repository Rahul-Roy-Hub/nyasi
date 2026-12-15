// Which company a signed-in person belongs to. Clerk checks who they are. The database
// holds their Clerk ID, never a password.

import { Refused } from './consent.js';
import { record, saveSettings } from './db.js';
import { newId, newToken, now } from './util.js';

/** { user, org } in one trip, or undefined for someone without a company. */
export const memberOf = (db, clerkId) => db.get('select to_json(u) as "user", to_json(o) as org from nyasi.users u join nyasi.orgs o on o.id = u.org_id where u.clerk_id = ?', clerkId);

const addUser = (db, orgId, person, name) =>
  db.run('insert into nyasi.users (id, clerk_id, org_id, email, name, created_at) values (?, ?, ?, ?, ?, ?) on conflict (clerk_id) do nothing',
    newId('us'), person.id, orgId, person.email, name || person.email, now());

/** Looks for a company for someone who has signed in for the first time. True if there is one. */
export async function joinCompany({ db, demo }, person) {
  if (await memberOf(db, person.id)) return true;
  // The demo has one made-up company, and everyone who signs in may look around it.
  const org = demo && await db.get('select id from nyasi.orgs order by created_at limit 1');
  if (org) await addUser(db, org.id, person, person.name);
  return Boolean(org);
}

export async function createCompany({ db: outer, allowSignup }, person, input) {
  if (!allowSignup) throw new Refused('New accounts are switched off on this server.');
  const company = (input.company || '').trim().slice(0, 120);
  const name = (input.name || '').trim().slice(0, 120);
  if (!company || !name) throw new Refused('Enter your company name and your own name.');
  const base = company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'company';
  await outer.tx(async (db) => {
    // One new company at a time, so a double click makes one, and no two get the same address.
    await db.get("select pg_advisory_xact_lock(hashtext('nyasi new company'))");
    if (await memberOf(db, person.id)) return;
    let slug = base;
    for (let n = 2; await db.get('select 1 as x from nyasi.orgs where slug = ?', slug); n++) slug = `${base}-${n}`;
    const org = { id: newId('og'), settings: '{}' };
    await db.run('insert into nyasi.orgs (id, name, slug, created_at, public_key) values (?, ?, ?, ?, ?)', org.id, company, slug, now(), `pk_${newToken()}`);
    await saveSettings(db, org, { contactName: name, contactEmail: person.email });
    await addUser(db, org.id, person, name);
    await record(db, org.id, name, 'Created the workspace');
  });
}
