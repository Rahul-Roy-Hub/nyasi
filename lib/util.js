// Keys and tokens. The date helpers live in dates.js and are passed on here.

import { createHash, createHmac, createPrivateKey, createPublicKey, hkdfSync, randomBytes, sign, timingSafeEqual, verify } from 'node:crypto';

// ---------------------------------------------------------------- Keys
export const sha256 = (v) => createHash('sha256').update(v).digest('hex');
export const newId = (prefix) => `${prefix}_${randomBytes(12).toString('base64url')}`;
export const newToken = () => randomBytes(24).toString('base64url');
export const sameText = (a, b) => {
  const x = createHash('sha256').update(String(a)).digest();
  const y = createHash('sha256').update(String(b)).digest();
  return timingSafeEqual(x, y);
};

/** Per-workspace keys, all derived from the one master key so none sit in the database. */
export function orgKeys(masterKey, orgId, round = 1) {
  const derive = (use, n) => Buffer.from(hkdfSync('sha256', masterKey, orgId, use, n));
  // PKCS#8 wrapper for a raw 32-byte Ed25519 seed.
  const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), derive('consent-log', 32)]);
  const privateKey = createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
  return {
    identitySecret: `ids_${derive(`identity-${round}`, 32).toString('base64url')}`,
    privateKey,
    publicKey: createPublicKey(privateKey).export({ type: 'spki', format: 'pem' }),
  };
}
export const signUser = (secret, user) => createHmac('sha256', secret).update(String(user)).digest('hex');
export const signHash = (privateKey, hash) => sign(null, Buffer.from(hash), privateKey).toString('base64url');
export const checkHash = (publicKey, hash, signature) => verify(null, Buffer.from(hash), publicKey, Buffer.from(signature, 'base64url'));

export * from './dates.js';
