import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { isPublic, readPublic, webAddress } from '../lib/public-page.js';
import { checkWebsite, LOOKS, readPage, verdict } from '../lib/website.js';

// ---------------------------------------------------------------- The reader
test('addresses inside a network are not public', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.1.1', '0.0.0.0', '224.0.0.1', '255.255.255.255',
    '::', '::1', 'fe80::1', 'fd00::1', 'ff02::1', '::ffff:127.0.0.1', '::ffff:10.0.0.1', '64:ff9b::a00:1', '2002:7f00:1::', '2001:db8::1', 'nonsense', '']) assert.equal(isPublic(ip), false, ip);
  for (const ip of ['8.8.8.8', '172.32.0.1', '100.128.0.1', '2606:4700::1111', '2404:6800:4009::200e']) assert.equal(isPublic(ip), true, ip);
});

test('only ordinary web addresses are accepted', () => {
  for (const url of ['http://localhost', 'http://localhost./', 'http://127.0.0.1', 'http://127.1', 'http://2130706433', 'http://0x7f.0.0.1', 'http://0177.0.0.1', 'http://[::1]/', 'http://[::ffff:10.0.0.1]/', 'http://8.8.8.8',
    'http://printer', 'http://db.internal', 'http://nas.local', 'http://a.localhost', 'file:///etc/passwd', 'ftp://example.com', 'javascript:alert(1)', 'http://user:pass@example.com', 'http://example.com:5432', 'https://example.com:8443']) assert.throws(() => webAddress(url), undefined, url);
  assert.equal(webAddress('https://Example.com/a?b=1#c').href, 'https://example.com/a?b=1');
  assert.equal(webAddress('http://example.com:80/').href, 'http://example.com/');
});

