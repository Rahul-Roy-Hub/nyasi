import { createApp, setApp } from '../lib/app.js';
import { publishNotice } from '../lib/consent.js';
import { saveSettings } from '../lib/db.js';
import { newId, now } from '../lib/util.js';

/** A fresh in-memory app with one company in it. */
export async function freshApp(options) {
  const app = createApp({ dataDir: ':memory:', baseUrl: 'http://kit.test', ...options });
  setApp(app);
  return { app, db: app.db, org: await addOrg(app, 'Test Co') };
}
export async function addOrg({ db }, name) {
  const id = newId('og');
  await db.run('insert into nyasi.orgs (id, name, slug, created_at, public_key) values (?, ?, ?, ?, ?)', id, name, name.toLowerCase().replace(/\W+/g, '-'), now(), `pk_${id.slice(3)}`);
  const org = await db.get('select * from nyasi.orgs where id = ?', id);
  await saveSettings(db, org, { contactName: 'Asha', contactEmail: 'privacy@test.example' });
  return org;
}
export async function addPurpose(db, org, key, { basis = 'consent', items = ['Phone number'], title = key, words = {} } = {}) {
  await db.run('insert into nyasi.purposes (id, org_id, key, basis, items, words) values (?, ?, ?, ?, ?, ?)', newId('pu'), org.id, key, basis, JSON.stringify(items),
    JSON.stringify({ en: { title, service: `What ${key} gives you` }, ...words }));
}
export async function withNotice(options) {
  const x = await freshApp(options);
  await addPurpose(x.db, x.org, 'offers', { words: { hi: { title: 'ऑफ़र', service: 'छूट की जानकारी', items: ['फ़ोन नंबर'] } } });
  await addPurpose(x.db, x.org, 'analytics', { items: ['Pages viewed'] , words: { hi: { title: 'आँकड़े', service: 'साइट बेहतर बनाना', items: ['देखे गए पेज'] } } });
  await addPurpose(x.db, x.org, 'delivery', { basis: 'volunteered', items: ['Address'], words: { hi: { title: 'डिलीवरी', service: 'ऑर्डर पहुँचाना', items: ['पता'] } } });
  await publishNotice(x.db, x.org, x.app.baseUrl);
  return x;
}
