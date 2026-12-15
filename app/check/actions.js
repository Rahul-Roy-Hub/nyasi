'use server';

import { headers } from 'next/headers';
import { isRefused } from '../../lib/consent.js';
import { publicChecker } from '../../lib/public-check.js';
import { publicSite } from '../../lib/site.js';
import { Result } from './result.js';

const check = publicChecker();

export async function checkPublicly(_, form) {
  if (!publicSite) return { error: 'Log in to check a website.' };
  // The last address is the one the server in front of this one saw for itself.
  const ip = ((await headers()).get('x-forwarded-for') || '').split(',').at(-1).trim() || 'unknown';
  try { return { below: <Result r={await check(form.get('url'), ip)} /> }; } catch (err) {
    if (isRefused(err)) return { error: err.message };
    throw err;
  }
}
