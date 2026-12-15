// Wraps server actions. Next.js already checks that the request came from this site.

import { refresh } from 'next/cache';
import { headers } from 'next/headers';
import { getApp, ipOf } from './app.js';
import { isRefused } from './consent.js';
import { lockOrg } from './db.js';
import { requireUser } from './session.js';

// FormData to a plain object. Boxes that share a name become a list via form.getAll.
const read = (form) => Object.fromEntries([...form.entries()].filter(([k]) => !k.startsWith('$')));
const answer = async (fn) => {
  try { return (await fn()) || { ok: true }; } catch (err) {
    // Only messages written for the reader are shown. Anything else, redirects included, carries on.
    if (isRefused(err)) return { error: err.message };
    throw err;
  }
};

/** Saves everything the action did together, or nothing. Next.js throws to move to another
    page, which means the work is done, so that is saved first. */
async function saved(db, fn) {
  let leave;
  const result = await db.tx(async (t) => {
    try { return await fn(t); } catch (err) {
      if (!String(err?.digest).startsWith('NEXT_REDIRECT')) throw err;
      leave = err;
    }
  });
  if (leave) throw leave;
  return result;
}

/** For the dashboard: needs a signed-in user, then reloads the page's data. Changes to one
    company run one after the other, so a double click cannot send the same reply twice. */
export const action = (fn) => async (_, form) => {
  const { app, user, org: { id } } = await requireUser();
  try {
    const result = await answer(() => saved(app.db, async (db) => fn({ app, db, user, org: await lockOrg(db, id), actor: user.name }, read(form), form)));
    refresh();
    return result;
  } finally { app.sendMail(); }
};

/** For pages anyone can open. */
export const openAction = (fn) => async (_, form) => {
  const app = getApp();
  const ip = ipOf(app, await headers());
  return answer(() => fn({ app, db: app.db, ip }, read(form), form));
};
