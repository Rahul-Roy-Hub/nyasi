import '@fontsource-variable/anek-latin';
import '@fontsource-variable/noto-sans';
import './globals.css';
import { TooltipProvider } from '@/components/ui/tooltip';
import { publicSite } from '@/lib/site.js';

const { BASE_URL, VERCEL_PROJECT_PRODUCTION_URL: onVercel } = process.env;

// Every page depends on who is asking and carries a fresh security nonce, so none is
// built ahead of time.
export const dynamic = 'force-dynamic';
export const metadata = { title: { default: 'Nyasi', template: '%s · Nyasi' }, description: 'Data map, consent, data requests, breach reports and a readiness report for the DPDP Act, 2023.', robots: { index: publicSite, follow: publicSite }, metadataBase: new URL(BASE_URL || (onVercel ? `https://${onVercel}` : 'http://localhost:4100')) };
export const viewport = { colorScheme: 'light dark', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  // Browser extensions add attributes to <html>, which is not worth a warning.
  return <html lang="en" suppressHydrationWarning><body><TooltipProvider delay={150}>{children}</TooltipProvider></body></html>;
}
