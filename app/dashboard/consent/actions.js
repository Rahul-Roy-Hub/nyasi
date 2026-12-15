'use server';

import { redirect } from 'next/navigation';
import { BASES, language } from '../../../law/requirements.js';
import { action } from '../../../lib/act.js';
import { Refused, newPurposeKey, publishNotice, purposes, reword } from '../../../lib/consent.js';
import { record } from '../../../lib/db.js';
import { newId } from '../../../lib/util.js';

const clip = (v, n) => String(v ?? '').trim().slice(0, n);
const purposeOf = async (db, org, id) => {
  const p = (await purposes(db, org.id)).find((x) => x.id === id);
  if (!p) throw new Refused('That purpose no longer exists.', 404);
  return p;
};

export const savePurpose = action(async ({ db, org, actor }, input, form) => {
  const en = { title: clip(input.title, 80), service: clip(input.service, 300) };
  if (!en.title || !en.service) throw new Refused('Enter a name and say what the person gets.');
  const items = [...new Set([...form.getAll('item'), ...clip(input.more, 1000).split(/[\n,]/)].map((x) => clip(x, 100)).filter(Boolean))];
  if (!items.length) throw new Refused('Choose the data this purpose uses.');
  if (!BASES.some((b) => b.id === input.basis)) throw new Refused('Choose the legal ground.');
  const before = input.id === 'new' ? null : await purposeOf(db, org, input.id);
  const words = JSON.stringify(reword(before, en, items));
  const needed = input.needed ? 1 : 0;
  if (before) await db.run('update nyasi.purposes set basis = ?, needed = ?, items = ?, words = ? where id = ?', input.basis, needed, JSON.stringify(items), words, before.id);
  else {
    const { n } = await db.get('select coalesce(max(position), 0) + 1 as n from nyasi.purposes where org_id = ?', org.id);
    await db.run('insert into nyasi.purposes (id, org_id, key, basis, needed, items, words, position) values (?, ?, ?, ?, ?, ?, ?, ?)',
      newId('pu'), org.id, await newPurposeKey(db, org.id, en.title), input.basis, needed, JSON.stringify(items), words, n);
  }
  await record(db, org.id, actor, `${before ? 'Changed' : 'Added'} purpose: ${en.title}`);
  redirect('/dashboard/consent');
});

export const deletePurpose = action(async ({ db, org, actor }, input) => {
  const p = await purposeOf(db, org, input.id);
  await db.run('delete from nyasi.purposes where id = ?', p.id);
  await record(db, org.id, actor, `Deleted purpose: ${p.words.en.title}`);
  redirect('/dashboard/consent');
});

export const publish = action(async ({ app, db, org, actor }) => {
  const version = await publishNotice(db, org, app.baseUrl);
  await record(db, org.id, actor, `Published notice version ${version}`);
  return { ok: `Version ${version} is live.` };
});

export const saveLanguage = action(async ({ db, org, actor }, input) => {
  const lang = language(input.code);
  if (!lang || lang.code === 'en') throw new Refused('Choose a language.');
  const changed = (await purposes(db, org.id)).map((p) => {
    const w = { title: clip(input[`title_${p.id}`], 120), service: clip(input[`service_${p.id}`], 500), items: p.items.map((_, i) => clip(input[`item_${p.id}_${i}`], 120)) };
    const words = { ...p.words };
    if (w.title || w.service || w.items.some(Boolean)) words[lang.code] = w; else delete words[lang.code];
    return { id: p.id, words: JSON.stringify(words) };
  });
  await db.update('purposes', changed);
  await record(db, org.id, actor, `Updated the ${lang.name} wording`);
  return { ok: 'Saved. Publish a new version to show it.' };
});

export const findPerson = action(async ({ db, org }, input) => {
  const { seq } = await db.get('select max(seq) as seq from nyasi.consent_log where org_id = ? and person = ?', org.id, clip(input.person, 200));
  if (!seq) throw new Refused('Nothing is recorded for this person.');
  redirect(`/dashboard/consent/log?entry=${seq}`);
});
