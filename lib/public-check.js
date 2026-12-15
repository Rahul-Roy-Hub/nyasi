// The website check on the public site. Anyone can use it without an account, so it counts
// checks in memory. Otherwise somebody could make it read one website over and over.

import { Refused } from './consent.js';
import { limiter } from './limit.js';
import { webAddress } from './public-page.js';
import { checkWebsite } from './website.js';

const HOUR = 60 * 60_000;
const AT_ONCE = 5;
// One home or office often has a whole range of IPv6 addresses, so the range counts as one visitor.
const visitor = (ip) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);
const siteOf = (typed) => { try { return webAddress(/^[a-z][a-z0-9+.-]*:/i.test(typed) ? typed : `https://${typed}`).hostname.replace(/^www\./, ''); } catch { return ''; } };

export function publicChecker(check = checkWebsite) {
  const limit = limiter();
  let running = 0;
  return async (input, ip) => {
    const typed = String(input ?? '').trim().slice(0, 2000);
    const site = siteOf(typed);
    limit(`visitor ${visitor(ip)}`, 10, HOUR, 'You have checked 10 websites in the last hour. Try again in an hour.');
    // A mistyped address is turned down before anything is opened, so it does not count for the rest.
    if (site) {
      limit(`site ${site}`, 6, HOUR, `${site} was checked several times in the last hour. Try again in an hour.`);
      limit('everyone', 200, HOUR, 'Many people are using this check right now. Try again in an hour.');
    }
    if (running >= AT_ONCE) throw new Refused('Several checks are running right now. Try again in a minute.', 429);
    running++;
    try { return await check(typed); } finally { running--; }
  };
}
