import assert from 'node:assert/strict';
import { test } from 'node:test';
import { certinDue, closeBreach, draft, extend, fullDue, getBreach, markSent, openBreach, saveBreach, settleCertin, timeline } from '../lib/breach.js';
import { recordDecision } from '../lib/consent.js';
import { saveSettings } from '../lib/db.js';
import { importScan, liveStores, openFindings, stores, suggestSql, vendors } from '../lib/map.js';
import { createReport, evaluate, linkFor, nextSteps, openReport } from '../lib/readiness.js';
import { byConfirmToken, closeRequest, confirmRequest, createRequest, draftReply, getRequest, heldBack, purgeOldRequests, scheduleRest, setStep } from '../lib/requests.js';
import { HOUR, addDays, addHours, addMonths, fromLocalInput, isoDay, localInput, now } from '../lib/util.js';
import { LOOKS, afterCheck, ownCheck } from '../lib/website.js';
import { BREACH_FIELDS, REQUIREMENTS } from '../law/requirements.js';
import { forUpload, scan } from '../scanner/scan.js';
import { addOrg, freshApp, withNotice } from './helpers.js';

const shop = forUpload(await scan('examples/chai-shop'));
const withMap = async () => { const x = await withNotice(); await importScan(x.db, x.org, structuredClone(shop)); return x; };

// ---------------------------------------------------------------- Data map
test('scanning again keeps your own edits and notices fixed problems', async () => {
  const x = await withMap();
  const before = (await openFindings(x.db, x.org.id)).length;
  const [s] = await stores(x.db, x.org.id);
  await x.db.run('update nyasi.stores set retention_months = 36 where id = ?', s.id);
  await x.db.run("update nyasi.fields set status = 'dismissed' where id = ?", s.fields[0].id);
  await x.db.run("update nyasi.vendors set country = 'India' where name = ?", (await vendors(x.db, x.org.id))[0].name);

  const next = structuredClone(shop);
  next.findings.pop();
  for (const f of next.findings) f.line += 4;
  const counts = await importScan(x.db, x.org, next);
  assert.deepEqual(counts, { stores: 0, fields: 0, fixed: 1 });
  assert.equal((await openFindings(x.db, x.org.id)).length, before - 1);
  const again = (await stores(x.db, x.org.id)).find((y) => y.id === s.id);
  assert.equal(again.retention_months, 36);
  assert.equal(again.fields.find((f) => f.id === s.fields[0].id).status, 'dismissed');
  assert.equal((await vendors(x.db, x.org.id))[0].country, 'India');
});

test('a table that left the schema leaves the map, one added by hand stays', async () => {
  const x = await withMap();
  await x.db.run("insert into nyasi.stores (id, org_id, name, source, format) values ('h', ?, 'Sheet', 'Added by hand', 'Added by hand')", x.org.id);
  const next = structuredClone(shop);
  const gone = next.tables.shift().name;
  await importScan(x.db, x.org, next);
  const names = (await stores(x.db, x.org.id)).map((s) => s.name);
  assert.ok(!names.includes(gone));
  assert.ok(names.includes('Sheet'));
});

test('each repository is compared only with its own last scan', async () => {
  const x = await withMap();
  const before = { stores: (await stores(x.db, x.org.id)).length, findings: (await openFindings(x.db, x.org.id)).length };
  const second = { ...structuredClone(shop), project: 'admin-panel', findings: shop.findings.slice(0, 1), tables: [{ ...shop.tables[0], fields: [] }, { ...shop.tables[0], name: 'staff' }] };
  await importScan(x.db, x.org, second);
  assert.equal((await stores(x.db, x.org.id)).length, before.stores + 1);
  assert.equal((await openFindings(x.db, x.org.id)).length, before.findings + 1);
  assert.ok((await stores(x.db, x.org.id)).find((s) => s.name === shop.tables[0].name).fields.length > 0);
  await importScan(x.db, x.org, { ...second, tables: [], findings: [] });
  assert.equal((await stores(x.db, x.org.id)).length, before.stores);
  assert.equal((await openFindings(x.db, x.org.id)).length, before.findings);
});

