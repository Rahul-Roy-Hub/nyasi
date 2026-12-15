import { notFound } from 'next/navigation';
import { Bare } from '@/components/bare';
import { ActionForm, Busy, Submit } from '@/components/client';
import { Field, SHARE } from '@/components/kit';
import { publicSite } from '@/lib/site.js';
import { checkPublicly } from './actions.js';

const title = 'Free website check for the DPDP Act';
const description = 'Type in your website address and see what India’s data protection law asks for that visitors cannot find there. Free, with no account.';
export const metadata = { title, description, openGraph: { title, description, siteName: 'Nyasi', type: 'website', url: '/check', images: [SHARE] }, twitter: { card: 'summary_large_image' } };
// Reading a slow site takes up to half a minute.
export const maxDuration = 60;

export default function CheckPage() {
  if (!publicSite) notFound();
  return (
    <Bare brand wide top={<a href="/" className="rounded-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50">Nyasi</a>} title="Check your website" lead="See what India’s data protection law, the DPDP Act, asks for that visitors cannot find on your site. Free, with no account.">
      <ActionForm action={checkPublicly} className="max-w-2xl items-end sm:grid-cols-[minmax(0,1fr)_max-content] sm:gap-3 print:hidden">
        <Field label="Website address" name="url" inputMode="url" autoComplete="url" placeholder="https://example.com" maxLength={2000} required />
        <Submit>Check my website</Submit>
        <Busy>Reading the site. This can take up to half a minute.</Busy>
      </ActionForm>
      <div className="grid max-w-2xl gap-2 text-muted-foreground print:hidden">
        <p>Nyasi opens your home page and a few linked pages, such as privacy, contact and sign-up. It sends no forms.</p>
        <p>The result is shown only to you and is not saved. To stop misuse, the server counts the checks from each visitor and of each website for an hour.</p>
      </div>
    </Bare>
  );
}
