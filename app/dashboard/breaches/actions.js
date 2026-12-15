'use server';

import { redirect } from 'next/navigation';
import { action } from '../../../lib/act.js';
import { closeBreach, extend, getBreach, markSent, openBreach, saveBreach, settleCertin } from '../../../lib/breach.js';
import { Refused } from '../../../lib/consent.js';
import { fromLocalInput } from '../../../lib/util.js';

const find = async (db, org, id) => {
  const b = await getBreach(db, org.id, String(id));
  if (!b) throw new Refused('That breach was not found.', 404);
  return b;
};

export const start = action(async ({ db, org, actor }, input) => {
  const id = await openBreach(db, org, { title: input.title, practice: Boolean(input.practice), awareAt: fromLocalInput(input.aware), actor });
  redirect(`/dashboard/breaches/${id}`);
});
export const save = action(async ({ db, org, actor }, input) => ({ ok: await saveBreach(db, await find(db, org, input.id), input, actor) ? 'Saved. The drafts above are up to date.' : 'Nothing has changed.' }));
export const sent = action(async ({ db, org, actor }, input) => await markSent(db, org, await find(db, org, input.id), input.report, actor));
export const certin = action(async ({ db, org, actor }, input) => await settleCertin(db, await find(db, org, input.id), { skip: input.how === 'skip', reason: input.reason }, actor));
export const moreTime = action(async ({ db, org, actor }, input) => await extend(db, await find(db, org, input.id), fromLocalInput(input.until), actor));
export const close = action(async ({ db, org, actor }, input) => await closeBreach(db, org, await find(db, org, input.id), actor));
