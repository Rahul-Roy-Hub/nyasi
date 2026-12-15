// Drop-in consent notice for websites. MIT licence, see LICENSE in this folder.
//
//   <script type="module" src="https://YOUR-SERVER/sdk/nyasi.js" data-nyasi-key="pk_..."></script>
//
// Hold trackers back until someone agrees to a purpose:
//   <script type="text/plain" data-nyasi-purpose="analytics" src="https://..."></script>
//
// Optional on the script tag: data-nyasi-button="off" hides the corner button. If you do
// that, add data-nyasi-open to a link of your own so people can still change their mind.
// A link to your site that ends in #nyasi-choices opens the choices too, from an email for example.
// Colours follow --nyasi-accent, set anywhere on your page.

import { createClient, memoryStorage } from './client.js';
import { NATIVE, RTL, stringsFor } from './strings.js';

const tag = document.querySelector('script[data-nyasi-key]');
const key = tag?.dataset.nyasiKey;
const page = tag?.dataset.nyasiMode === 'page';
const baseUrl = new URL('..', import.meta.url).href.replace(/\/$/, '');

const CSS = `
:host { all: initial; --a: var(--nyasi-accent, #24508a); --ink: #1b211d; --dim: #58635c; --line: #d5dbd6; --bg: #fff; color-scheme: light; }
@media (prefers-color-scheme: dark) { :host { --a: var(--nyasi-accent-dark, #9dbdf0); --ink: #eef2ef; --dim: #a9b4ad; --line: #3d4640; --bg: #1a1f1c; color-scheme: dark; } }
* { box-sizing: border-box; }
.sheet, .open { font: 15px/1.5 system-ui, -apple-system, "Segoe UI", "Noto Sans", "Nirmala UI", sans-serif; color: var(--ink); }
.sheet { background: var(--bg); display: flex; flex-direction: column; }
.float { position: fixed; z-index: 2147483000; inset-block-end: 16px; inset-inline-start: 16px; width: min(460px, calc(100vw - 32px)); max-height: min(640px, calc(100vh - 32px));
  border: 1px solid var(--line); border-radius: 12px; box-shadow: 0 12px 40px rgb(0 0 0 / .18); }
.page { min-height: 100vh; max-width: 560px; margin: 0 auto; }
.top { display: flex; gap: 12px; align-items: start; justify-content: space-between; padding: 18px 20px 0; }
h2 { font-size: 19px; line-height: 1.3; margin: 0; font-weight: 650; }
select { font: inherit; font-size: 14px; color: var(--ink); background: var(--bg); border: 1px solid var(--line); border-radius: 6px; padding: 4px 6px; max-width: 130px; }
.body { overflow-y: auto; padding: 8px 20px 4px; flex: 1; }
p { margin: 0 0 12px; }
ul { list-style: none; margin: 0; padding: 0; }
li { border-top: 1px solid var(--line); padding: 12px 0; }
label { display: grid; grid-template-columns: 1fr auto; gap: 4px 16px; cursor: pointer; }
b { font-weight: 620; }
.s, .d, .f { color: var(--dim); font-size: 14px; }
.s, .d { grid-column: 1; }
input { appearance: none; grid-column: 2; grid-row: 1 / span 2; width: 42px; height: 24px; margin: 0; border-radius: 12px; border: 1.5px solid var(--dim); background: transparent; position: relative; cursor: pointer; }
input::after { content: ""; position: absolute; inset-block-start: 3px; inset-inline-start: 3px; width: 15px; height: 15px; border-radius: 50%; background: var(--dim); transition: inset-inline-start .15s; }
input:checked { background: var(--a); border-color: var(--a); }
input:checked::after { inset-inline-start: 21px; background: var(--bg); }
summary { cursor: pointer; padding: 12px 0; border-top: 1px solid var(--line); }
.f { border-top: 1px solid var(--line); padding: 12px 0; display: grid; gap: 6px; }
a { color: var(--a); text-underline-offset: 2px; }
.go { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; padding: 12px 20px 18px; border-top: 1px solid var(--line); }
.go .wide { grid-column: 1 / -1; }
button { font: inherit; font-weight: 600; min-height: 42px; padding: 8px 14px; border-radius: 8px; border: 1.5px solid var(--a); background: var(--bg); color: var(--a); cursor: pointer; }
.msg { grid-column: 1 / -1; margin: 0; font-size: 14px; }
.open { position: fixed; z-index: 2147482999; inset-block-end: 16px; inset-inline-start: 16px; min-height: 0; padding: 7px 12px; font-size: 13px; color: var(--ink); border: 1px solid var(--line); box-shadow: 0 2px 8px rgb(0 0 0 / .12); }
:focus-visible { outline: 3px solid var(--a); outline-offset: 2px; }
@media (max-width: 520px) { .float { inset: auto 0 0 0; width: 100vw; max-height: 88vh; border-radius: 14px 14px 0 0; border-width: 1px 0 0; } }
@media (prefers-reduced-motion: reduce) { * { transition: none !important; } }`;

