// A working demo with made-up data: the kit on http://localhost:4100 and a small shop
// that uses it on http://localhost:4200. Kept apart from your own workspace.
//
//   npm run demo             start, filling the demo database the first time
//   npm run demo -- --fresh  throw the demo data away and start again
//   npm run demo -- --built  use the production build (run npm run build first)

import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../lib/app.js';
import { openBreach, saveBreach, getBreach } from '../lib/breach.js';
import { linkPerson, publishNotice, recordDecision } from '../lib/consent.js';
import { record, saveSettings } from '../lib/db.js';
import { importScan } from '../lib/map.js';
import { closeRequest, confirmRequest, createRequest, draftReply, getRequest, setStep } from '../lib/requests.js';
import { addHours, newId, newToken, now, orgKeys } from '../lib/util.js';
import { forUpload, scan } from '../scanner/scan.js';
import { startShop } from './live-shop/server.js';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dataDir = join(root, 'data', 'demo');
const KIT = 'http://localhost:4100';
const SHOP = 'http://localhost:4200';

const PURPOSES = [
  { key: 'deliver-orders', basis: 'volunteered', needed: 1, items: ['Name', 'Phone number', 'Email address', 'Postal address', 'PIN code or city', 'Free text'], en: ['Deliver your order', 'Your chai reaches your door, and you get delivery updates.'], hi: ['आपका ऑर्डर पहुँचाना', 'आपकी चाय आपके घर पहुँचती है और आपको डिलीवरी की जानकारी मिलती है।', ['नाम', 'फ़ोन नंबर', 'ईमेल पता', 'डाक पता', 'पिन कोड या शहर', 'आपका लिखा संदेश']] },
  { key: 'tax-invoices', basis: 'legal', needed: 1, items: ['Name', 'Postal address'], en: ['Keep tax invoices', 'We keep invoices for as long as tax law requires.'], hi: ['टैक्स इनवॉइस रखना', 'कर कानून के अनुसार जितने समय ज़रूरी हो, हम इनवॉइस रखते हैं।', ['नाम', 'डाक पता']] },
  { key: 'whatsapp-offers', basis: 'consent', needed: 0, items: ['Name', 'Phone number'], en: ['Send offers on WhatsApp', 'New blends and discounts, about twice a month.'], hi: ['WhatsApp पर ऑफ़र भेजना', 'नई चाय और छूट की जानकारी, महीने में लगभग दो बार।', ['नाम', 'फ़ोन नंबर']] },
  { key: 'site-analytics', basis: 'consent', needed: 0, items: ['Search or browsing history', 'Browser details', 'IP address'], en: ['Improve this website', 'We see which pages people use, so we can fix the ones that do not work.'], hi: ['वेबसाइट को बेहतर बनाना', 'हम देखते हैं कि लोग कौन से पेज इस्तेमाल करते हैं, ताकि जो ठीक से काम नहीं करते उन्हें सुधार सकें।', ['खोज या ब्राउज़िंग की जानकारी', 'ब्राउज़र की जानकारी', 'आईपी पता']] },
];

