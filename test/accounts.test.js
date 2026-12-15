import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCompany, joinCompany, memberOf } from '../lib/accounts.js';
import { settingsOf } from '../lib/db.js';
import { freshApp } from './helpers.js';

const asha = { id: 'user_asha', email: 'asha@chai.example', name: 'Asha' };

test('a new person gets their own company, once', async () => {
  const { app, db } = await freshApp();
  assert.equal(await joinCompany(app, asha), false);
  // Both at once, as a double click would send them.
  await Promise.all([createCompany(app, asha, { company: 'Test Co', name: 'Asha' }), createCompany(app, asha, { company: 'Second', name: 'Asha' })]);
  const { user, org } = await memberOf(db, asha.id);
  assert.deepEqual([user.email, org.name], [asha.email, 'Test Co']);
  assert.equal(org.slug, 'test-co-2', 'another company already has test-co');
  assert.equal(settingsOf(org).contactEmail, asha.email);
  assert.equal((await db.get('select count(*) as n from nyasi.users')).n, 1);
  assert.equal(await joinCompany(app, asha), true);
});

test('a company needs both names, and sign-up can be switched off', async () => {
  await assert.rejects(createCompany((await freshApp()).app, asha, { company: ' ', name: 'Asha' }), /Enter your company name/);
  await assert.rejects(createCompany((await freshApp({ allowSignup: false })).app, asha, { company: 'A', name: 'B' }), /switched off/);
});

test('only the demo lets a stranger into the company that is there', async () => {
  assert.equal(await joinCompany((await freshApp()).app, asha), false);
  const { app, db, org } = await freshApp({ demo: true });
  assert.equal(await joinCompany(app, asha), true);
  assert.equal((await memberOf(db, asha.id)).org.id, org.id);
});
