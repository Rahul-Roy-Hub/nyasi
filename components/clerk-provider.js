'use client';

import { ClerkProvider } from '@clerk/nextjs';
import { shadcn } from '@clerk/ui/themes';

// Clerk's shadcn theme reads our colours. Here --input is the colour of a box's edge, so the
// inside of each box is set apart.
const LOOK = {
  theme: shadcn, variables: { colorInput: 'var(--background)' },
  elements: { input: 'border border-input/60 bg-background dark:bg-background shadow-none', otpCodeFieldInput: 'border border-input/60 bg-background', socialButtonsBlockButton: 'border border-input/55 shadow-none', cardBox: 'shadow-sm border border-border' },
};
// The same words as the rest of the site, which says "log in".
const WORDS = {
  signIn: { start: { title: 'Log in', subtitle: 'Use the account you made for Nyasi.', actionLink: 'Create an account' } },
  signUp: { start: { title: 'Create an account', subtitle: 'Next, you will name your company.', actionLink: 'Log in' } },
};

// Moving between pages brings a new security code, but the browser goes on checking against
// the one the first page came with. So the first is kept until a full reload.
let first;
const keep = (nonce) => (typeof window === 'undefined' ? nonce : (first ??= nonce));

export function Clerk({ nonce, children }) {
  return (
    <ClerkProvider telemetry={false} nonce={keep(nonce)} appearance={LOOK} localization={WORDS}
      signInUrl="/login" signUpUrl="/signup" afterSignOutUrl="/login" signInFallbackRedirectUrl="/dashboard" signUpFallbackRedirectUrl="/dashboard">
      {children}
    </ClerkProvider>
  );
}
