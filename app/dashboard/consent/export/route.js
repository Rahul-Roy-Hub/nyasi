import { evidence } from '../../../../lib/consent.js';
import { record, whole } from '../../../../lib/db.js';
import { signedIn } from '../../../../lib/session.js';
import { isoDay, now } from '../../../../lib/util.js';

export async function GET(request) {
  const session = await signedIn();
  if (!session) return new Response('Log in first.', { status: 401 });
  const { app, db, org, user } = session;
  const entry = new URL(request.url).searchParams.get('entry');
  const person = entry && (await db.get('select person from nyasi.consent_log where org_id = ? and seq = ?', org.id, whole(entry)))?.person;
  if (entry && !person) return new Response('That entry does not exist, or its details have been cleared.', { status: 404 });
  await record(db, org.id, user.name, person ? 'Downloaded consent evidence for one person' : 'Downloaded the full consent log');
  return new Response(JSON.stringify(await evidence(db, app.masterKey, org, person), null, 2), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'content-disposition': `attachment; filename="consent-evidence-${isoDay(now())}.json"`, 'cache-control': 'no-store' },
  });
}
