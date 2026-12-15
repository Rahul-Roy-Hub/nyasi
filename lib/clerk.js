// Whether Clerk is set up, and the address its login screens load from. The address is
// written inside the publishable key.

const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || '';
export const hasClerk = Boolean(key && process.env.CLERK_SECRET_KEY);
export const clerkHost = hasClerk ? atob(key.split('_')[2]).replace(/\$$/, '') : '';
