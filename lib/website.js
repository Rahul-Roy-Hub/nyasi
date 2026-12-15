// Checks a company's website from the outside: what a visitor can see, and nothing more.
// It says what was found and where. "Not found" means it was not on the pages read here.

import { Parser } from 'htmlparser2';
import { MAX_GRIEVANCE_DAYS, requirement } from '../law/requirements.js';
import { CATEGORIES, classify } from '../scanner/classify.js';
import { TRACKERS, vendorsInLine } from '../scanner/vendors.js';
import { Refused } from './consent.js';
import { readPublic, webAddress } from './public-page.js';
import { DAY, now, plural } from './util.js';

const D = '/dashboard';
const cite = (id) => requirement(id).cite;
/** What is looked for, in the order people should fix it. */
export const LOOKS = [
  { id: 'trackers', cite: cite('consent.affirmative'), title: 'Trackers wait until someone agrees', fix: 'Hold each tracker back until the person says yes.', tip: 'The Install page shows the change to make.', href: `${D}/consent/install`, go: 'Open Install' },
  { id: 'notice', cite: cite('consent.notice'), title: 'A consent notice', fix: 'Describe each reason you use data, publish the notice, and add it to your site.', href: `${D}/consent`, go: 'Open Consent' },
  { id: 'preticked', cite: cite('consent.affirmative'), title: 'No consent box is ticked in advance', fix: 'Leave the box empty. The person has to tick it.' },
  { id: 'secure', cite: cite('security.protect'), title: 'Pages and forms are encrypted', fix: 'Send every visitor to the https address, and make every form send to one.' },
  { id: 'rights', cite: cite('rights.published'), title: 'How to see, correct or delete your data', fix: 'Link to your request page from your footer and your privacy page.', href: `${D}/requests`, go: 'Open Requests' },
  { id: 'contact', cite: cite('rights.contact'), title: 'A contact for privacy questions', fix: 'Publish a name or role, with an email address, for privacy questions.', href: `${D}/settings`, go: 'Open Settings' },
  { id: 'withdraw', cite: 'Act s.6(4); Rule 3(c)', title: 'How to take back consent', fix: 'Say where people can change their choices. Nyasi’s notice adds a button for this.', href: `${D}/consent`, go: 'Open Consent' },
  { id: 'period', cite: cite('rights.period'), title: 'How long an answer takes', fix: `Say how many days you take to answer. For complaints, ${MAX_GRIEVANCE_DAYS} is the most allowed.`, href: `${D}/settings`, go: 'Open Settings' },
  { id: 'board', cite: cite('consent.links'), title: 'How to complain to the Data Protection Board', fix: 'Say that people can complain to the Board, and link to it. Nyasi’s notice and request page do.', href: `${D}/consent`, go: 'Open Consent' },
  { id: 'privacy', cite: 'Good practice', title: 'A privacy page', fix: 'Publish one and link it from the bottom of every page. The Act does not ask for it by name, but people look there first.' },
];

// ---------------------------------------------------------------- Reading one page
const HELD = /^(?:text\/plain|javascript\/blocked)$/i;
const RUNS = /^$|(?:^|-)(?:text|application)\/(?:java|ecma)script$|^module$|partytown/i;
const HIDDEN = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head', 'iframe', 'object']);
const NOT_DATA = new Set(['hidden', 'submit', 'button', 'image', 'reset', 'search', 'checkbox', 'range', 'color']);
const BY_TYPE = { email: 'email', tel: 'phone', password: 'password' };
const BY_HINT = { name: 'full_name', 'given-name': 'first_name', 'family-name': 'last_name', bday: 'dob', sex: 'gender', 'street-address': 'address', 'address-line1': 'address', 'postal-code': 'pincode', 'cc-number': 'card_number', 'one-time-code': 'otp', tel: 'phone', email: 'email' };

