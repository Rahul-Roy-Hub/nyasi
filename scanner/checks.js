// Line-level checks on source code. Each finding says what was seen, why it matters
// under the Rules, and what to change. Add `nyasi-ignore` to a line to silence it.

import { TRACKERS, vendorsInLine } from './vendors.js';

export const CHECKS = {
  'id-number-in-code': {
    severity: 'high', cite: 'Rule 6(1)(a)', title: 'A real-looking ID number is written in the code',
    fix: 'Remove it, use made-up test data, and clear it from git history if it belongs to a real person.',
  },
  'contacts-in-repo': {
    severity: 'high', cite: 'Rule 6(1)(b)', title: 'A file of real-looking contacts is in the repository',
    fix: 'Move exports out of the repository. Everyone with code access can read this file.',
  },
  'plain-id-column': {
    severity: 'high', cite: 'Rule 6(1)(a)', title: 'An ID or account number looks like it is stored as plain text',
    fix: 'Encrypt or tokenise it. If it already is, mark this as handled.',
  },
  'tracker-before-consent': {
    severity: 'high', cite: 'Act s.6(1)', title: 'A tracker loads without waiting for consent',
    fix: 'Change the tag to type="text/plain" data-nyasi-purpose="your-purpose" so the SDK loads it after consent.',
  },
  'preticked-consent': {
    severity: 'high', cite: 'Act s.6(1)', title: 'A consent box is ticked by default',
    fix: 'Leave it empty. Consent needs a clear action from the person.',
  },
  'public-files': {
    severity: 'high', cite: 'Rule 6(1)(b)', title: 'Uploaded files are made public',
    fix: 'Keep the bucket private and hand out short-lived signed links.',
  },
  'personal-data-in-logs': {
    severity: 'medium', cite: 'Rule 6(1)(a)', title: 'Personal data is written to logs',
    fix: 'Log an internal ID instead. Logs are copied widely and kept for a year.',
  },
  'personal-data-in-url': {
    severity: 'medium', cite: 'Rule 6(1)(a)', title: 'Personal data is put in a web address',
    fix: 'Send it in the request body. Addresses end up in logs, analytics and browser history.',
  },
};

// Aadhaar numbers carry a Verhoeff check digit, which rules out most random 12-digit numbers.
const D = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 2, 3, 4, 0, 6, 7, 8, 9, 5], [2, 3, 4, 0, 1, 7, 8, 9, 5, 6], [3, 4, 0, 1, 2, 8, 9, 5, 6, 7], [4, 0, 1, 2, 3, 9, 5, 6, 7, 8], [5, 9, 8, 7, 6, 0, 4, 3, 2, 1], [6, 5, 9, 8, 7, 1, 0, 4, 3, 2], [7, 6, 5, 9, 8, 2, 1, 0, 4, 3], [8, 7, 6, 5, 9, 3, 2, 1, 0, 4], [9, 8, 7, 6, 5, 4, 3, 2, 1, 0]];
const P = [[0, 1, 2, 3, 4, 5, 6, 7, 8, 9], [1, 5, 7, 6, 2, 8, 3, 0, 9, 4], [5, 8, 0, 3, 7, 9, 6, 1, 4, 2], [8, 9, 1, 6, 0, 4, 3, 5, 2, 7], [9, 4, 5, 3, 1, 2, 6, 8, 7, 0], [4, 2, 8, 6, 5, 7, 3, 9, 0, 1], [2, 7, 9, 3, 8, 0, 6, 4, 1, 5], [7, 0, 4, 6, 9, 1, 3, 2, 5, 8]];

export function isAadhaar(value) {
  const digits = value.replace(/\D/g, '');
  if (!/^[2-9]\d{11}$/.test(digits) || /^(\d)\1{11}$/.test(digits)) return false;
  let c = 0;
  [...digits].reverse().forEach((d, i) => { c = D[c][P[i % 8][Number(d)]]; });
  return c === 0;
}

