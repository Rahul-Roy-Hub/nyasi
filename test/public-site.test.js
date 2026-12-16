import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { test } from 'node:test';
import { isRefused } from '../lib/consent.js';
import { publicChecker } from '../lib/public-check.js';
import { addressOf, FULL_ONLY, isPublicSite } from '../lib/site.js';

const refused = (words) => (err) => isRefused(err) && words.test(err.message);

test('Vercel gets the public site, and everyone else the full Nyasi', () => {
  assert.equal(isPublicSite({}), false);
  assert.equal(isPublicSite({ VERCEL: '1' }), true);
  assert.equal(isPublicSite({ PUBLIC_SITE: 'true' }), true);
  assert.equal(isPublicSite({ PUBLIC_SITE: 'false', VERCEL: '1' }), false);
});

test('a shared link points to the address the visitor used', () => {
  const at = (env, host, open) => addressOf(env, host, open).href;
  assert.equal(at({}, 'nyasi.example.app', true), 'https://nyasi.example.app/');
  assert.equal(at({}, 'localhost:4100', true), 'http://localhost:4100/');
  assert.equal(at({ BASE_URL: 'https://privacy.example.in' }, 'other.example', true), 'https://privacy.example.in/');
  assert.equal(at({}, 'other.example', false), 'http://localhost:4100/', 'the full Nyasi goes by BASE_URL only');
  for (const bad of [null, '', 'a b', '%']) assert.equal(at({}, bad, true), 'http://localhost:4100/');
});

test('the public site cannot open a database', () => {
  const code = "import('./lib/app.js').then((m) => { try { m.getApp(); console.log('opened'); } catch (err) { console.log(err.message); } })";
  const said = execFileSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', env: { ...process.env, PUBLIC_SITE: 'true', DATA_DIR: ':memory:' } });
  assert.match(said, /only the public site/);
});

test('every page is either on the public site or listed as part of the full one', () => {
  const open = new Set(['check']);
  const folders = readdirSync('app', { withFileTypes: true }).filter((f) => f.isDirectory())
    .flatMap((f) => (f.name.startsWith('(') ? readdirSync(`app/${f.name}`, { withFileTypes: true }).filter((x) => x.isDirectory()).map((x) => x.name) : [f.name]));
  assert.deepEqual(folders.filter((f) => !open.has(f)).sort(), [...FULL_ONLY].sort());
});

test('one visitor gets 10 checks an hour', async () => {
  const check = publicChecker(async (url) => url);
  for (let i = 0; i < 10; i++) assert.equal(await check(`shop${i}.in`, '203.0.113.7'), `shop${i}.in`);
  await assert.rejects(check('shop11.in', '203.0.113.7'), refused(/10 websites/));
  assert.equal(await check('shop11.in', '203.0.113.8'), 'shop11.in');
});

test('a range of IPv6 addresses counts as one visitor', async () => {
  const check = publicChecker(async () => 'ok');
  for (let i = 0; i < 10; i++) await check(`shop${i}.in`, `2401:4900:1c2b:33aa:${i}::1`);
  await assert.rejects(check('shop11.in', '2401:4900:1c2b:33aa:ffff::2'), refused(/10 websites/));
  assert.equal(await check('shop11.in', '2401:4900:1c2b:33ab::1'), 'ok');
});

test('one website is read 6 times an hour at most, whoever asks', async () => {
  let reads = 0;
  const check = publicChecker(async () => { reads++; });
  for (const [i, typed] of ['shop.in', 'www.shop.in', 'https://shop.in/about', 'http://shop.in', 'SHOP.in', ' shop.in '].entries()) await check(typed, `visitor-${i}`);
  await assert.rejects(check('shop.in', 'someone-else'), refused(/shop\.in was checked/));
  assert.equal(reads, 6);
});

test('a few checks run at once, and a failed one makes room again', async () => {
  let finish;
  const wait = new Promise((_, fail) => { finish = () => fail(new Error('stopped')); });
  const check = publicChecker(() => wait);
  const running = Array.from({ length: 5 }, (_, i) => check(`shop${i}.in`, `visitor-${i}`));
  await assert.rejects(check('late.in', 'visitor-late'), refused(/running right now/));
  finish();
  await Promise.allSettled(running);
  await assert.rejects(check('late.in', 'visitor-late'), /stopped/);
});

test('addresses inside a network are turned down without being opened', async () => {
  const check = publicChecker();
  for (const typed of ['http://169.254.169.254/latest/meta-data/', 'localhost:4100', 'http://127.0.0.1', 'file:///etc/passwd', 'http://printer.local', '', null]) await assert.rejects(check(typed, `v ${typed}`), refused(/public website/));
});