export function readPage(html, address) {
  const page = { url: address, text: '', links: [], scripts: [], frames: [], styles: [], forms: [], fields: [], boxes: [] };
  const labels = [];
  const text = [];
  let hidden = 0;
  let depth = 0;
  let link;
  let script;
  let label;
  const keep = (list, item, max) => { if (list.length < max) list.push(item); };
  const at = (value) => { try { return new URL(value, address).href; } catch { return ''; } };
  const parser = new Parser({
    onopentag(tag, a) {
      // Real pages nest a few dozen deep. Thousands would keep this busy for minutes, so the rest is left unread.
      if (++depth > 1000) { parser.pause(); return; }
      if (HIDDEN.has(tag)) hidden++;
      if (tag === 'script') { script = { src: a.src ? at(a.src) : '', runs: RUNS.test((a.type || '').trim()) && !('data-nyasi-purpose' in a), held: 'data-nyasi-purpose' in a || HELD.test((a.type || '').trim()), nyasi: 'data-nyasi-key' in a, text: '' }; keep(page.scripts, script, 400); }
      else if (tag === 'a' && a.href) { link = { href: at(a.href), text: a['aria-label'] || '' }; keep(page.links, link, 2000); }
      else if (tag === 'iframe' && a.src) keep(page.frames, at(a.src), 100);
      else if (tag === 'link' && a.href && /stylesheet/i.test(a.rel)) keep(page.styles, at(a.href), 100);
      else if (tag === 'form') keep(page.forms, a.action ? at(a.action) : address, 100);
      else if (tag === 'label') { label = { for: a.for, text: '' }; keep(labels, label, 1000); }
      else if (tag === 'input' || tag === 'select' || tag === 'textarea') {
        const field = { type: (a.type || (tag === 'input' ? 'text' : tag)).toLowerCase(), name: (a.name || '').slice(0, 100), id: (a.id || '').slice(0, 100), hint: (a.autocomplete || '').split(' ').at(-1), says: [a['aria-label'], a.placeholder].filter(Boolean).join(' '), label };
        if (field.type === 'checkbox') keep(page.boxes, { ...field, ticked: 'checked' in a }, 300); else if (!NOT_DATA.has(field.type)) keep(page.fields, field, 300);
      }
      if (/^(?:p|div|li|h\d|br|tr|td|section|footer|button|option)$/.test(tag)) text.push('\n');
    },
    ontext(part) {
      if (script) { if (script.text.length < 200_000) script.text += part; return; }
      if (hidden) return;
      text.push(part);
      if (link) link.text += part;
      if (label) label.text += part;
    },
    onclosetag(tag) {
      depth--;
      if (HIDDEN.has(tag)) hidden = Math.max(0, hidden - 1);
      if (tag === 'script') script = null;
      if (tag === 'a') link = null;
      if (tag === 'label') label = null;
    },
  }, { decodeEntities: true });
  parser.write(html);
  if (depth <= 1000) parser.end();
  page.text = text.join('').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim().slice(0, 400_000);
  const named = new Map(labels.filter((l) => l.for).map((l) => [l.for, l.text]));
  for (const f of [...page.fields, ...page.boxes]) { f.label = (named.get(f.id) || f.label?.text || '').replace(/\s+/g, ' ').trim(); }
  // Built in the visitor's browser, so there is little to read from here.
  page.thin = page.text.length < 250 && page.scripts.some((s) => s.runs);
  return page;
}

/** What personal data one box on a form asks for. */
function asksFor(f) {
  const short = (v) => (v.length <= 40 ? v : '');
  for (const name of [BY_TYPE[f.type], f.name, BY_HINT[f.hint], f.id, short(f.label), short(f.says)]) {
    const found = name && classify(name, 'users');
    if (found && found.category !== 'link') return found;
  }
  return null;
}

