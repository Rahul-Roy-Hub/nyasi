// Reads one page from the public internet. The address comes from a person, so it could point
// back into our own network, where other programs trust whoever can reach them. Every address
// is checked at the moment of connecting, so a name cannot change its answer in between.

import { lookup } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

const closed = new BlockList();
for (const [net, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) closed.addSubnet(net, bits, 'ipv4');
// Public IPv6 addresses all start with 2 or 3. These parts of that range are set aside, or carry an IPv4 address inside.
const open6 = new BlockList();
open6.addSubnet('2000::', 3, 'ipv6');
for (const [net, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) closed.addSubnet(net, bits, 'ipv6');

export const isPublic = (ip) => (isIP(ip) === 4 ? !closed.check(ip, 'ipv4') : isIP(ip) === 6 && open6.check(ip, 'ipv6') && !closed.check(ip, 'ipv6'));

const fail = (code, message = code) => Object.assign(new Error(message), { code });

const publicOnly = (host, options, done) => lookup(host, { ...options, all: true }, (err, found) => {
  if (err) return done(err);
  if (!found.length || found.some((a) => !isPublic(a.address))) return done(fail('NOT_PUBLIC'));
  return options.all ? done(null, found) : done(null, found[0].address, found[0].family);
});

/** Throws NOT_PUBLIC for anything that is not an ordinary web address. */
export function webAddress(value, base) {
  const url = new URL(value, base);
  const host = url.hostname.replace(/\.$/, '');
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port || isIP(host.replace(/^\[|\]$/g, '')) || !/\.[a-z][a-z0-9-]*$/i.test(host)
    || /\.(?:local|localhost|internal|intranet|lan|home|corp|test|invalid|example|arpa|onion)$/i.test(host)) throw fail('NOT_PUBLIC');
  url.hash = '';
  return url;
}

const UNPACK = { gzip: createGunzip, 'x-gzip': createGunzip, br: createBrotliDecompress, deflate: createInflate };

function once(url, { signal, maxBytes, accept, connect }) {
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).request(url, {
      agent: false, lookup: publicOnly, signal, timeout: 10_000,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; NyasiWebsiteCheck/1.0)', accept, 'accept-language': 'en-IN,en;q=0.9', 'accept-encoding': 'gzip, br, deflate' },
      ...connect,
    }, (res) => {
      const next = [301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location;
      if (next) { res.destroy(); resolve({ next }); return; }
      const unpack = UNPACK[res.headers['content-encoding']?.toLowerCase()]?.();
      const body = unpack ? res.pipe(unpack) : res;
      const chunks = [];
      let size = 0;
      const finish = () => {
        const bytes = Buffer.concat(chunks).subarray(0, maxBytes);
        const named = /charset=["']?([\w-]+)/i.exec(res.headers['content-type'] || '') || /<meta[^>]{0,200}charset=["']?([\w-]+)/i.exec(bytes.subarray(0, 2048).toString('latin1'));
        let decode;
        try { decode = new TextDecoder(named?.[1] || 'utf-8'); } catch { decode = new TextDecoder(); }
        resolve({ status: res.statusCode, type: (res.headers['content-type'] || '').split(';')[0].trim().toLowerCase(), text: decode.decode(bytes) });
      };
      // Counted after unpacking, because a small download can unpack into a huge one.
      body.on('data', (chunk) => { chunks.push(chunk); size += chunk.length; if (size >= maxBytes) { finish(); request.destroy(); unpack?.destroy(); } });
      body.on('end', finish);
      body.on('error', reject);
      res.on('error', reject);
      res.on('aborted', () => reject(fail('ECONNRESET')));
    });
    request.on('timeout', () => request.destroy(fail('ETIMEDOUT')));
    request.on('error', reject);
    request.end();
  });
}

/** Follows redirects, checking each new address like the first. Returns { url, status, type, text }.
    `connect` is for the tests, which have no public website to read. */
export async function readPublic(address, { signal, maxBytes = 3_000_000, accept = 'text/html,application/xhtml+xml', connect } = {}) {
  let url = webAddress(address);
  for (let hops = 0; hops < 6; hops++) {
    const answer = await once(url, { signal, maxBytes, accept, connect });
    if (!answer.next) return { url: url.href, ...answer };
    url = webAddress(answer.next, url);
  }
  throw fail('TOO_MANY_REDIRECTS');
}
