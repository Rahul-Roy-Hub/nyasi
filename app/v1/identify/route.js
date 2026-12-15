import { OPTIONS, checkOrigin, orgByKey, personOf, readJson, route } from '../../../lib/api.js';
import { ANON, Refused, choicesOf, linkPerson } from '../../../lib/consent.js';

export { OPTIONS };
export const POST = route(async ({ app, request, ip }) => {
  const input = await readJson(request, 5_000);
  const org = await orgByKey(app, input.key);
  app.limit(`identify:${ip}`, 60, 60_000);
  checkOrigin(app, org, request);
  const { person, identity } = personOf(app, org, { person: input.user, sig: input.sig });
  if (identity !== 'signed') throw new Refused('Send your own user id, not a visitor id.');
  if (typeof input.anon === 'string' && ANON.test(input.anon)) await linkPerson(app.db, app.masterKey, org, input.anon, person);
  return { decisions: await choicesOf(app.db, org.id, person) };
});
