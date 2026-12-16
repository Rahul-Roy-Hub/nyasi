import { headers } from 'next/headers';
import '@fontsource-variable/anek-latin';
import '@fontsource-variable/noto-sans';
import './globals.css';
import { TooltipProvider } from '@/components/ui/tooltip';
import { addressOf, publicSite } from '@/lib/site.js';

// Every page depends on who is asking and carries a fresh security nonce, so none is
// built ahead of time.
export const dynamic = 'force-dynamic';
export const generateMetadata = async () => ({ title: { default: 'Nyasi', template: '%s · Nyasi' }, description: 'Data map, consent, data requests, breach reports and a readiness report for the DPDP Act, 2023.', robots: { index: publicSite, follow: publicSite }, metadataBase: addressOf(process.env, (await headers()).get('host')) });
export const viewport = { colorScheme: 'light dark', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }) {
  // Browser extensions add attributes to <html>, which is not worth a warning.
  return <html lang="en" suppressHydrationWarning><body><TooltipProvider delay={150}>{children}</TooltipProvider></body></html>;
}
