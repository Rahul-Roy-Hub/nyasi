import { Refused } from './consent.js';

/** Counts per key in a fixed window. In memory, so it resets on restart. */
export function limiter() {
  const hits = new Map();
  return (key, max, windowMs, message = 'Too many attempts. Wait a few minutes and try again.') => {
    const time = Date.now();
    if (hits.size > 50_000) for (const [k, v] of hits) if (v.until < time) hits.delete(k);
    const h = hits.get(key);
    if (!h || h.until < time) { hits.set(key, { n: 1, until: time + windowMs }); return; }
    if (++h.n > max) throw new Refused(message, 429);
  };
}
