import { OPTIONS, orgBySecret, readJson, route } from '../../../lib/api.js';
import { Refused, choicesOf, currentNotice } from '../../../lib/consent.js';

export { OPTIONS };
/** "May I use this person's data for this purpose right now?" */
export const POST = route(async ({ app, request }) => {
  const org = await orgBySecret(app, request);
  const { user, purpose } = await readJson(request, 5_000);
  const p = (await currentNotice(app.db, org.id))?.content.purposes.find((x) => x.key === purpose);
  if (!p) throw new Refused('That purpose is not in your live notice.', 404);
  if (p.basis !== 'consent') return { allowed: true, basis: p.basis };
  const d = (await choicesOf(app.db, org.id, String(user)))[purpose];
  return { allowed: Boolean(d?.granted && d.hash === p.hash), basis: 'consent', since: d?.at || null };
});