// ---------------------------------------------------------------- Which pages to open
const POLICY = /privacy[\s_-]*(?:policy|notice|statement)|\/privacy(?:\.html?)?\/? |^\S+ privacy$/i;
const inLink = (l) => `${new URL(l.href).pathname} ${l.text.replace(/\s+/g, ' ').trim().slice(0, 80)}`;
const KINDS = [
  ['privacy', POLICY, 1],
  ['privacy', /privacy|data[\s_-]?protection|गोपनीयता/i, 1],
  ['rights', /grievance|data[\s_-]?(?:request|rights)|your[\s_-](?:data|privacy)|do[\s_-]?not[\s_-]?sell/i, 1],
  ['contact', /contact|grievance|support/i, 1],
  ['signup', /sign[\s_-]?up|register|get[\s_-]?started|create[\s_-]?(?:an[\s_-])?account|waitlist|join/i, 1],
  ['ask', /demo|quote|enquir|inquir|\bbook|apply|checkout|subscribe|newsletter/i, 1],
  ['login', /log[\s_-]?in|sign[\s_-]?in/i, 1],
];
const FILE = /\.(?:pdf|docx?|zip|png|jpe?g|svg|webp|mp4|apk|exe|dmg)$/i;
const bare = (url) => new URL(url).hostname.replace(/^www\./, '');
const sameSite = (url, base) => { try { const h = bare(url); return h === base || h.endsWith(`.${base}`); } catch { return false; } };
// Addresses can carry tokens or personal details after the "?", so only the rest is kept.
const plain = (url) => { const u = new URL(url); return u.origin + u.pathname; };
const unique = (list) => [...new Set(list)];

