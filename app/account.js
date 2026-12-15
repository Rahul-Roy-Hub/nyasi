'use server';

import { redirect } from 'next/navigation';
import { createCompany } from '../lib/accounts.js';
import { openAction } from '../lib/act.js';
import { requirePerson } from '../lib/session.js';

export const startCompany = openAction(async ({ app }, input) => {
  const person = await requirePerson();
  app.limit(`company:${person.id}`, 10, 60 * 60_000);
  await createCompany(app, person, input);
  redirect('/dashboard');
});