async function fill({ db, masterKey, baseUrl }) {
  const id = newId('og');
  const who = 'Asha Menon';
  await db.run('insert into nyasi.orgs (id, name, slug, created_at, public_key) values (?, ?, ?, ?, ?)', id, 'Chai & Co', 'chai-and-co', now(), `pk_${newToken()}`);
  const org = await db.get('select * from nyasi.orgs where id = ?', id);
  await saveSettings(db, org, { site: SHOP, contactName: who, contactEmail: 'privacy@chaiandco.example', children: 'no', origins: [SHOP], portalLinked: true });
  await record(db, id, who, 'Created the workspace');

  await importScan(db, org, forUpload(await scan(join(root, 'examples', 'chai-shop'))));
  const stores = await db.all('select id, name from nyasi.stores where org_id = ? order by name', id);
  for (const s of stores.slice(0, -2)) {
    await db.run("update nyasi.fields set status = 'confirmed' where store_id = ?", s.id);
    await db.run('update nyasi.stores set retention_months = ?, retention_reason = ? where id = ?', /order|invoice|payment/i.test(s.name) ? 96 : 12, /order|invoice|payment/i.test(s.name) ? 'Tax law asks us to keep order records' : null, s.id);
  }
  const firms = await db.all('select id from nyasi.vendors where org_id = ? order by name limit 4', id);
  await db.update('vendors', firms.map((v, i) => ({ id: v.id, status: 'confirmed', contract: 1, security_clause: i % 2, country: i ? 'India' : 'United States', erasure: i < 2 ? 'Delete the contact in their dashboard' : null })));

  await db.insert('purposes', PURPOSES.map((p, i) => ({
    id: newId('pu'), org_id: id, key: p.key, basis: p.basis, needed: p.needed, items: JSON.stringify(p.items), position: i,
    words: JSON.stringify({ en: { title: p.en[0], service: p.en[1] }, hi: { title: p.hi[0], service: p.hi[1], items: p.hi[2] } }),
  })));
  await publishNotice(db, org, baseUrl);

  for (const [offers, analytics, language, user] of [[true, true, 'en', 'cust_1042'], [false, false, 'en'], [true, false, 'hi', 'cust_1057'], [false, true, 'en'], [true, true, 'hi'], [false, false, 'hi']]) {
    const person = `anon_${crypto.randomUUID()}`;
    await recordDecision(db, masterKey, org, { person, identity: 'visitor', version: 1, language, decisions: { 'whatsapp-offers': offers, 'site-analytics': analytics } });
    if (user) await linkPerson(db, masterKey, org, person, user);
  }
  await recordDecision(db, masterKey, org, { person: 'cust_1057', identity: 'signed', version: 1, language: 'hi', method: 'preferences', decisions: { 'whatsapp-offers': false } });

  const ask = async (input, by) => getRequest(db, id, (await createRequest(db, org, input, { baseUrl, verifiedBy: by })).id);
  const fix = await ask({ type: 'correction', email: 'ravi@example.com', person: 'cust_1042', details: 'My flat number is 12B, not 21B.' }, who);
  for (const s of fix.steps) await setStep(db, fix, s.id, 'done');
  await closeRequest(db, org, await getRequest(db, id, fix.id), { outcome: 'done', actor: who, reply: (await draftReply(db, org, fix)).replace('[fill in what changed]', 'Your flat number is now 12B.') });
  await confirmRequest(db, org, await ask({ type: 'erasure', email: 'meera@example.com', person: 'cust_1057', details: 'Please close my account and delete everything.' }));
  await ask({ type: 'access', email: 'farhan@example.com' });

  const breach = await openBreach(db, org, { title: 'Order export shared with the wrong partner', practice: true, awareAt: addHours(now(), -5), actor: who });
  await saveBreach(db, await getBreach(db, id, breach), { people: '1240', nature: 'A spreadsheet of last month’s orders was emailed to the wrong delivery partner.', extent: '1,240 customers: names, phone numbers and delivery addresses. No payment details.' }, who);
  for (const [req, status, note] of [
    ['security.access', 'partial', 'Two people can reach production. MFA is on for the cloud account but not for the database tool.'],
    ['security.backup', 'met', 'Nightly backups, kept for 35 days. Last test restore was in November 2026.'],
  ]) await db.run('insert into nyasi.declarations values (?, ?, ?, ?, ?, ?)', id, req, status, note, who, now());
}

if (process.argv.includes('--fresh')) rmSync(dataDir, { recursive: true, force: true });
// Always the database inside Nyasi, whatever DATABASE_URL says. Made-up people stay out of your real one.
const app = createApp({ dataDir, baseUrl: KIT });
const company = () => app.db.get('select * from nyasi.orgs limit 1');
if (!await company()) await fill(app);
const org = await company();
const { identitySecret } = orgKeys(app.masterKey, org.id, org.identity_round);
await app.db.close();

await startShop({ port: 4200, kit: KIT, publicKey: org.public_key, identitySecret, requestPage: `${KIT}/p/${org.slug}` });
const next = spawn(process.execPath, [join(root, 'node_modules/next/dist/bin/next'), process.argv.includes('--built') ? 'start' : 'dev', '-H', '127.0.0.1', '-p', '4100'],
  { cwd: root, stdio: 'inherit', env: { ...process.env, DATA_DIR: dataDir, BASE_URL: KIT, NYASI_DEMO: 'true' } });
next.on('exit', (code) => process.exit(code ?? 0));
console.log(`\n  Nyasi: ${KIT}/login\n  Shop:  ${SHOP}\n  Create an account or log in. Everyone who does can see the made-up company.\n`);
