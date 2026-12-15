// Email. Messages always go to the outbox first. If SMTP_URL is set they are sent from
// there. If not, the team copies them into their own mailbox, which costs nothing.

import { connect as tcp } from 'node:net';
import { connect as tls } from 'node:tls';
import { addDays, newId, now } from './util.js';

export async function queue(db, orgId, { to, subject, body, about = null }) {
  const id = newId('ml');
  await db.run('insert into nyasi.outbox (id, org_id, to_email, subject, body, created_at, about) values (?, ?, ?, ?, ?, ?, ?)', id, orgId, to, subject, body, now(), about);
  return id;
}

const oneLine = (v) => String(v).replace(/[\r\n]+/g, ' ');
const header = (v) => (/^[\x20-\x7e]*$/.test(oneLine(v)) ? oneLine(v) : `=?UTF-8?B?${Buffer.from(oneLine(v)).toString('base64')}?=`);

export function buildMessage({ from, to, replyTo, subject, body, id }) {
  const domain = from.match(/@([^>\s]+)/)?.[1] || 'localhost';
  return [
    `From: ${oneLine(from)}`, `To: ${oneLine(to)}`, ...(replyTo ? [`Reply-To: ${oneLine(replyTo)}`] : []),
    `Subject: ${header(subject)}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${id}@${domain}>`,
    'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '',
    ...(Buffer.from(body).toString('base64').match(/.{1,76}/g) || []),
  ].join('\r\n');
}

// Starts the reason when the server turned down this one email, rather than being out of reach.
const REFUSED = 'The mail server refused this email';

/** A small SMTP client: smtps:// uses TLS from the start, smtp:// upgrades with STARTTLS. */
export async function sendSmtp(url, { from, to, message, allowPlain = false }) {
  const u = new URL(url);
  const secure = u.protocol === 'smtps:';
  const port = Number(u.port) || (secure ? 465 : 587);
  let socket = secure ? tls({ host: u.hostname, port, servername: u.hostname }) : tcp({ host: u.hostname, port });
  let buffer = '';
  let waiting = null;
  let failure = null;
  const settle = () => {
    if (!waiting) return;
    // The last line of a reply is "250 text"; "250-text" means more lines follow.
    const m = buffer.match(/^(?:\d{3}-[^\n]*\n)*(\d{3})(?: [^\n]*)?\n/);
    if (!m && !failure) return;
    const { resolve, reject } = waiting;
    waiting = null;
    if (!m) return reject(failure);
    buffer = buffer.slice(m[0].length);
    resolve({ code: Number(m[1]), text: m[0].trim() });
  };
  const listen = () => {
    const fail = (err) => { failure ||= err; settle(); };
    socket.setTimeout(20_000, () => fail(new Error('The mail server took too long to answer.')));
    socket.on('data', (d) => { buffer += d.toString('utf8'); settle(); });
    socket.on('error', fail);
    socket.on('close', () => fail(new Error('The mail server closed the connection.')));
  };
  listen();
  let problem = 'The mail server answered';
  const say = async (line, ...ok) => {
    if (line != null) socket.write(`${line}\r\n`);
    const r = await new Promise((resolve, reject) => { waiting = { resolve, reject }; settle(); });
    // A daily limit stops every email, so it says nothing about this one.
    if (!ok.includes(r.code)) throw new Error(`${/\b5\.4\.5\b|\bdaily\b/i.test(r.text) ? 'The mail server answered' : problem}: ${r.text.slice(0, 200)}`);
    return r;
  };
  try {
    await say(null, 220);
    const hello = await say('EHLO localhost', 250);
    if (!secure && /STARTTLS/i.test(hello.text)) {
      await say('STARTTLS', 220);
      const plain = socket;
      plain.removeAllListeners();
      plain.setTimeout(0);
      buffer = '';
      socket = tls({ socket: plain, servername: u.hostname });
      listen();
      await say('EHLO localhost', 250);
    } else if (!secure && !allowPlain) throw new Error('The mail server does not offer encryption, so nothing was sent.');
    if (u.username) await say(`AUTH PLAIN ${Buffer.from(`\0${decodeURIComponent(u.username)}\0${decodeURIComponent(u.password)}`).toString('base64')}`, 235);
    await say(`MAIL FROM:<${from.match(/<([^>]+)>/)?.[1] || from}>`, 250);
    problem = REFUSED;
    await say(`RCPT TO:<${to}>`, 250, 251);
    await say('DATA', 354);
    await say(`${message.replace(/^\./gm, '..')}\r\n.`, 250);
    socket.write('QUIT\r\n');
  } finally { socket.removeAllListeners(); socket.on('error', () => {}); socket.end(); }
}

/** Sends whatever is waiting. Failures stay in the outbox with the reason.
    New emails go first, so addresses that fail again and again cannot hold up the rest. A code
    that starts with 5 is a final no, so that email waits until someone asks for another try with
    `retry`, the company's ID. Any other failure is tried for a week. */
export async function flush(db, config, retry = null) {
  if (!config.smtpUrl) return 0;
  let sent = 0;
  const waiting = await db.all(`select o.*, g.settings from nyasi.outbox o join nyasi.orgs g on g.id = o.org_id
    where o.sent_at is null and (o.error is null or o.org_id = ? or (o.error not like '${REFUSED}: 5%' and o.created_at > ?))
    order by o.error is not null, case when o.error is null then o.created_at end, random() limit 50`, retry, addDays(now(), -7));
  for (const m of waiting) {
    try {
      const message = buildMessage({ from: config.mailFrom, to: m.to_email, replyTo: JSON.parse(m.settings).contactEmail, subject: m.subject, body: m.body, id: m.id });
      await sendSmtp(config.smtpUrl, { from: config.mailFrom, to: m.to_email, message, allowPlain: config.smtpPlain });
      await db.run('update nyasi.outbox set sent_at = ?, error = null where id = ?', now(), m.id);
      sent++;
    } catch (err) { await db.run('update nyasi.outbox set error = ? where id = ?', String(err.message).slice(0, 300), m.id); }
  }
  return sent;
}

/** Emails that need someone's attention: all of them without a mail server, else the failed ones. */
export const stuck = async (app, orgId) => (await app.db.get(`select count(*) n from nyasi.outbox where org_id = ? and sent_at is null ${app.smtpUrl ? 'and error is not null' : ''}`, orgId)).n;

/** Sent messages hold personal data, so their text and address are cleared after 30 days. */
export const trimOutbox = (db) => db.run("update nyasi.outbox set to_email = '', body = '' where sent_at is not null and sent_at < ? and body <> ''", addDays(now(), -30));
