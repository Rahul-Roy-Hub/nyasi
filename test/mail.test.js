import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { buildMessage, flush, queue, trimOutbox } from '../lib/mail.js';
import { addDays, now } from '../lib/util.js';
import { freshApp } from './helpers.js';

// A mail server that only knows enough to be talked to.
async function mailServer({ refuse } = {}) {
  const got = [];
  const asked = [];
  const server = createServer((s) => {
    let data = null;
    s.write('220-hello\r\n220 ready\r\n');
    let buffer = '';
    s.on('error', () => {});
    s.on('data', (d) => {
      buffer += d;
      for (let i; (i = buffer.indexOf('\r\n')) >= 0;) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        if (data) { if (line === '.') { got.push(data.join('\n')); data = null; s.write('250 ok\r\n'); } else data.push(line); continue; }
        if (line.startsWith('EHLO')) s.write('250-test\r\n250 SIZE 1000000\r\n');
        else if (line.startsWith('RCPT') && asked.push(line) && refuse?.(line)) s.write(`${refuse(line)}\r\n`);
        else if (line === 'DATA') { data = []; s.write('354 go on\r\n'); } else s.write('250 ok\r\n');
      }
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { got, asked, url: `smtp://127.0.0.1:${server.address().port}`, close: () => server.close() };
}
const letter = { to: 'meera@example.com', subject: 'Your data: आपका डेटा', body: 'Hello,\n.starts with a dot\nनमस्ते' };

test('queued mail is delivered once, with the privacy contact as reply address', async () => {
  const { app, db, org } = await freshApp();
  const mail = await mailServer();
  await queue(db, org.id, letter);
  const config = { smtpUrl: mail.url, mailFrom: 'Test <no-reply@test.example>', smtpPlain: true };
  assert.equal(await flush(db, config), 1);
  assert.equal(await flush(db, config), 0);
  mail.close();
  const [head, body] = mail.got[0].split('\n\n');
  assert.match(head, /^Reply-To: privacy@test\.example$/m);
  assert.equal(Buffer.from(body, 'base64').toString(), letter.body);
  assert.match(head, /^Subject: =\?UTF-8\?B\?/m);
  app.db.close();
});

test('mail is never sent without encryption unless that is switched on', async () => {
  const { db, org } = await freshApp();
  const mail = await mailServer();
  await queue(db, org.id, letter);
  assert.equal(await flush(db, { smtpUrl: mail.url, mailFrom: 'a@b.example' }), 0);
  mail.close();
  assert.match((await db.get('select error from nyasi.outbox')).error, /encryption/);
  assert.equal(mail.got.length, 0);
});

test('a refused message stays in the outbox with the reason', async () => {
  const { db, org } = await freshApp();
  const mail = await mailServer({ refuse: () => '550 no such mailbox' });
  await queue(db, org.id, letter);
  await flush(db, { smtpUrl: mail.url, mailFrom: 'a@b.example', smtpPlain: true });
  mail.close();
  const m = await db.get('select * from nyasi.outbox');
  assert.match(m.error, /550 no such mailbox/);
  assert.equal(m.sent_at, null);
});

test('headers cannot be injected', () => {
  const m = buildMessage({ from: 'a@b.example', to: 'x@y.example\r\nBcc: z@y.example', subject: 'Hi\r\nBcc: q@y.example', body: 'x', id: '1' });
  assert.ok(!/^Bcc:/m.test(m));
});

test('old sent mail loses its address and text', async () => {
  const { db, org } = await freshApp();
  await queue(db, org.id, letter);
  await queue(db, org.id, letter);
  await db.run('update nyasi.outbox set sent_at = ? where added = 1', addDays(now(), -31));
  await trimOutbox(db);
  assert.deepEqual((await db.all('select body <> \'\' as kept from nyasi.outbox order by added')).map((r) => r.kept), [false, true]);
});

test('addresses that are refused do not hold up other mail, and wait for another try', async () => {
  const { db, org } = await freshApp();
  const mail = await mailServer({ refuse: (line) => /gone/.test(line) && '550 no such mailbox' });
  const config = { smtpUrl: mail.url, mailFrom: 'a@b.example', smtpPlain: true };
  for (let i = 0; i < 50; i++) await queue(db, org.id, { ...letter, to: `gone${i}@example.com` });
  assert.equal(await flush(db, config), 0);
  await queue(db, org.id, letter);
  assert.equal(await flush(db, config), 1);
  assert.equal(await flush(db, config), 0);
  assert.equal(mail.asked.length, 51);
  await flush(db, config, 'another company');
  assert.equal(mail.asked.length, 51);
  await flush(db, config, org.id);
  assert.equal(mail.asked.length, 101);
  mail.close();
});

test('a passing problem is tried again, for a week', async () => {
  const { db, org } = await freshApp();
  let say = '450 try later';
  const mail = await mailServer({ refuse: () => say });
  const config = { smtpUrl: mail.url, mailFrom: 'a@b.example', smtpPlain: true };
  await queue(db, org.id, letter);
  await flush(db, config);
  say = '550-5.4.5 Daily user sending limit exceeded\r\n550 5.4.5 Try tomorrow';
  await flush(db, config);
  await db.run('update nyasi.outbox set created_at = ?', addDays(now(), -8));
  assert.equal(await flush(db, config), 0);
  assert.equal(mail.asked.length, 2);
  await db.run('update nyasi.outbox set created_at = ?', addDays(now(), -2));
  say = null;
  assert.equal(await flush(db, config), 1);
  mail.close();
});
