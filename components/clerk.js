import { headers } from 'next/headers';
import { Bare } from '@/components/bare';
import { Clerk } from '@/components/clerk-provider';
import { Logo } from '@/components/kit';
import { hasClerk } from '@/lib/clerk.js';

/** Loads Clerk for the pages inside. Only the login pages and the dashboard use it, so nothing
    on the public pages reaches Clerk. */
export async function WithClerk({ children }) {
  return hasClerk ? <Clerk nonce={(await headers()).get('x-nonce')}>{children}</Clerk> : children;
}

/** The page around Clerk's own login card. Without keys it says what is missing. */
export function LoginPage({ children }) {
  if (!hasClerk) {
    return (
      <Bare top="Nyasi" brand title="Login is not set up yet" lead="Nyasi uses Clerk for accounts. It needs two keys from your Clerk app.">
        <ol className="grid list-decimal gap-2 pl-5">
          <li>Make a free app at <a className="link" href="https://dashboard.clerk.com">dashboard.clerk.com</a> and open its API keys page.</li>
          <li>Put <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and <code>CLERK_SECRET_KEY</code> in a file called <code>.env.local</code> in the Nyasi folder.</li>
          <li>Run <code>npm run build</code> and start Nyasi again.</li>
        </ol>
      </Bare>
    );
  }
  return (
    <main className="grid min-h-svh content-start justify-items-center gap-6 bg-sidebar px-3 py-8 sm:py-14">
      <p className="flex items-center gap-2.5 font-heading text-base font-semibold"><Logo />Nyasi</p>
      {children}
    </main>
  );
}