test('suggested queries quote names and leave out login secrets', () => {
  const store = { name: 'User Data', format: 'SQL', person_key: 'id', fields: [{ name: 'email', category: 'contact' }, { name: 'password_hash', category: 'credentials' }, { name: 'ref', category: 'link' }] };
  assert.equal(suggestSql(store, 'read'), 'SELECT email FROM "User Data" WHERE id = :person_id;');
  assert.equal(suggestSql(store, 'erase'), 'DELETE FROM "User Data" WHERE id = :person_id;');
  assert.equal(suggestSql({ ...store, format: 'Mongoose' }, 'read'), null);
});

// ---------------------------------------------------------------- Requests
const ask = (x, input, how = { baseUrl: x.app.baseUrl }) => createRequest(x.db, x.org, { email: 'Meera@Example.com', ...input }, how);
const load = (x, id) => getRequest(x.db, x.org.id, id);

test('a public request waits until the person confirms it', async () => {
  const x = await withMap();
  const { id } = await ask(x, { type: 'access' });
  assert.equal((await load(x, id)).status, 'unverified');
  await assert.rejects(async () => closeRequest(x.db, x.org, await load(x, id), { reply: 'Hello', actor: 'A' }), /Confirm who/);
  const [mail] = await x.db.all('select * from nyasi.outbox');
  assert.equal(mail.to_email, 'meera@example.com');
  const token = mail.body.match(/\/confirm\/([\w-]+)/)[1];
  assert.equal(await byConfirmToken(x.db, x.org, 'wrong'), undefined);
  assert.equal(await byConfirmToken(x.db, await addOrg(x.app, 'Other'), token), undefined);
  await confirmRequest(x.db, x.org, await byConfirmToken(x.db, x.org, token));
  assert.equal((await load(x, id)).status, 'open');
});

test('requests need the details that make them answerable', async () => {
  const x = await withMap();
  await assert.rejects(() => ask(x, { type: 'access', email: 'nope' }), /valid email/);
  await assert.rejects(() => ask(x, { type: 'correction' }), /what is wrong/);
  await assert.rejects(() => ask(x, { type: 'nomination' }), /nominating/);
  await assert.rejects(() => ask(x, { type: 'everything' }), /Choose what/);
});

test('erasure: every store and vendor is settled, and kept data gets a deletion date', async () => {
  const x = await withMap();
  const { id } = await ask(x, { type: 'erasure' }, { baseUrl: x.app.baseUrl, verifiedBy: 'Asha' });
  let r = await load(x, id);
  assert.equal(r.steps.length, (await liveStores(x.db, x.org.id)).length + (await vendors(x.db, x.org.id)).length);
  const shortest = addMonths(now(), 12).slice(0, 10);
  assert.ok(r.steps.every((s) => s.erase_on.slice(0, 10) >= shortest));
  await assert.rejects(() => closeRequest(x.db, x.org, r, { reply: 'Done', actor: 'A' }), /steps left/);

  const [first, ...rest] = r.steps;
  await assert.rejects(() => setStep(x.db, r, first.id, 'kept', { reason: '', eraseOn: '2028-01-01' }), /Say why/);
  await assert.rejects(() => setStep(x.db, r, first.id, 'kept', { reason: 'Tax', eraseOn: '2028-13-45' }), /Choose the date/);
  await setStep(x.db, r, first.id, 'kept', { reason: 'Tax law', eraseOn: '2028-01-01' });
  for (const s of rest) await setStep(x.db, r, s.id, 'done');
  r = await load(x, id);
  const reply = await draftReply(x.db, x.org, r);
  assert.match(reply, /On 1 Jan 2028: Postal address, PIN code or city\. Reason: Tax law/);
  assert.match(reply, /privacy@test\.example/);
  await closeRequest(x.db, x.org, r, { outcome: 'done', reply, actor: 'Asha' });
  assert.equal((await load(x, id)).status, 'done');
  assert.equal((await x.db.get('select count(*) as n from nyasi.outbox')).n, 1);
  assert.equal((await heldBack(x.db, x.org.id)).length, 1);

  // The request record itself stays until the data it promised to delete is gone.
  assert.equal(await purgeOldRequests(x.db, x.org, addMonths(now(), 90)), 0);
  await x.db.run('update nyasi.request_steps set erased_at = ? where id = ?', now(), first.id);
  assert.equal(await purgeOldRequests(x.db, x.org, addMonths(now(), 90)), 1);
  assert.equal((await load(x, id)).email, null);
});

