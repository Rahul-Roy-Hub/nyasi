import { OPTIONS, checkOrigin, orgByKey, personOf, readJson, route } from '../../../lib/api.js';
import { choicesOf } from '../../../lib/consent.js';

export { OPTIONS };
export const POST = route(async ({ app, request, ip }) => {
  const input = await readJson(request, 5_000);
  const org = await orgByKey(app, input.key);
  // Asked on every page a signed-in person opens, and many phones share one address.
  app.limit(`state:${ip}`, 600, 60_000);
  checkOrigin(app, org, request);
  return { decisions: await choicesOf(app.db, org.id, personOf(app, org, input).person) };
});
