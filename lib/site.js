// The public site: only the home page and the website check, for anyone to try. It needs no
// login, database or keys. Vercel gets it by itself, because the full Nyasi needs a server
// that keeps running. PUBLIC_SITE=true or PUBLIC_SITE=false decides it by hand.

export const isPublicSite = ({ PUBLIC_SITE, VERCEL }) => (PUBLIC_SITE ? PUBLIC_SITE === 'true' : VERCEL === '1');
export const publicSite = isPublicSite(process.env);

/** Everything else in app/. On the public site these lead back to the home page. */
export const FULL_ONLY = ['login', 'signup', 'welcome', 'dashboard', 'p', 'c', 'report', 'v1'];
