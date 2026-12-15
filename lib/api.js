// Shared pieces of the JSON API under /v1. Uses only standard Request and Response,
// so the tests can call the routes without starting Next.js.

import { getApp, ipOf } from './app.js';
import { ANON, Refused, isRefused } from './consent.js';
import { settingsOf } from './db.js';
import { now, orgKeys, sameText, sha256, signUser } from './util.js';

export const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-max-age': '86400' };
const send = (data, status) => Response.json(data, { status, headers: { ...CORS, 'cache-control': 'no-store' } });
export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

/** Wraps a handler: JSON in, JSON out, problems as { error }. */
export const route = (handler, status = 200) => async (request) => {
  const app = getApp();
  try {
    return send(await handler({ app, request, url: new URL(request.url), ip: ipOf(app, request.headers) }), status);
  } catch (err) {
    if (isRefused(err)) return send({ error: err.message }, err.status);
    console.error(`${request.method} ${new URL(request.url).pathname}`, err);
    return send({ error: 'Something went wrong on our side. Try again in a moment.' }, 500);
  }
};

export async function readJson(request, max = 20_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body || []) {
    size += chunk.length;
    if (size > max) throw new Refused('That is too large to send.', 413);
    chunks.push(chunk);
  }
  try {
    const v = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (v && typeof v === 'object' && !Array.isArray(v)) return v;
  } catch { /* same answer either way */ }
  throw new Refused('The request is not valid JSON.');
}

export async function orgByKey({ db }, key) {
  const org = typeof key === 'string' && await db.get('select * from nyasi.orgs where public_key = ?', key);
  if (!org) throw new Refused('Unknown key. Copy it again from Consent, then Install.', 401);
  return org;
}
export async function orgBySecret({ db }, request) {
  const key = (request.headers.get('authorization') || '').match(/^Bearer (sk_[\w-]+)$/)?.[1];
  const org = key && await db.get(`with k as (update nyasi.secret_keys set used_at = ? where hash = ? and revoked_at is null returning org_id)
    select o.* from nyasi.orgs o join k on k.org_id = o.id`, now(), sha256(key));
  if (!org) throw new Refused('Missing or invalid secret key.', 401);
  return org;
}

/** A site list is optional. When set, browsers on other sites are turned away. */
export function checkOrigin(app, org, request) {
  const { origins } = settingsOf(org);
  const from = request.headers.get('origin');
  if (origins.length && from && from !== app.baseUrl && !origins.includes(from)) throw new Refused('This website is not on the allowed list in Settings.', 403);
}

/** Visitors use a random id nobody can guess. Signed-in people need a signature made with
    the identity secret, so a browser cannot read or change another person's choices. */
export function personOf({ masterKey }, org, { person, sig }) {
  if (typeof person === 'string' && ANON.test(person)) return { person, identity: 'visitor' };
  if (typeof person === 'string' && person && person.length <= 200 && typeof sig === 'string'
    && sameText(sig, signUser(orgKeys(masterKey, org.id, org.identity_round).identitySecret, person))) return { person, identity: 'signed' };
  throw new Refused('This person could not be confirmed. Check the signature from your server.', 403);
}
