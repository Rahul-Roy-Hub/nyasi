// The smallest server that can use the kit: one page, one tracker, and one route that
// signs the user's ID. Your own server needs only the signing part.

import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';

const read = (name) => readFileSync(new URL(name, import.meta.url), 'utf8');

export function startShop({ port, kit, publicKey, identitySecret, requestPage }) {
  const page = read('index.html').replaceAll('{{kit}}', kit).replaceAll('{{key}}', publicKey).replaceAll('{{requests}}', requestPage);
  const files = {
    '/': ['text/html', page],
    '/tracker.js': ['text/javascript', "document.getElementById('tracker').textContent = 'Analytics is running';"],
    // A real shop takes the user from its own login session, never from the request.
    '/me': ['application/json', JSON.stringify({ user: 'cust_1042', sig: createHmac('sha256', identitySecret).update('cust_1042').digest('hex') })],
  };
  const server = createServer((req, res) => {
    const [type, body] = files[req.url.split('?')[0]] || [];
    res.writeHead(body ? 200 : 404, { 'content-type': `${type || 'text/plain'}; charset=utf-8`, 'cache-control': 'no-store' });
    res.end(body || 'Not found');
  });
  return new Promise((resolve) => { server.listen(port, '127.0.0.1', () => resolve(server)); });
}