test('erasure: everything left can be scheduled at once', async () => {
  const x = await withMap();
  await x.db.run("update nyasi.stores set retention_months = 96, retention_reason = 'Tax law' where name = 'orders'");
  const { id } = await ask(x, { type: 'erasure' }, { verifiedBy: 'Asha' });
  await setStep(x.db, await load(x, id), (await load(x, id)).steps[0].id, 'done');
  await scheduleRest(x.db, await load(x, id));
  const r = await load(x, id);
  assert.deepEqual([...new Set(r.steps.map((s) => s.status))], ['done', 'kept']);
  const orders = r.steps.find((s) => s.title === 'Delete from orders');
  assert.equal(orders.erase_on.slice(0, 10), isoDay(addMonths(r.created_at, 96)));
  assert.equal(orders.reason, 'Tax law');
  assert.equal((await heldBack(x.db, x.org.id)).length, r.steps.length - 1);
});

test('a reply with unfilled gaps cannot go out', async () => {
  const x = await withMap();
  const { id } = await ask(x, { type: 'grievance', details: 'Too many messages' }, { verifiedBy: 'Asha' });
  let r = await load(x, id);
  await setStep(x.db, r, r.steps[0].id, 'done');
  r = await load(x, id);
  await assert.rejects(async () => closeRequest(x.db, x.org, r, { reply: await draftReply(x.db, x.org, r), actor: 'A' }), /gaps/);
  await assert.rejects(() => setStep(x.db, r, 'nope', 'done'), /not found/);
});

// ---------------------------------------------------------------- Breaches
const facts = Object.fromEntries(BREACH_FIELDS.map((f) => [f.id, `About ${f.id}`]));

test('a breach runs through every report in order', async () => {
  const x = await withNotice();
  const aware = addHours(now(), -10);
  const id = await openBreach(x.db, x.org, { title: 'Export leaked', practice: true, awareAt: aware, actor: 'Asha' });
  const b = () => getBreach(x.db, x.org.id, id);
  assert.equal(Date.parse(fullDue(await b())) - Date.parse(aware), 72 * HOUR);
  assert.equal(Date.parse(certinDue(await b())) - Date.parse(aware), 6 * HOUR);
  assert.match(draft(x.org, await b(), 'users'), /PRACTICE ONLY[\s\S]*\[still to fill in\]/);
  await assert.rejects(async () => markSent(x.db, x.org, await b(), 'board', 'A'), /Fill in "What happened"/);
  await assert.rejects(async () => saveBreach(x.db, await b(), { people: 'lots' }, 'A'), /digits/);
  assert.equal(await saveBreach(x.db, await b(), { ...facts, people: '1200' }, 'Asha'), true);
  assert.equal(await saveBreach(x.db, await b(), facts, 'Asha'), false);
  await assert.rejects(async () => markSent(x.db, x.org, await b(), 'full', 'A'), /first report/);
  await markSent(x.db, x.org, await b(), 'board', 'A');
  await assert.rejects(async () => markSent(x.db, x.org, await b(), 'full', 'A'), /Tell the affected people first/);
  await assert.rejects(async () => extend(x.db, await b(), addHours(aware, 50), 'A'), /later than/);
  await extend(x.db, await b(), addHours(aware, 100), 'A');
  await markSent(x.db, x.org, await b(), 'users', 'A');
  assert.match(draft(x.org, await b(), 'full'), /1,200 people told on/);
  await markSent(x.db, x.org, await b(), 'full', 'A');
  await assert.rejects(async () => closeBreach(x.db, x.org, await b(), 'A'), /CERT-In/);
  await settleCertin(x.db, await b(), { skip: true, reason: 'Practice' }, 'A');
  await closeBreach(x.db, x.org, await b(), 'A');
  assert.ok((await b()).closed_at);
  assert.equal((await timeline(x.db, id)).length, 8);
  await assert.rejects(async () => saveBreach(x.db, await b(), { nature: 'x' }, 'A'), /closed/);
});

