'use server';

import { redirect } from 'next/navigation';
import { action } from '../../../lib/act.js';
import { Refused } from '../../../lib/consent.js';
import { record } from '../../../lib/db.js';
import { closeRequest, confirmRequest, createRequest, getRequest, heldBack, scheduleRest, setStep } from '../../../lib/requests.js';
import { now } from '../../../lib/util.js';

const find = async (db, org, id) => {
  const r = await getRequest(db, org.id, String(id));
  if (!r) throw new Refused('That request was not found.', 404);
  return r;
};

export const addRequest = action(async ({ app, db, org, actor }, input) => {
  if (!input.email?.trim() && !input.person?.trim()) throw new Refused('Enter an email address or an account ID, so you know who this is.');
  if (!input.checked) throw new Refused('Check who the person is first, then tick the box.');
  const { id } = await createRequest(db, org, input, { baseUrl: app.baseUrl, verifiedBy: actor });
  redirect(`/dashboard/requests/${id}`);
});

export const confirmPerson = action(async ({ db, org, actor }, input) => await confirmRequest(db, org, await find(db, org, input.id), actor));

export const updateStep = action(async ({ db, org }, input) => await setStep(db, await find(db, org, input.id), input.step, input.status, { reason: input.reason, eraseOn: input.until }));

export const scheduleAll = action(async ({ db, org }, input) => await scheduleRest(db, await find(db, org, input.id)));

export const answerRequest = action(async ({ db, org, actor }, input) => {
  await closeRequest(db, org, await find(db, org, input.id), { outcome: input.outcome, reply: input.reply, actor });
});

export const markDeleted = action(async ({ db, org, actor }, input) => {
  const step = (await heldBack(db, org.id)).find((s) => s.id === input.step);
  if (!step) throw new Refused('That deletion is no longer waiting.', 404);
  await db.run('update nyasi.request_steps set erased_at = ? where id = ?', now(), step.id);
  await record(db, org.id, actor, `${step.title}, held back for request ${step.ref}: deleted`);
});
