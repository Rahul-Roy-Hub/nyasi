import { OPTIONS, orgByKey, route } from '../../../lib/api.js';
import { Refused, currentNotice } from '../../../lib/consent.js';

export { OPTIONS };
export const GET = route(async ({ app, url }) => {
  const notice = await currentNotice(app.db, (await orgByKey(app, url.searchParams.get('key'))).id);
  if (!notice) throw new Refused('No notice has been published yet.', 404);
  return { version: notice.version, hash: notice.hash, ...notice.content };
});
