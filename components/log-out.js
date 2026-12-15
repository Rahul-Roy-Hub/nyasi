'use client';

import { useClerk } from '@clerk/nextjs';

/** Ends the Clerk session. `render` lets the sidebar use its own button. */
export function LogOut({ render: As = 'button', ...rest }) {
  const { signOut } = useClerk();
  return <As type="button" onClick={() => signOut({ redirectUrl: '/login' })} {...rest} />;
}
