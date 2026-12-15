import { FULL_ONLY, publicSite } from './lib/site.js';

/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  agentRules: false,
  // Both load files of their own, so they stay outside the bundle.
  serverExternalPackages: ['pg', '@electric-sql/pglite'],
  devIndicators: { position: 'bottom-right' },
  // Clerk: no usage reports, and no throwaway app when the keys are missing.
  env: { NEXT_PUBLIC_CLERK_TELEMETRY_DISABLED: '1', NEXT_PUBLIC_CLERK_KEYLESS_DISABLED: '1' },
  experimental: {
    // Scan files can be a few megabytes for a large codebase.
    serverActions: { bodySizeLimit: '10mb' },
    agentUpgrade: false,
  },
  async redirects() {
    return publicSite ? [{ source: `/:page(${FULL_ONLY.join('|')})/:rest*`, destination: '/', permanent: false }] : [];
  },
  async headers() {
    return [
      // The SDK is loaded by other websites.
      { source: '/sdk/:file*', headers: [{ key: 'Access-Control-Allow-Origin', value: '*' }, { key: 'Cross-Origin-Resource-Policy', value: 'cross-origin' }, { key: 'Cache-Control', value: 'public, max-age=300' }] },
      { source: '/:path*', headers: [{ key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'same-origin' }] },
    ];
  },
};
