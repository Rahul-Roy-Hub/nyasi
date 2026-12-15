import { OPTIONS, orgBySecret, readJson, route } from '../../../lib/api.js';
import { Refused } from '../../../lib/consent.js';
import { createRequest } from '../../../lib/requests.js';

export { OPTIONS };
/** A request made inside the company's own app by someone already signed in. */
export const POST = route(async ({ app, request }) => {
  const org = await orgBySecret(app, request);
  const input = await readJson(request);
  if (!input.user) throw new Refused('Send the user id as "user".');
  const { ref, due } = await createRequest(app.db, org, { ...input, person: String(input.user) }, { baseUrl: app.baseUrl, verifiedBy: 'Your app' });
  return { ref, due };
}, 201);
