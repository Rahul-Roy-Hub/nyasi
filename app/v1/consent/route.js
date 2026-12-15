import { OPTIONS, checkOrigin, orgByKey, orgBySecret, personOf, readJson, route } from '../../../lib/api.js';
import { Refused, currentNotice, recordDecision } from '../../../lib/consent.js';

export { OPTIONS };

// Choices recorded by the company's own server, for example after a phone call or when
// importing older records. The method is marked "server:" so it is never mistaken for
// something the person clicked.
async function fromServer(app, request, input) {
  const org = await orgBySecret(app, request);
  const user = typeof input.user === 'string' ? input.user.trim() : '';
  if (!user || user.length > 200) throw new Refused('Send the user id as "user".');
  const given = input.given_at ? new Date(input.given_at) : null;
  if (given && Number.isNaN(given.getTime())) throw new Refused('given_at is not a valid date.');
  return recordDecision(app.db, app.masterKey, org, {
    person: user, identity: 'server', version: input.version ?? (await currentNotice(app.db, org.id))?.version, language: input.language,
    decisions: input.decisions, method: `server:${String(input.method || 'unspecified').slice(0, 30)}`, givenAt: given?.toISOString(),
  });
}

export const POST = route(async ({ app, request, ip }) => {
  const input = await readJson(request);
  if (request.headers.get('authorization')) return { receipt: await fromServer(app, request, input) };
  const org = await orgByKey(app, input.key);
  app.limit(`consent:${ip}`, 60, 60_000);
  checkOrigin(app, org, request);
  return {
    receipt: await recordDecision(app.db, app.masterKey, org, {
      ...personOf(app, org, input), version: input.version, language: input.language, decisions: input.decisions, method: input.method === 'preferences' ? 'preferences' : 'notice',
    }),
  };
}, 201);
