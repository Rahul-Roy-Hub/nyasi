import { OPTIONS, orgBySecret, route } from '../../../lib/api.js';
import { whole } from '../../../lib/db.js';

export { OPTIONS };
/** Every choice after a given entry. Poll it to pass withdrawals on to vendors. */
export const GET = route(async ({ app, request, url }) => {
  const org = await orgBySecret(app, request);
  const after = whole(url.searchParams.get('after'));
  const rows = await app.db.all('select seq, at, person, payload from nyasi.consent_log where org_id = ? and seq > ? order by seq limit 500', org.id, after);
  return {
    changes: rows.filter((r) => r.payload).map((r) => ({ seq: r.seq, at: r.at, person: r.person, decisions: JSON.parse(r.payload).decisions })),
    next: rows.at(-1)?.seq ?? after,
  };
});