const AADHAAR = /(?<![\w.-])[2-9]\d{3}[ -]?\d{4}[ -]?\d{4}(?![\w.-]|[ -]?\d)/g;
// The fourth letter of a PAN is the holder type, the fifth a name initial.
const PAN = /(?<![A-Za-z0-9])[A-Z]{3}[ABCFGHLJPT][A-Z]\d{4}[A-Z](?![A-Za-z0-9])/g;
const EMAIL = /[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/g;
const FAKE_DOMAIN = /(?:^|\.)(?:example|test|invalid|localhost|local)(?:\.(?:com|org|net|in))?$|^(?:test|mail|email|domain|company|yourdomain|acme)\.com$/i;

const PII = '(?:e_?mail|phone|mobile|aadh?aar|pan_?(?:no|number|card)|passport|password|otp|dob|date_?of_?birth|address|full_?name|first_?name|last_?name|upi_?id|account_?number)';
const LOG_CALL = /\b(?:console\.(?:log|info|warn|error|debug)|(?:logger|log|logging|Log|winston|pino)\.(?:log|info|warn|warning|error|debug|trace|d|i|e|w)|Rails\.logger\.\w+|print|println|puts|error_log|Log::\w+)\s*[( ]/;
// A value being logged (user.email, ${phone}, {email}), not just the word in a message.
const PII_VALUE = new RegExp(`(?:[\\w\\])]\\s*(?:\\?\\.|\\.|->)\\s*${PII}\\b|\\[\\s*['"]${PII}['"]\\s*\\]|\\{\\s*\\w*${PII}\\w*\\s*[},:]|,\\s*\\w*${PII}\\w*\\s*[,)]|#\\{[^}]*${PII}|\\b(?:req|request)\\.(?:body|data|form|POST)\\b(?!\\.))`, 'i');
const PII_URL = new RegExp(`[?&]${PII}=(?:\\$\\{|["'\`]\\s*\\+|%s|\\{|#\\{|<%)`, 'i');

const mask = (line) => line.trim().replace(/\d(?=(?:[ -]?\d){3})/g, '•').replace(/[\w.+-]+(?=@[\w-]+\.)/g, '•••').slice(0, 160);

/** Returns [{ check, line, evidence }] for one file. */
export function checkCode(text, { markup = false, data = false } = {}) {
  const found = [];
  const add = (check, line, source) => found.push({ check, line, evidence: mask(source) });
  const lines = text.split('\n');

  if (data) {
    const emails = new Set([...text.matchAll(EMAIL)].filter((m) => !FAKE_DOMAIN.test(m[1])).map((m) => m[0].toLowerCase()));
    if (emails.size >= 20) found.push({ check: 'contacts-in-repo', line: 1, evidence: `${emails.size} different email addresses in this file` });
  }

  lines.forEach((line, i) => {
    if (line.length > 2000 || line.includes('nyasi-ignore')) return;
    const n = i + 1;
    const aadhaar = [...line.matchAll(AADHAAR)].some((m) => isAadhaar(m[0]));
    // Require a nearby hint for unspaced numbers, which are otherwise often order or phone IDs.
    const hinted = /aadh?aar|uidai|\d{4}[ -]\d{4}[ -]\d{4}/i.test(line);
    if ((aadhaar && hinted) || PAN.test(line)) add('id-number-in-code', n, line);
    PAN.lastIndex = 0;
    if (data) return;

    if (LOG_CALL.test(line) && PII_VALUE.test(line.slice(line.search(LOG_CALL)))) add('personal-data-in-logs', n, line);
    if (PII_URL.test(line)) add('personal-data-in-url', n, line);
    if (/ACL\s*[:=]\s*['"]public-read|acl\s*=\s*['"]public-read|PublicReadAccess|makePublic\(\)/.test(line)) add('public-files', n, line);

  });

  if (markup) {
    for (const m of text.matchAll(/<(?:input|Checkbox|Switch)\b(?:[^>"'{]|"[^"]*"|'[^']*'|\{[^}]*\})*>/g)) {
      if (/^<input/.test(m[0]) && !/type\s*=\s*\{?\s*["']checkbox["']/i.test(m[0])) continue;
      if (!/\s(?:defaultChecked|checked)(?:\s*=\s*(?:"(?:checked|true)?"|'(?:checked|true)?'|\{\s*true\s*\}))?(?=[\s/>])/.test(m[0])) continue;
      const nearby = text.slice(Math.max(0, m.index - 80), m.index + m[0].length + 160);
      const n = text.slice(0, m.index).split('\n').length;
      if (/consent|agree|marketing|newsletter|subscribe|offers|promotion|whatsapp|privacy/i.test(nearby) && !nearby.includes('nyasi-ignore')) add('preticked-consent', n, m[0]);
    }
    // Script tags can span lines, so match over the whole file.
    for (const m of text.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const attrs = m[1];
      const n = text.slice(0, m.index).split('\n').length;
      if (/data-nyasi-purpose/i.test(attrs) || m[0].includes('nyasi-ignore')) continue;
      const tracker = [attrs, ...m[2].split('\n')].flatMap(vendorsInLine).find((vendor) => TRACKERS.has(vendor.id));
      if (tracker) found.push({ check: 'tracker-before-consent', line: n, evidence: `${tracker.name} script tag` });
    }
  }
  return found;
}
