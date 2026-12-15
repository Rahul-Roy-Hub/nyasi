// The notice on its own page, for mobile WebViews and the preview. Plain HTML, so it
// opens fast on slow phones.
import { getApp } from '../../../lib/app.js';

export async function GET(_, { params }) {
  const { key } = await params;
  const known = /^pk_[\w-]+$/.test(key) && await getApp().db.get('select 1 as x from nyasi.orgs where public_key = ?', key);
  const body = known ? `<script type="module" src="/sdk/nyasi.js" data-nyasi-key="${key}" data-nyasi-mode="page"></script><noscript>Turn on JavaScript to see your choices.</noscript>` : '<p>This notice does not exist. The address may be mistyped.</p>';
  return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><title>Your data choices</title></head><body>${body}</body></html>`,
    { status: known ? 200 : 404, headers: { 'content-type': 'text/html; charset=utf-8' } });
}