test('a breach cannot be found in the future', async () => {
  const x = await withNotice();
  await assert.rejects(() => openBreach(x.db, x.org, { title: 'x', awareAt: addHours(now(), 2), actor: 'A' }), /future/);
  await assert.rejects(() => openBreach(x.db, x.org, { title: 'x', awareAt: null, actor: 'A' }), /when you found out/);
});

test('India time goes in and out of forms unchanged', () => {
  assert.equal(fromLocalInput('2027-05-13T00:30'), '2027-05-12T19:00:00.000Z');
  assert.equal(localInput('2027-05-12T19:00:00.000Z'), '2027-05-13T00:30');
  assert.equal(isoDay('2027-05-12T19:00:00.000Z'), '2027-05-13');
  assert.equal(fromLocalInput('soon'), null);
});

// ---------------------------------------------------------------- Readiness
const stateOf = async (x, id) => (await evaluate(x.db, x.app.masterKey, x.org)).results.find((r) => r.id === id);

test('every requirement gets a result, and an empty workspace is not called ready', async () => {
  const x = await freshApp();
  const r = await evaluate(x.db, x.app.masterKey, x.org);
  assert.equal(r.results.length, REQUIREMENTS.length);
  assert.ok(r.results.every((y) => ['met', 'partial', 'gap', 'na'].includes(y.status) && y.note !== undefined));
  assert.ok(r.totals.met < r.totals.total / 4, `${r.totals.met} of ${r.totals.total}`);
  assert.equal(nextSteps(r)[0].id, 'map.inventory');
});

test('a statement cannot hide what the scanner found', async () => {
  const x = await withMap();
  await x.db.run("insert into nyasi.declarations values (?, 'security.protect', 'met', 'All encrypted', 'Asha', ?)", x.org.id, now());
  assert.equal((await stateOf(x, 'security.protect')).status, 'partial');
  await x.db.run("update nyasi.findings set status = 'fixed'");
  assert.equal((await stateOf(x, 'security.protect')).status, 'met');
  assert.equal((await stateOf(x, 'security.protect')).source, 'declared');
});

/** A saved website check in which everything is fine, apart from what is given. */
const siteCheck = (changes = {}, more = {}) => ({ url: 'https://tea.example.org/', at: now(), pages: [], unread: [], outside: [], forms: [], vendors: [], thin: false,
  results: LOOKS.map(({ id }) => ({ id, status: changes[id] || 'met', note: '', where: [] })), ...more });

test('a website check shows up in what is missing', async () => {
  const x = await freshApp();
  const before = await evaluate(x.db, x.app.masterKey, x.org);
  await saveSettings(x.db, x.org, { website: siteCheck({ notice: 'gap', board: 'gap', trackers: 'gap', secure: 'gap' }, { forms: [{ url: 'https://tea.example.org/', data: ['Name', 'Email address'], high: [] }], vendors: [{ id: 'razorpay', name: 'Razorpay', how: 'page', url: 'https://tea.example.org/' }] }) });
  const r = Object.fromEntries((await evaluate(x.db, x.app.masterKey, x.org)).results.map((y) => [y.id, y]));
  assert.match(r['map.inventory'].note, /Forms on tea\.example\.org ask for: Name and Email address\./);
  assert.match(r['consent.notice'].note, /saw none on tea\.example\.org/);
  assert.match(r['consent.links'].note, /covers taking back consent and people’s rights, but does not mention complaints to the Board/);
  assert.deepEqual([r['consent.affirmative'].status, linkFor(r['consent.affirmative'])], ['gap', '/dashboard/website']);
  assert.match(r['vendors.contract'].note, /uses Razorpay/);
  assert.equal(r['consent.withdraw'].status, 'partial');
  assert.match(r['security.protect'].note, /without encryption/);
  const after = await evaluate(x.db, x.app.masterKey, x.org);
  assert.equal(after.totals.met, before.totals.met, 'a website alone never puts anything in place');
});

