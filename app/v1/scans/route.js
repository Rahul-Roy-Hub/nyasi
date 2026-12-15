import { OPTIONS, orgBySecret, readJson, route } from '../../../lib/api.js';
import { importScan } from '../../../lib/map.js';

export { OPTIONS };
export const POST = route(async ({ app, request }) => {
  const org = await orgBySecret(app, request);
  const counts = await importScan(app.db, org, await readJson(request, 10_000_000));
  return { ...counts, review: `${app.baseUrl}/dashboard/map` };
}, 201);