// Values set on elements as text or attributes, never parsed as HTML.
function el(name, props = {}, ...children) {
  const node = document.createElement(name);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  node.append(...children.filter((c) => c != null && c !== false));
  return node;
}

// Only ever link to the web or a mailbox, whatever the settings say.
const link = (href, text, newTab) => (/^(https?:|mailto:)/i.test(href || '') ? el('a', { href, target: newTab ? '_blank' : null, rel: newTab ? 'noopener' : null }, text) : text);

function start() {
  const hash = new URLSearchParams(page ? location.hash.slice(1) : '');
  let storage = memoryStorage();
  if (!page) { try { storage = window.localStorage; } catch { /* storage blocked: choices last for this page only */ } }
  const client = createClient({ baseUrl, key, storage });
  const host = el('div', { id: 'nyasi-notice' });
  const root = host.attachShadow({ mode: 'open' });
  const sheetCss = new CSSStyleSheet();
  sheetCss.replaceSync(CSS);
  root.adoptedStyleSheets = [sheetCss];
  if (page) {
    const pageCss = new CSSStyleSheet();
    pageCss.replaceSync('html { background: #fff; } body { margin: 0; } @media (prefers-color-scheme: dark) { html { background: #1a1f1c; } }');
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, pageCss];
  }
  let lang = null;
  let loadedTrackers = false;
  let returnTo = null;

  const pickLanguage = () => {
    const have = client.notice.languages;
    const wants = [hash.get('lang'), lang, document.documentElement.lang, ...(navigator.languages || [])].filter(Boolean).map((l) => l.toLowerCase().split('-')[0]);
    return wants.find((l) => have.includes(l)) || 'en';
  };

  // Scripts held back with type="text/plain" are swapped for real ones once allowed.
  function activate() {
    for (const held of document.querySelectorAll('script[type="text/plain"][data-nyasi-purpose]')) {
      if (!client.has(held.dataset.nyasiPurpose)) continue;
      const live = document.createElement('script');
      for (const { name, value } of held.attributes) if (name !== 'type' && name !== 'data-nyasi-purpose') live.setAttribute(name, value);
      live.text = held.text;
      held.replaceWith(live);
      loadedTrackers = true;
    }
  }

  function tell(type, detail) {
    window.dispatchEvent(new CustomEvent(`nyasi:${type}`, { detail }));
    if (page) {
      // Mobile apps show this page in a WebView and listen for this message.
      const text = JSON.stringify({ type: `nyasi:${type}`, ...detail });
      window.ReactNativeWebView?.postMessage(text);
      window.NyasiBridge?.postMessage(text);
      window.webkit?.messageHandlers?.nyasi?.postMessage(text);
    }
  }

  // A tracker that is already running cannot be unloaded, so the page starts again without it.
  function restart(before) {
    if (!loadedTrackers || !Object.entries(before).some(([k, v]) => v && !client.has(k))) return false;
    location.reload();
    return true;
  }

  async function submit(choices, method, status) {
    const before = client.decisions();
    status.textContent = '';
    try {
      const receipt = await client.decide(choices, { language: lang, method });
      activate();
      tell('change', { person: client.person, decisions: client.decisions(), receipt });
      if (page) { status.textContent = stringsFor(lang).saved; return; }
      close();
    } catch {
      status.textContent = stringsFor(lang).error;
      return;
    }
    restart(before);
  }

  function render(method, draft = client.decisions()) {
    lang = pickLanguage();
    const t = stringsFor(lang);
    const { notice } = client;
    const fill = (s) => s.replace('{company}', notice.company).replace('{choices}', t.choices);
    const words = (p) => p.words[lang] || p.words.en;
    const asks = notice.purposes.filter((p) => p.basis === 'consent');
    const others = notice.purposes.filter((p) => p.basis !== 'consent');
    const boxes = new Map();
    const status = el('p', { class: 'msg', role: 'status' });
    const detail = (p) => [el('span', { class: 's' }, words(p).service), el('span', { class: 'd' }, `${t.uses}: ${words(p).items.join(', ')}`)];
    const read = () => Object.fromEntries([...boxes].map(([k, box]) => [k, box.checked]));
    const all = (v) => Object.fromEntries(asks.map((p) => [p.key, v]));
    const ask = (p) => {
      const box = el('input', { type: 'checkbox', role: 'switch' });
      box.checked = draft[p.key] === true;
      boxes.set(p.key, box);
      return el('li', {}, el('label', {}, el('b', {}, words(p).title, p.needed ? el('span', { class: 's' }, `  ${t.needed}`) : ''), box, ...detail(p)));
    };
    const picker = notice.languages.length > 1 && el('select', {
      'aria-label': 'Language', onchange: (e) => { hash.delete('lang'); lang = e.target.value; render(method, read()); root.querySelector('select').focus(); },
    }, ...notice.languages.map((c) => { const o = el('option', { value: c, lang: c }, NATIVE[c] || c); o.selected = c === lang; return o; }));
    const contact = notice.contact.email && el('span', {}, `${t.contact}: ${notice.contact.name ? `${notice.contact.name}, ` : ''}`, link(`mailto:${notice.contact.email}`, notice.contact.email));

    const sheet = el('div', { class: `sheet ${page ? 'page' : 'float'}`, role: page ? 'main' : 'dialog', 'aria-labelledby': 'nyasi-title', lang, dir: RTL.includes(lang) ? 'rtl' : 'ltr' },
      el('div', { class: 'top' }, el('h2', { id: 'nyasi-title', tabindex: '-1' }, t.title), picker),
      el('div', { class: 'body' },
        el('p', {}, fill(t.intro)),
        el('ul', {}, ...asks.map(ask)),
        others.length > 0 && el('details', {}, el('summary', {}, t.also), el('ul', {}, ...others.map((p) => el('li', {}, el('b', {}, words(p).title), el('div', {}, ...detail(p).flatMap((x) => [x, el('br')])))))),
        el('div', { class: 'f' }, !page && el('span', {}, fill(t.change)), link(notice.links.rights, t.rights, true), link(notice.links.board, t.complain, true), contact)),
      // Agree and decline get the same size and weight on purpose.
      el('div', { class: 'go' }, status,
        el('button', { type: 'button', onclick: () => submit(all(false), method, status) }, t.decline),
        el('button', { type: 'button', onclick: () => submit(all(true), method, status) }, t.agree),
        el('button', { type: 'button', class: 'wide', onclick: () => submit(read(), method, status) }, t.save)));
    root.replaceChildren(sheet);
    if (!host.isConnected) document.body.append(host);
  }

  function close() {
    root.replaceChildren();
    if (tag.dataset.nyasiButton !== 'off') root.append(el('button', { class: 'open', type: 'button', lang, onclick: () => open() }, stringsFor(lang).choices));
    if (!host.isConnected) document.body.append(host);
    returnTo?.focus?.();
    returnTo = null;
  }

  function open() {
    returnTo = document.activeElement;
    render('preferences');
    root.querySelector('h2').focus();
  }

  // True once for a visit that came through a link ending in #nyasi-choices.
  function cameToChoose() {
    if (page || location.hash !== '#nyasi-choices') return false;
    history.replaceState(history.state, '', location.pathname + location.search);
    return true;
  }

  // Choices are kept in the browser or app where they were made. This page knows whose they are
  // only when an app opens it. Opened by itself, an answer would be saved under a new ID and
  // change nothing, so it says where to go instead.
  const inApp = window.ReactNativeWebView || window.NyasiBridge || window.webkit?.messageHandlers?.nyasi;
  const lost = page && !hash.get('person') && !inApp && window.top === window;
  function pointTheWay() {
    const { company, links: { withdraw } } = client.notice;
    const onSite = /#nyasi-choices$/.test(withdraw || '');
    root.replaceChildren(el('div', { class: 'sheet page', role: 'main' },
      el('div', { class: 'top' }, el('h2', {}, 'Change your choices')),
      el('div', { class: 'body' },
        el('p', {}, `Your choices are kept in the browser or app where you made them. To change them, open ${company} there${onSite ? '' : ` and choose “${stringsFor('en').choices}”`}.`),
        onSite && el('p', {}, link(withdraw, `Open your choices on ${new URL(withdraw).hostname}`)))));
    document.body.append(host);
  }

  document.addEventListener('click', (e) => {
    if (e.target.closest?.('[data-nyasi-open]')) { e.preventDefault(); ready.then(open); }
  });

  const ready = client.load({ person: hash.get('person') || undefined, sig: hash.get('sig') || undefined }).then(() => {
    lang = pickLanguage();
    const asks = client.notice.purposes.some((p) => p.basis === 'consent');
    activate();
    if (lost) pointTheWay();
    else if (page) render('notice');
    else if (client.needsDecision()) render('notice');
    else if (cameToChoose()) open();
    else if (asks) close();
    window.addEventListener('hashchange', () => { if (cameToChoose()) open(); });
    tell('ready', { person: client.person, decisions: client.decisions() });
  });
  ready.catch((err) => {
    // Without a notice nothing is switched on, which is the safe way to fail.
    console.warn(`Nyasi: ${err.message}`);
    if (page) document.body.append(el('p', { role: 'alert' }, 'This notice could not be loaded. Check your connection and try again.'));
  });

  window.Nyasi = {
    ready,
    open: () => ready.then(open),
    has: (purpose) => client.has(purpose),
    decisions: () => client.decisions(),
    on: (fn) => client.on(fn),
    identify: async (user, sig) => {
      await ready;
      const before = client.decisions();
      await client.identify(user, sig);
      if (restart(before)) return;
      activate();
      if (client.needsDecision()) render('notice'); else close();
    },
    withdrawAll: async () => { await ready; await client.withdrawAll({ language: lang }); if (loadedTrackers) location.reload(); else close(); },
    reset: () => client.reset(),
    refresh: activate,
    get receipt() { return client.receipt; },
  };
}

if (key) start();
else console.warn('Nyasi: add data-nyasi-key to the script tag.');
