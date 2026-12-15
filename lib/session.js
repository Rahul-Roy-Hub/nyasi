// Who is signed in. Clerk keeps the session; this finds the company that goes with it.

import { cache } from 'react';
import { auth, currentUser } from '@clerk/nextjs/server';
import { redirect } from 'next/navigation';
import { memberOf } from './accounts.js';
import { getApp } from './app.js';
import { hasClerk } from './clerk.js';

const clerkId = cache(async () => (hasClerk ? (await auth()).userId : null));

/** { app, db, user, org } or null. Looked up once per request. */
export const signedIn = cache(async () => {
  const id = await clerkId();
  const app = getApp();
  const member = id && await memberOf(app.db, id);
  return member ? { app, db: app.db, ...member } : null;
});

/** Someone with a login but no company yet goes to the welcome page. */
export async function requireUser() {
  const session = await signedIn();
  if (!session) redirect((await clerkId()) ? '/welcome' : '/login');
  return session;
}

/** The person's own details, straight from Clerk. */
export async function requirePerson() {
  if (!(await clerkId())) redirect('/login');
  const { id, fullName, primaryEmailAddress } = await currentUser();
  return { id, name: fullName || '', email: primaryEmailAddress?.emailAddress || '' };
}