// ---------------------------------------------------------------- What the pages show
const NOTICE_TOOLS = [['Cookiebot', /cookiebot\.com/], ['OneTrust', /cookielaw\.org|onetrust\.com/], ['CookieYes', /cookieyes\.com|cookie-law-info/], ['Termly', /termly\.io/], ['iubenda', /iubenda\.com/],
  ['Usercentrics', /usercentrics\.(?:eu|com)/], ['Osano', /osano\.com/], ['Didomi', /privacy-center\.org|didomi\.io/], ['Complianz', /complianz/], ['Securiti', /securiti\.ai/], ['consentmanager', /consentmanager\.net/],
  ['CookieScript', /cookie-script\.com/], ['CookieFirst', /cookiefirst\.com/], ['Klaro', /klaro(?:\.min)?\.js/], ['Cookie Consent', /cookieconsent[\w.-]{0,40}\.js|cookieconsent\.(?:run|initialise)\(/i]];
const DENIED = /['"]consent['"]\s*,\s*['"]default['"][^]{0,500}?denied/;
// Next.js puts the page's own words and settings into scripts. A link in an article is not a tracker, so only addresses
// of scripts count there. They show that a tracker is used, but not when it starts.
const NEXT_DATA = /^\s*\(?self\.__next/;
const JSON_DATA = /^\s*(?:var |let |const )?[\w.$]+(?:\[[^\]]{1,60}\])?\s*=\s*(?:JSON\.parse|\{\s*"|\[\s*[{"\[])/;
const isData = (s) => !s.src && !s.held && (!s.runs || NEXT_DATA.test(s.text) || (s.text.length > 2000 && JSON_DATA.test(s.text)) || s.text.length > 20_000);
const SCRIPT_ADDRESS = /(?:https?:)?\/\/[^\s"'\\<>]{1,200}?(?:\.js\b|\/gtag\/js|\/tag\/)[^\s"'\\<>]{0,200}/g;
const running = (page) => page.scripts.filter((s) => s.runs && !isData(s)).map((s) => s.src || s.text);
const packed = (page) => page.scripts.filter(isData).flatMap((s) => s.text.match(SCRIPT_ADDRESS) || []);

export const some = (list, max = 3) => (list.length > max ? `${list.slice(0, max).join(', ')} and ${list.length - max} more` : new Intl.ListFormat('en-GB').format(list));
const AGREE = /consent|agree|marketing|newsletter|subscribe|offers|promotion|whatsapp|updates|privacy/i;
const SAYS = {
  // A plain statement of the right first, then weaker signs of it.
  rights: [/\bright to (?:access|correct|eras|delet|rectif|be forgotten)\w*/i, /\b(?:you (?:can|may)|request(?:ing)?|ask(?: us)?(?: to)?|exercise)\b[^.\n]{0,100}\b(?:delet|eras|correct|access|rectif)\w*\b[^.\n]{0,60}\b(?:data|information|account)\b/i, /\byour (?:privacy |data |legal )?rights\b/i],
  contact: [/data protection officer|\bDPO\b|privacy (?:officer|team|contact)|\b(?:privacy|dpo|grievance|dataprotection|data-protection)@[\w-]+(?:\.[\w-]+)+/i, /grievance[\w\s-]{0,20} officer|nodal officer/i],
  withdraw: [/withdraw\w*[^.\n]{0,80}consent|consent[^.\n]{0,80}withdraw|(?:manage|change|update) (?:your |my )?(?:cookie|privacy|consent)s? (?:preferences|settings|choices)|privacy choices/i],
  board: [/(?<!European )data protection board/i],
};
// On the privacy page itself, an ordinary address for questions is a privacy contact too.
// Some sites hide addresses from robots, which then read "[email protected]".
const ASK_HERE = /\b(?:questions?|concerns?|quer(?:y|ies)|complaints?|grievances?|contact|reach|write|e-?mail)\b[^]{0,160}?(?:[\w.+-]{1,64}@[\w-]+(?:\.[\w-]+)+|\[email\s*protected\])/i;
const PERIOD = /(?:within|in|up to|maximum of)\s+(?:[a-z-]+\s*)?\(?(\d{1,3})\)?\s*(?:\w+\s+)?(days?|hours?|months?)\b/gi;
const ABOUT_REQUESTS = /request|grievance|complain|respon|repl|resolv|quer(?:y|ies)|redress/i;

/** The sentence around some words, so the reader can judge it without opening the page. */
function sentence(text, from, length) {
  const before = text.slice(Math.max(0, from - 110), from).split(/\n|[.!?]\s/).at(-1);
  const after = text.slice(from + length, from + length + 110).split(/\n|[.!?](?:\s|$)/)[0];
  const cut = [from > 110 && before.length === 110, after.length === 110];
  const words = `${cut[0] ? before.replace(/^\S*\s/, '') : before}${text.slice(from, from + length)}${cut[1] ? after.replace(/\s\S*$/, '') : after}`.replace(/\s+/g, ' ').replace(/["“”]/g, "'").trim();
  const more = words.length < 25 ? text.slice(from + length + after.length, from + length + after.length + 60).split('\n').slice(1, 2).join('').trim() : '';
  return `${cut[0] ? '…' : ''}${words}${cut[1] ? '…' : ''}${more && `, ${more}`}`;
}

/** Turns the pages into answers. No network in here, so it is easy to test. */
export function judge({ pages, home, code = [], unread = [] }) {
  const first = pages[0];
  const out = [];
  const add = (id, status, note, where = [], fix = undefined) => out.push({ id, status, note, where: unique(where.map(plain)).slice(0, 4), fix });
  const thin = pages.every((p) => p.thin);
  // Some privacy pages arrive as menus only, and fetch their words later. Those say nothing either way.
  const policies = pages.filter((p) => p.kind === 'privacy').sort((a, b) => Number(b.policy) - Number(a.policy));
  const policy = policies.find((p) => !p.thin && /personal(?:ly identifiable)? (?:data|information)|\b(?:we|information) (?:\w+ )?collect/i.test(p.text));
  const lost = !policy && (policies[0]?.url || unread.find((u) => u.kind === 'privacy')?.url);

  // Outside services, and the trackers among them
  const seen = new Map();
  const note = (v, how, url) => { const s = seen.get(v.id); if (!s) seen.set(v.id, { id: v.id, name: v.name, how, url: plain(url) }); };
  const loading = new Map();
  for (const p of pages) {
    for (const v of unique(running(p).flatMap(vendorsInLine))) { note(v, 'page', p.url); if (TRACKERS.has(v.id)) loading.set(v.name, [...(loading.get(v.name) || []), p.url]); }
    for (const v of packed(p).flatMap(vendorsInLine)) note(v, 'code', p.url);
    for (const v of [...p.scripts.filter((s) => s.held).map((s) => `${s.src} ${s.text}`), ...p.frames, ...p.forms].flatMap(vendorsInLine)) note(v, 'page', p.url);
  }
  for (const c of code) for (const v of vendorsInLine(c.text)) note(v, 'code', c.url);
  const inCode = [...seen.values()].filter((s) => s.how === 'code' && TRACKERS.has(s.id)).map((s) => s.name);

  const scripts = pages.flatMap((p) => p.scripts.map((s) => (s.src || (isData(s) ? '' : s.text))));
  const own = pages.some((p) => p.scripts.some((s) => s.nyasi));
  const tool = NOTICE_TOOLS.find(([, re]) => scripts.some((s) => re.test(s)))?.[0];
  const held = pages.some((p) => p.scripts.some((s) => DENIED.test(s.text)));

  const names = [...loading.keys()];
  const where = [...loading.values()].flat();
  if (names.length && (tool || held)) add('trackers', 'partial', `${some(names)} ${names.length > 1 ? 'are' : 'is'} on the page, and so is ${tool || 'Google’s consent setting'}. Nyasi cannot see from here whether ${names.length > 1 ? 'they wait' : 'it waits'}. Open your site in a private window and check before you answer the banner.`, where);
  else if (names.length) add('trackers', 'gap', `${some(names)} ${names.length > 1 ? 'are' : 'is'} built into the page, and Nyasi saw nothing that makes ${names.length > 1 ? 'them' : 'it'} wait for a yes.`, where);
  else if (inCode.length) add('trackers', 'partial', `Your site’s own code mentions ${some(inCode)}. Nyasi cannot see from here when ${inCode.length > 1 ? 'they start' : 'it starts'}. Open your site in a private window and check before you answer a banner.`, [...seen.values()].filter((s) => s.how === 'code' && TRACKERS.has(s.id)).map((s) => s.url));
  else if (thin) add('trackers', 'unsure', 'This site is put together in the visitor’s browser, so its trackers are not visible from here.');
  else add('trackers', 'met', 'No tracker that Nyasi knows starts by itself on the pages it read.');

  // Forms
  const forms = pages.map((p) => ({ url: plain(p.url), found: [...new Map(p.fields.map(asksFor).filter(Boolean).map((f) => [f.label, f])).values()] })).filter((f) => f.found.length)
    .map((f) => ({ url: f.url, data: f.found.map((x) => x.label).slice(0, 20), high: f.found.filter((x) => CATEGORIES[x.category].high && x.category !== 'credentials').map((x) => x.label) }));

  if (own) add('notice', 'met', 'Nyasi’s notice is on the site.', pages.filter((p) => p.scripts.some((s) => s.nyasi)).map((p) => p.url));
  else if (tool) add('notice', 'partial', `There is a banner from ${tool}. A cookie banner is often not enough: the notice has to list each item of data and what it is for.`, [first.url]);
  else if (pages.some((p) => /\bcookies?\b/i.test(p.text) && /\b(?:we|site|website) uses? (?:[a-z-]+ ){0,4}cookies/i.test(p.text) && p.kind !== 'privacy')) add('notice', 'partial', 'There is a message about cookies. The notice has to list each item of data and what it is for.', [first.url]);
  else if (first.thin && (forms.length || names.length)) add('notice', 'unsure', 'The site needs a notice, but it is put together in the visitor’s browser, so Nyasi could not see whether one appears. Open it in a private window and check.');
  else if (forms.length || names.length) add('notice', 'gap', `The site ${[forms.length && 'asks for personal data', names.length && 'uses trackers'].filter(Boolean).join(' and ')}, but Nyasi saw no notice.`, [...forms.map((f) => f.url), ...where]);
  else if (inCode.length) add('notice', 'unsure', 'Nyasi saw no notice, but your site’s code mentions trackers. Open your site in a private window and check that a notice appears first.');
  else if (thin) add('notice', 'unsure', 'The notice may appear once the page runs in a browser. Nyasi could not see it from here.');
  else add('notice', 'unsure', 'Nyasi saw no notice, and no form or tracker that would need one. Check the pages behind your login.');

  const ticked = pages.flatMap((p) => p.boxes.filter((b) => b.ticked && AGREE.test(`${b.name} ${b.id} ${b.label}`)).map((b) => ({ url: p.url, label: b.label || b.name })));
  if (ticked.length) add('preticked', 'gap', `Already ticked: ${some(unique(ticked.map((t) => `“${t.label.slice(0, 80)}”`)))}.`, ticked.map((t) => t.url));
  else if (pages.some((p) => p.boxes.length)) add('preticked', 'met', 'The boxes Nyasi found start empty.');
  else if (thin || !forms.length) add('preticked', 'unsure', thin ? 'Nyasi could not see the forms on this site.' : 'Nyasi found no form with a box to tick.');
  else add('preticked', 'met', 'The forms Nyasi found have no tick boxes.');

  const open = pages.filter((p) => p.url.startsWith('http:') || p.forms.some((f) => f.startsWith('http:')));
  if (open.length) add('secure', 'gap', 'These pages, or forms on them, send data without encryption.', open.map((p) => p.url));
  else add('secure', 'met', 'Every page and form Nyasi read uses https.');

  // What the words on the pages say. The privacy page first, then everything else.
  const spoken = [...policies, ...pages.filter((p) => p.kind !== 'privacy')].filter((p) => !p.thin);
  const says = (id, found) => {
    let hit;
    for (const re of SAYS[id]) for (const p of spoken) { const m = !hit && re.exec(p.text); if (m) hit = { url: p.url, words: sentence(p.text, m.index, m[0].length) }; }
    if (!hit && id === 'contact') for (const p of policies.filter((x) => !x.thin)) { const m = !hit && ASK_HERE.exec(p.text); if (m) hit = { url: p.url, words: sentence(p.text, m.index, m[0].length) }; }
    if (hit) add(id, 'met', found(hit.words), [hit.url]);
    else if (lost || !spoken.length) add(id, 'unsure', lost ? 'Your privacy page exists, but Nyasi could not read it.' : 'Nyasi could not read the words on this site.', lost ? [lost] : []);
    else add(id, 'gap', policy ? 'Your privacy page and the other pages do not say this.' : 'None of the pages Nyasi read say this.', policy ? [policy.url] : []);
  };
  const quote = (words) => `The page says “${words}”.`;
  says('rights', (words) => `${quote(words)} Check that it also says how to ask.`);
  says('contact', quote);
  says('withdraw', quote);
  const times = spoken.filter((p) => ['privacy', 'rights'].includes(p.kind)).flatMap((p) => [...p.text.matchAll(PERIOD)]
    // Saying "we got your message" within two days is not an answer.
    .filter((m) => !/acknowledg[^.\n]{0,80}$/i.test(p.text.slice(Math.max(0, m.index - 110), m.index).replace(/^.*\b(?:respon|repl|resol|answer|address)\w*/is, '')) && ABOUT_REQUESTS.test(p.text.slice(Math.max(0, m.index - 160), m.index + m[0].length + 80)))
    .map((m) => ({ url: p.url, words: sentence(p.text, m.index, m[0].length), days: Number(m[1]) * (/^h/i.test(m[2]) ? 1 / 24 : /^m/i.test(m[2]) ? 30 : 1) })));
  const longest = times.sort((a, b) => b.days - a.days)[0];
  if (longest) add('period', longest.days > MAX_GRIEVANCE_DAYS ? 'gap' : 'met', longest.days > MAX_GRIEVANCE_DAYS ? `The page says “${longest.words}”, which is more than ${MAX_GRIEVANCE_DAYS} days.` : quote(longest.words), [longest.url]);
  else if (lost || !spoken.length) add('period', 'unsure', lost ? 'Your privacy page exists, but Nyasi could not read it.' : 'Nyasi could not read the words on this site.', lost ? [lost] : []);
  else add('period', 'gap', 'None of the pages Nyasi read say how many days an answer takes.', policy ? [policy.url] : []);
  says('board', quote);
  if (policy?.linked) add('privacy', 'met', policy.linked === 'deeper' ? 'There is one, two clicks from the page you gave.' : 'Linked from the page you gave.', [policy.url]);
  else if (policy) add('privacy', 'partial', first.thin ? 'There is one, but Nyasi could not see whether the page you gave links to it.' : 'There is one, but the page you gave does not link to it.', [policy.url], 'Link it from the bottom of every page, where people look first.');
  else if (lost) add('privacy', 'partial', 'There is one, but Nyasi could not read it. It may be a file, or its words may load later.', [lost], 'Open it yourself and check that it covers the points Nyasi could not check.');
  else if (thin) add('privacy', 'unsure', 'Nyasi could not see the links on this site.');
  else add('privacy', 'gap', 'Nyasi found no link to one.', [first.url]);

  const outside = unique(pages.flatMap((p) => [...p.scripts.filter((s) => s.src).map((s) => s.src), ...p.frames, ...p.styles, ...p.forms]).filter((u) => /^https?:/.test(u) && !sameSite(u, home)))
    .filter((u) => !vendorsInLine(u).length).map((u) => new URL(u).hostname);
  return {
    results: LOOKS.map((l) => out.find((r) => r.id === l.id)), forms, vendors: [...seen.values()], outside: unique(outside).slice(0, 15), thin,
    pages: pages.map((p) => plain(p.url)),
  };
}

/** The heading above a result. A site Nyasi could hardly read must not look like a site with nothing wrong. */
export function verdict(results) {
  const n = (status) => results.filter((r) => r.status === status).length;
  if (n('gap')) return `${plural(n('gap'), 'thing')} to fix`;
  if (n('unsure') >= results.length / 2) return 'Nyasi could not check most of this site';
  return n('partial') ? `${plural(n('partial'), 'thing')} to look at` : 'Nothing to fix on these pages';
}

// ---------------------------------------------------------------- What counts for the company
const hostOf = (site) => { try { return bare(/^https?:/i.test(site) ? site : `https://${site}`); } catch { return ''; } };
/** Is this check of the company's own site? Until Settings names a site, any check counts. */
export function isOwn(check, site) {
  const own = site && hostOf(site);
  return !own || sameSite(check.url, own) || sameSite(`https://${own}`, bare(check.url));
}
/** What to save after a check. Looking at somebody else's site must not push out the company's own result. */
export function afterCheck(s, website) {
  const site = s.site || new URL((s.website || website).url).origin;
  const last = [s.website, s.ownWebsite].find((w) => w && isOwn(w, site));
  return { site, website, ownWebsite: isOwn(website, site) ? null : last || null };
}

/** The last website check, if it can say something about the company today: it was of the
    company's own site, and not too long ago. Otherwise null. */
export function ownCheck(s, time = Date.now()) {
  const w = [s.website, s.ownWebsite].find((x) => x && isOwn(x, s.site));
  if (!w || time - Date.parse(w.at) > 90 * DAY) return null;
  const status = new Map(w.results.map((r) => [r.id, r.status]));
  return { ...w, host: bare(w.url), says: (id) => status.get(id), count: (x) => w.results.filter((r) => r.status === x).length };
}

// ---------------------------------------------------------------- Reading the site
const TROUBLE = {
  NOT_PUBLIC: (h) => `${h} is not a website on the public internet, so Nyasi cannot check it.`,
  ENOTFOUND: (h) => `There is no website at ${h}. Check the spelling.`,
  ETIMEDOUT: (h) => `${h} took too long to answer. Try again in a few minutes.`,
  ECONNREFUSED: (h) => `${h} refused the connection.`,
  TOO_MANY_REDIRECTS: (h) => `${h} keeps sending Nyasi from one address to another.`,
};
const inWords = (err, host) => {
  if (TROUBLE[err.code]) return TROUBLE[err.code](host);
  if (['AbortError', 'TimeoutError'].includes(err.name)) return TROUBLE.ETIMEDOUT(host);
  if (/CERT|SSL|TLS|ALTNAME|EPROTO/.test(err.code || '')) return `${host} has a problem with its security certificate, so browsers warn people about it. Fix that first.`;
  return `Nyasi could not open ${host}. Try again in a few minutes.`;
};
const HTML = /html/;

/** Opens the page given and a few more on the same site, then says what it found. */
export async function checkWebsite(input, { read = readPublic, seconds = 25 } = {}) {
  const typed = String(input ?? '').trim().slice(0, 2000);
  let start;
  try { start = webAddress(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`); } catch { throw new Refused('Enter the address of a public website, such as https://example.com.'); }
  const signal = AbortSignal.timeout(seconds * 1000);
  const open = (url, more) => read(url, { signal, ...more });

  let answer;
  try {
    answer = await open(start.href).catch((err) => {
      // Someone who typed only a name may have a site without https. That is worth finding.
      if (/^https?:/i.test(typed) || !['ECONNREFUSED', 'ECONNRESET', 'EPROTO'].includes(err.code)) throw err;
      return open(start.href.replace(/^https:/, 'http:'));
    });
  } catch (err) { throw new Refused(inWords(err, start.hostname)); }
  if ([401, 403, 429, 503].includes(answer.status)) throw new Refused(`${start.hostname} turned Nyasi away. Some sites block automatic visits. If it is yours, ask whoever runs it to allow “NyasiWebsiteCheck”.`);
  if (answer.status >= 400) throw new Refused(`${start.hostname} answered with error ${answer.status}. Check the address.`);
  if (!HTML.test(answer.type)) throw new Refused('This address is a file, not a web page. Enter your home page.');

  const first = { ...readPage(answer.text, answer.url), kind: 'home', linked: true };
  const home = bare(answer.url);
  const chosen = new Map();
  for (const [kind, words, max] of KINDS) {
    let left = max;
    for (const l of first.links) {
      if (!left) break;
      if (!/^https?:/.test(l.href) || !words.test(inLink(l))) continue;
      const key = plain(l.href);
      // A privacy page may live with another service. Other pages count only on this site.
      if (chosen.has(key) || key === plain(first.url) || (kind !== 'privacy' && !sameSite(l.href, home))) continue;
      chosen.set(key, { url: l.href, kind, linked: true, policy: words === POLICY }); left--;
    }
  }
  if (![...chosen.values()].some((c) => c.kind === 'privacy')) for (const path of ['/privacy-policy', '/privacy']) chosen.set(new URL(path, first.url).href, { url: new URL(path, first.url).href, kind: 'privacy', linked: false, policy: true });

  const pages = [first];
  const unread = [];
  const visit = async (c) => {
    if (FILE.test(new URL(c.url).pathname)) { unread.push(c); return; }
    try {
      const a = await open(c.url);
      if (a.status >= 400 || !HTML.test(a.type)) { if (c.linked) unread.push(c); return; }
      const page = { ...readPage(a.text, a.url), kind: c.kind, linked: c.linked, policy: c.policy };
      // Many sites answer every address with the same page, so a guess has to prove itself.
      if (!c.linked && (page.thin || !/privacy/i.test(new URL(a.url).pathname) || !/personal (?:data|information)/i.test(page.text))) return;
      if (!pages.some((p) => plain(p.url) === plain(page.url))) pages.push(page);
    } catch { if (c.linked) unread.push(c); }
  };
  const queue = [...chosen.values()];
  const code = [];
  const own = unique(first.scripts.filter((s) => s.runs && s.src && sameSite(s.src, home)).map((s) => s.src)).slice(0, 8);
  const readCode = async (src) => { try { const a = await open(src, { accept: '*/*', maxBytes: 1_500_000 }); if (a.status < 400 && /javascript/.test(a.type)) code.push({ url: src, text: a.text }); } catch { /* the pages still count */ } };
  const jobs = [...queue.map((c) => () => visit(c)), ...own.map((src) => () => readCode(src))];
  // Three at a time, so a small site does not notice.
  await Promise.all(Array.from({ length: 3 }, async () => { while (jobs.length && !signal.aborted) await jobs.shift()(); }));

  // A page about privacy is often not the policy itself, which is then one click further.
  if (![...chosen.values()].some((c) => c.policy && c.linked)) {
    const deeper = pages.filter((p) => p.kind === 'privacy').flatMap((p) => p.links).find((l) => /^https?:/.test(l.href) && POLICY.test(inLink(l)) && !chosen.has(plain(l.href)));
    if (deeper) await visit({ url: deeper.href, kind: 'privacy', linked: 'deeper', policy: true });
  }

  return { url: plain(first.url), at: now(), unread: unread.map((u) => plain(u.url)), ...judge({ pages, home, code, unread }) };
}