test('a website can lower a result, and linking to the request page settles it', async () => {
  const x = await withNotice();
  await recordDecision(x.db, x.app.masterKey, x.org, { person: 'u', version: 1, decisions: { offers: true } });
  await x.db.run("insert into nyasi.declarations values (?, 'security.protect', 'met', 'All encrypted', 'Asha', ?)", x.org.id, now());
  const all = async () => Object.fromEntries((await evaluate(x.db, x.app.masterKey, x.org)).results.map((y) => [y.id, y.status]));
  const keys = ['consent.affirmative', 'rights.contact', 'rights.period', 'security.protect'];
  assert.deepEqual(keys.map(((a) => (k) => a[k])(await all())), ['met', 'met', 'met', 'met']);
  await saveSettings(x.db, x.org, { website: siteCheck({ preticked: 'gap', contact: 'gap', period: 'gap', secure: 'gap' }) });
  assert.deepEqual(keys.map(((a) => (k) => a[k])(await all())), ['gap', 'partial', 'partial', 'partial']);
  await saveSettings(x.db, x.org, { website: siteCheck({ contact: 'gap', period: 'gap' }), portalLinked: true });
  assert.deepEqual(keys.map(((a) => (k) => a[k])(await all())), ['met', 'met', 'met', 'met']);
  await saveSettings(x.db, x.org, { website: siteCheck(Object.fromEntries(LOOKS.map((l) => [l.id, 'unsure']))), portalLinked: false });
  assert.deepEqual(keys.map(((a) => (k) => a[k])(await all())), ['met', 'met', 'met', 'met'], 'not being able to check counts for nothing');
});

test('only the company’s own site counts, and only for a while', async () => {
  const mine = siteCheck({ notice: 'gap' });
  const other = siteCheck({ trackers: 'gap' }, { url: 'https://www.rival.example.net/' });
  const base = { site: '', website: null, ownWebsite: null };
  assert.equal(ownCheck(base), null);
  const first = { ...base, ...afterCheck(base, mine) };
  assert.deepEqual([first.site, ownCheck(first).host, ownCheck(first).count('gap')], ['https://tea.example.org', 'tea.example.org', 1]);
  const looked = { ...first, ...afterCheck(first, other) };
  assert.equal(looked.website.url, other.url, 'the page shows what was just checked');
  assert.equal(ownCheck(looked).host, 'tea.example.org', 'the Overview keeps the company’s own');
  const twice = { ...looked, ...afterCheck(looked, other) };
  assert.equal(ownCheck(twice).host, 'tea.example.org');
  const again = { ...twice, ...afterCheck(twice, siteCheck()) };
  assert.deepEqual([again.ownWebsite, ownCheck(again).count('gap')], [null, 0]);
  // Saved before Settings named a site, as the first version did
  const old = { ...base, website: mine };
  assert.equal(ownCheck({ ...old, ...afterCheck(old, other) }).host, 'tea.example.org');
  for (const site of ['https://tea.example.org', 'https://www.tea.example.org', 'https://app.tea.example.org', 'tea.example.org']) assert.ok(ownCheck({ ...old, site }), site);
  for (const site of ['https://rival.example.net', 'https://tea.example.org.evil.example', 'https://notea.example.org']) assert.equal(ownCheck({ ...old, site }), null, site);
  assert.equal(ownCheck(old, Date.now() + 91 * 86_400_000), null, 'too old to rely on');
});

