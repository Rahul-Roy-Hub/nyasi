// Runs once when the server starts: daily clean-up and the email queue.
export async function register() {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { publicSite } = await import('./lib/site.js');
  if (publicSite) return;
  const { getApp } = await import('./lib/app.js');
  const app = getApp();
  // The server starts even when the database is out of reach, and says why.
  const tidy = () => app.housekeeping().catch((err) => console.error('Database:', err.message));
  tidy();
  setInterval(tidy, 24 * 60 * 60 * 1000).unref();
  setInterval(() => app.sendMail(), 60 * 1000).unref();
}