const routes = {
  '/': (res) => { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end('<p>नमस्ते</p>'); },
  '/zip': (res) => { res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }); res.end(gzipSync('<p>packed</p>')); },
  '/bomb': (res) => { res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }); res.end(gzipSync(Buffer.alloc(60_000_000, 'a'))); },
  '/endless': (res) => { res.writeHead(200, { 'content-type': 'text/html' }); const more = () => { while (!res.destroyed && res.write('b'.repeat(65_536))); }; res.on('drain', more); more(); },
  '/silent': () => {},
  '/broken': (res) => { res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' }); res.end('this is not gzip'); },
  '/loop': (res) => { res.writeHead(302, { location: '/loop' }); res.end(); },
  '/moved': (res) => { res.writeHead(301, { location: '/zip' }); res.end(); },
  '/inside': (res) => { res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' }); res.end(); },
  '/file': (res) => { res.writeHead(302, { location: 'file:///etc/passwd' }); res.end(); },
};
let server;
let connect;
const asked = [];
before(async () => {
  server = http.createServer((req, res) => { asked.push(req); routes[req.url]?.(res); });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  connect = { hostname: '127.0.0.1', port: server.address().port };
});
after(() => { server.closeAllConnections(); server.close(); });
const get = (path, more) => readPublic(`http://shop.example.org${path}`, { connect, ...more });

test('pages are read, unpacked and followed', async () => {
  const page = await get('/');
  assert.deepEqual([page.status, page.type, page.text], [200, 'text/html', '<p>नमस्ते</p>']);
  assert.equal((await get('/zip')).text, '<p>packed</p>');
  assert.equal((await get('/moved')).url, 'http://shop.example.org/zip');
  assert.match(asked[0].headers['user-agent'], /NyasiWebsiteCheck/);
  assert.equal(asked[0].headers.cookie, undefined);
});

test('huge, endless, silent and broken answers do not hang or fill the memory', async () => {
  assert.equal((await get('/bomb', { maxBytes: 100_000 })).text.length, 100_000);
  assert.equal((await get('/endless', { maxBytes: 100_000 })).text.length, 100_000);
  await assert.rejects(get('/silent', { signal: AbortSignal.timeout(200) }), (e) => /Abort|Timeout/.test(e.name));
  await assert.rejects(get('/broken'));
  await assert.rejects(get('/loop'), { code: 'TOO_MANY_REDIRECTS' });
});

test('a redirect cannot lead inside', async () => {
  await assert.rejects(get('/inside'), { code: 'NOT_PUBLIC' });
  await assert.rejects(get('/file'), { code: 'NOT_PUBLIC' });
});

test('a public name that points inside is refused when connecting', async () => {
  // Answers from this computer's own name list, so no internet is needed.
  const { lookup } = await import('node:dns');
  const { hostname } = await import('node:os');
  const own = await new Promise((done) => { lookup(hostname(), (err, ip) => done(err ? null : ip)); });
  const before = asked.length;
  await assert.rejects(readPublic(`http://shop.example.org/`, { connect: { hostname: 'localhost', port: connect.port } }), { code: 'NOT_PUBLIC' });
  if (own && !isPublic(own)) await assert.rejects(readPublic('http://shop.example.org/', { connect: { hostname: hostname(), port: connect.port } }), { code: 'NOT_PUBLIC' });
  assert.equal(asked.length, before, 'nothing was sent');
});

// ---------------------------------------------------------------- The checks
const LONG = 'We sell tea and coffee to homes and offices across India, with free delivery on large orders. '.repeat(5);
const page = (body, head = '') => `<!doctype html><html><head><title>Tea</title>${head}</head><body><p>${LONG}</p>${body}</body></html>`;
const GA = '<script async src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>';
/** A made-up website: { path: html }. Anything else answers 404. */
async function check(site, address = 'https://tea.example.org') {
  const opened = [];
  const read = async (url) => {
    opened.push(url);
    const u = new URL(url);
    const found = site[url] ?? (u.hostname === 'tea.example.org' ? site[u.pathname] : undefined);
    if (found instanceof Error) throw found;
    if (found === undefined) return { url, status: 404, type: 'text/html', text: 'Not here' };
    return { url, status: 200, type: u.pathname.endsWith('.js') ? 'text/javascript' : 'text/html', text: '', ...(typeof found === 'string' ? { text: found } : found) };
  };
  const r = await checkWebsite(address, { read });
  return { ...r, opened, status: Object.fromEntries(r.results.map((x) => [x.id, x.status])), note: Object.fromEntries(r.results.map((x) => [x.id, x.note])) };
}

const GOOD_POLICY = page(`<p>You can ask us to correct or delete your personal data.</p><p>Write to our Grievance Officer at privacy@tea.example.org. We answer requests within 30 days.</p>
  <p>You may withdraw your consent at any time.</p><p>You may also complain to the Data Protection Board of India.</p>`);

test('a site that does everything', async () => {
  const r = await check({
    '/': page('<form action="/join"><label>Email <input name="email" type="email"></label><label><input type="checkbox" name="offers"> Send me offers</label></form><a href="/privacy">Privacy</a>',
      '<script src="https://nyasi.example.org/sdk/v1.js" data-nyasi-key="pk_1"></script><script type="text/plain" data-nyasi-purpose="analytics" data-src="https://www.google-analytics.com/analytics.js"></script>'),
    '/privacy': GOOD_POLICY,
  });
  assert.deepEqual([...new Set(Object.values(r.status))], ['met'], JSON.stringify(r.note));
  assert.deepEqual(r.results.map((x) => x.id), LOOKS.map((l) => l.id));
  assert.equal(r.note.contact, 'The page says “Write to our Grievance Officer at privacy@tea.example.org”.', 'the whole sentence is quoted');
  assert.deepEqual(r.forms.map((f) => f.data), [['Email address']]);
});

test('a site that does nothing', async () => {
  const r = await check({ '/': page(`<form action="http://tea.example.org/send"><input name="full_name"><input placeholder="PAN number" name="pan"><input type="tel" name="m"><input type="hidden" name="email">
    <label for="n">Send me marketing offers</label><input id="n" type="checkbox" checked></form><script src="https://checkout.razorpay.com/v1/checkout.js"></script><iframe src="https://widgets.example.net/x"></iframe>`, GA) });
  for (const id of ['trackers', 'notice', 'preticked', 'secure', 'rights', 'contact', 'withdraw', 'period', 'board', 'privacy']) assert.equal(r.status[id], 'gap', `${id}: ${r.note[id]}`);
  assert.match(r.note.trackers, /Google Analytics/);
  assert.match(r.note.preticked, /Send me marketing offers/);
  assert.equal(r.forms[0].data.length, 3, JSON.stringify(r.forms));
  assert.ok(r.vendors.some((v) => v.name === 'Razorpay'));
  assert.deepEqual(r.outside, ['widgets.example.net']);
});

test('trackers: held back, behind another tool, and only in the site’s code', async () => {
  const held = await check({ '/': page('', '<script type="text/plain" src="https://www.googletagmanager.com/gtag/js?id=1"></script>') });
  assert.equal(held.status.trackers, 'met');
  assert.ok(held.vendors.some((v) => v.name === 'Google Analytics'), 'still a vendor');
  assert.equal((await check({ '/': page('', `<script src="https://cdn.cookieyes.com/client_data/x/script.js"></script>${GA}`) })).status.trackers, 'partial');
  assert.equal((await check({ '/': page('', `<script>gtag('consent', 'default', { analytics_storage: 'denied' })</script>${GA}`) })).status.trackers, 'partial');
  const bundled = await check({ '/': page('', '<script src="/app.js"></script>'), '/app.js': 'load("https://www.google-analytics.com/analytics.js")' });
  assert.equal(bundled.status.trackers, 'partial');
  assert.equal(bundled.vendors[0].how, 'code');
  const data = await check({ '/': page('', `<script>self.__next_f.push([1,"j.src='https://www.googletagmanager.com/gtm.js?id='+i"])</script>`) });
  assert.deepEqual([data.status.trackers, data.vendors[0].name], ['partial', 'Google Analytics'], data.note.trackers);
  const article = await check({ '/': page('<p>Read about https://www.google-analytics.com/analytics.js and <a href="https://mixpanel.com">Mixpanel</a></p>', '<script>self.__next_f.push([1,"see https://mixpanel.com/blog"])</script>') });
  assert.equal(article.status.trackers, 'met', article.note.trackers);
  assert.deepEqual(article.vendors, []);
});

test('a site built in the browser is “could not check”, never “missing”', async () => {
  const r = await check({ '/': '<html><body><div id="root"></div><script src="/main.js"></script></body></html>' });
  assert.equal(r.thin, true);
  for (const id of ['trackers', 'notice', 'preticked', 'rights', 'contact', 'withdraw', 'period', 'board', 'privacy']) assert.equal(r.status[id], 'unsure', id);
});

test('a privacy page that cannot be read is not called missing', async () => {
  for (const bad of [new Error('down'), { status: 500 }, { type: 'application/pdf' }]) {
    const r = await check({ '/': page('<a href="/privacy">Privacy</a>'), '/privacy': bad });
    assert.equal(r.status.privacy, 'partial');
    assert.match(r.results.find((x) => x.id === 'privacy').fix, /Open it yourself/);
    assert.equal(r.status.rights, 'unsure');
    assert.deepEqual(r.unread, ['https://tea.example.org/privacy']);
  }
  const pdf = await check({ '/': page('<a href="/privacy-policy.pdf">Privacy</a>') });
  assert.equal(pdf.status.privacy, 'partial');
  assert.ok(!pdf.opened.some((u) => u.endsWith('.pdf')), 'files are not downloaded');
});

test('a privacy page nobody links to', async () => {
  assert.equal((await check({ '/': page(''), '/privacy-policy': page('<p>How we use personal data.</p>') })).status.privacy, 'partial');
  const same = page('<p>We care about personal data.</p>');
  const r = await check({ '/': same, '/privacy-policy': { url: 'https://tea.example.org/', text: same }, '/privacy': page('<p>Page not found</p>') });
  assert.equal(r.status.privacy, 'gap', 'the home page in disguise does not count');
});

test('a policy behind a page about privacy, and one that has only menus', async () => {
  const deeper = await check({ '/': page('<a href="/privacy-promise">Our privacy promise</a>'), '/privacy-promise': page('<p>We value personal data.</p><a href="/legal/privacy.html">Privacy Policy</a>'), '/legal/privacy.html': GOOD_POLICY });
  assert.deepEqual([deeper.status.privacy, deeper.status.rights, deeper.status.board], ['met', 'met', 'met'], JSON.stringify(deeper.note));
  const menus = await check({ '/': page('<a href="/privacy-policy">Privacy Policy</a>'), '/privacy-policy': page('<nav>Shipping Pricing Careers Support</nav><div id="policy"></div>') });
  assert.deepEqual([menus.status.privacy, menus.status.rights, menus.status.period], ['partial', 'unsure', 'unsure'], JSON.stringify(menus.note));
});

test('another country’s board, settings and lists of allowed addresses do not count', async () => {
  const eu = await check({ '/': page('<a href="/privacy">Privacy</a>'), '/privacy': page('<p>How we use personal data. The European Data Protection Board says so.</p>') });
  assert.equal(eu.status.board, 'gap');
  const data = await check({ '/': page('', `<script>window.__STATE__ = {"csp":"${'x'.repeat(2000)} script-src https://cdn.mxpnl.com https://www.google-analytics.com","cookieConsentConfig":{"status":false}}</script><script type="application/ld+json">{"sameAs":"https://www.hotjar.com"}</script>`) });
  assert.deepEqual([data.status.trackers, data.vendors], ['met', []], data.note.trackers);
  assert.doesNotMatch(data.note.notice, /banner/);
});

test('how long an answer takes', async () => {
  const says = async (words) => (await check({ '/': page('<a href="/privacy">Privacy</a>'), '/privacy': page(`<p>How we use personal data.</p><p>${words}</p>`) })).status.period;
  assert.equal(await says('We will respond to your request within thirty (30) working days.'), 'met');
  assert.equal(await says('Grievances are resolved within 48 hours.'), 'met');
  assert.equal(await says('We reply to every request within 120 days.'), 'gap');
  assert.equal(await says('Refunds reach your bank within 7 days.'), 'gap');
  assert.equal(await says('We aim to acknowledge grievances within forty-eight (48) hours and resolve them within the timeline required by the Act.'), 'gap');
  assert.equal(await says('We acknowledge complaints within 48 hours and resolve them within 30 days.'), 'met');
  assert.equal(await says('We acknowledge and respond to complaints within 15 days.'), 'met');
  assert.equal(await says('We acknowledge complaints within 48 hours and resolve them within 120 days.'), 'gap');
});

test('it stays on the site, opens few pages and keeps no private parts of addresses', async () => {
  const links = Array.from({ length: 300 }, (_, i) => `<a href="/contact/${i}">Contact</a><a href="/privacy/${i}">Privacy</a><a href="/register/${i}?token=secret">Register</a>`).join('');
  const r = await check({ '/': page(`${links}<a href="https://elsewhere.example.net/contact">Contact</a><a href="mailto:a@b.in">Contact</a><a href="javascript:void(0)">Privacy</a>`),
    '/register/0': page('<input name="phone">') });
  assert.ok(r.opened.length <= 12, String(r.opened.length));
  assert.ok(!r.opened.some((u) => u.includes('elsewhere')));
  assert.ok(!JSON.stringify(r).includes('secret') || r.opened.some((u) => u.includes('secret')));
  const { opened, ...kept } = r;
  assert.ok(!JSON.stringify(kept).includes('secret'));
});

test('answers people can act on when a site does not open', async () => {
  const bad = (err) => check({ '/': Object.assign(new Error('x'), err) });
  await assert.rejects(checkWebsite(''), /Enter the address/);
  await assert.rejects(checkWebsite('http://localhost:4100'), /public website/);
  await assert.rejects(checkWebsite('javascript:alert(1)'), /public website/);
  await assert.rejects(bad({ code: 'ENOTFOUND' }), /no website at tea\.example\.org/);
  await assert.rejects(bad({ code: 'NOT_PUBLIC' }), /not a website on the public internet/);
  await assert.rejects(bad({ code: 'CERT_HAS_EXPIRED' }), /security certificate/);
  await assert.rejects(bad({ name: 'AbortError' }), /too long/);
  await assert.rejects(check({ '/': { status: 403 } }), /turned Nyasi away/);
  await assert.rejects(check({ '/': { type: 'application/pdf' } }), /is a file/);
  assert.equal((await check({ '/': page('') }, '  tea.example.org/  ')).url, 'https://tea.example.org/', 'https is added');
});

test('odd and hostile pages are read quickly', () => {
  const time = (html) => { const t = performance.now(); readPage(html, 'https://tea.example.org/'); return performance.now() - t; };
  for (const html of ['<div>'.repeat(600_000), `${'<b>'.repeat(999)}${'<i></i>'.repeat(400_000)}`, '</p>'.repeat(700_000), '<p>'.repeat(900_000), '<'.repeat(3_000_000), '<a '.repeat(1_000_000), `<a ${'x=1 '.repeat(700_000)}>`, '<!--'.repeat(700_000), '&amp'.repeat(700_000), '<script>'.repeat(300_000), ' \n'.repeat(1_000_000), `${'<svg>'.repeat(900)}<p>`]) {
    const ms = time(html);
    assert.ok(ms < 4000, `${html.slice(0, 20)} took ${Math.round(ms)} ms`);
  }
  assert.ok(time('<a href="http://[bad">x</a><form action="http://%"><input name="email"><label for="'.repeat(20_000)) < 4000);
  const p = readPage('<label>Phone<input name="x"></label><script>"</div>"</script><style>a{}</style><p>Hi&nbsp;there &amp; you', 'https://tea.example.org/');
  assert.equal(p.text, 'Phone\nHi there & you');
});

test('long hostile words do not slow the checks down', async () => {
  const t = performance.now();
  await check({ '/': page(`<a href="/privacy">Privacy</a><p>${'request '.repeat(40_000)}</p><p>${'within '.repeat(30_000)}</p>`, `<script>${'https://a'.repeat(20_000)}</script><script>self.__next_f.push(["${'https://'.repeat(20_000)}"])</script>`),
    '/privacy': page(`<p>${'consent you can '.repeat(20_000)}</p><p>${'within in (9'.repeat(20_000)}</p>`) });
  assert.ok(performance.now() - t < 8000, String(performance.now() - t));
});

test('a site that could not be read does not get a clean result', () => {
  const of = (...list) => verdict(list.flatMap(([status, n]) => Array.from({ length: n }, () => ({ status }))));
  assert.equal(of(['unsure', 9], ['met', 1]), 'Nyasi could not check most of this site');
  assert.equal(of(['gap', 1], ['unsure', 9]), '1 thing to fix');
  assert.equal(of(['partial', 2], ['met', 8]), '2 things to look at');
  assert.equal(of(['met', 8], ['unsure', 2]), 'Nothing to fix on these pages');
});

test('an ordinary address for questions counts, if it is on the privacy page', async () => {
  const policy = (line) => page(`<p>This page says how we use your personal data.</p>${line}`);
  const site = (line) => check({ '/': page('<a href="/privacy">Privacy</a><p>Questions about an order? Email sales@tea.example.org</p>'), '/privacy': policy(line) });
  const asked = await site('<p>Questions about this policy? Email support@tea.example.org.</p>');
  assert.equal(asked.status.contact, 'met');
  assert.match(asked.note.contact, /Email support@tea\.example\.org/);
  assert.equal((await site('<h2>Contact us</h2><p>Tea Co, Pune</p><p>hello@tea.example.org</p>')).status.contact, 'met');
  assert.equal((await site('<p>For any concerns, write to [email&#160;protected]</p>')).status.contact, 'met');
  assert.equal((await site('<p>Follow us @tea on social media.</p>')).status.contact, 'gap', 'an address for orders on another page does not count');
});