test('consent counts as proven only with an intact log', async () => {
  const x = await withNotice();
  assert.equal((await stateOf(x, 'consent.proof')).status, 'gap');
  await recordDecision(x.db, x.app.masterKey, x.org, { person: 'u', version: 1, decisions: { offers: true } });
  assert.equal((await stateOf(x, 'consent.proof')).status, 'met');
  await x.db.run('drop trigger consent_log_fixed on nyasi.consent_log');
  await x.db.run("update nyasi.consent_log set payload = '{}'");
  assert.equal((await stateOf(x, 'consent.proof')).status, 'gap');
});

test('withdrawal rests on the company’s word, and the report says so', async () => {
  const x = await withNotice();
  await recordDecision(x.db, x.app.masterKey, x.org, { person: 'u', version: 1, decisions: { offers: true } });
  assert.equal((await stateOf(x, 'consent.withdraw')).status, 'partial');
  await saveSettings(x.db, x.org, { withdrawalsHandled: true });
  const r = await stateOf(x, 'consent.withdraw');
  assert.deepEqual([r.status, r.source], ['met', 'declared']);
});

test('a shared report is frozen, counted and can be switched off', async () => {
  const x = await withMap();
  const token = await createReport(x.db, x.app.masterKey, x.org, { label: 'Acme', days: 7 });
  await x.db.run('delete from nyasi.vendors');
  assert.ok((await openReport(x.db, token)).snapshot.vendors.length > 0);
  assert.equal((await x.db.get('select views from nyasi.reports')).views, 1);
  assert.ok(!(await x.db.get('select token_hash from nyasi.reports')).token_hash.includes(token));
  assert.equal(await openReport(x.db, 'wrong'), null);
  await x.db.run('update nyasi.reports set expires_at = ?', addHours(now(), -1));
  assert.equal(await openReport(x.db, token), null);
});

test('housekeeping runs for every company', async () => {
  const x = await withNotice();
  await addOrg(x.app, 'Second');
  await x.app.housekeeping();
});

test('a request nobody confirms is cleared after 30 days, along with its email', async () => {
  const x = await withMap();
  const { id } = await createRequest(x.db, x.org, { type: 'access', email: 'stranger@example.com', details: 'All of it' }, { baseUrl: 'http://kit.test' });
  const token = (await x.db.get('select body from nyasi.outbox')).body.match(/confirm\/([\w-]+)/)[1];
  assert.equal(await purgeOldRequests(x.db, x.org, addDays(now(), 29)), 0);
  assert.ok(await byConfirmToken(x.db, x.org, token));
  assert.equal(await purgeOldRequests(x.db, x.org, addDays(now(), 31)), 1);
  const r = await load(x, id);
  assert.deepEqual([r.email, r.details, r.status], [null, null, 'unverified']);
  assert.equal(await byConfirmToken(x.db, x.org, token), undefined);
  assert.equal((await x.db.get('select count(*) as n from nyasi.outbox')).n, 0);
  await assert.rejects(() => confirmRequest(x.db, x.org, r, 'Asha'), /not confirmed in time/);
});

test('a damaged scan file is refused, and nothing from it is kept', async () => {
  const x = await withNotice();
  const good = { kind: 'nyasi-scan', project: 'p', tables: [{ name: 'users', fields: [] }], vendors: [], findings: [] };
  for (const bad of [{ tables: [null] }, { tables: [{ name: 'a' }, { name: 'b', fields: [null] }] }, { tables: [{ name: 'a', fields: 'x' }] }, { vendors: ['x'] }, { vendors: [{ name: 'a', seen: 5 }] }, { findings: [null] }]) {
    await assert.rejects(() => importScan(x.db, x.org, { ...good, ...bad }), (e) => e.name === 'Refused' && /damaged/.test(e.message), JSON.stringify(bad));
  }
  assert.equal((await x.db.get('select count(*) as n from nyasi.stores')).n, 0);
});
