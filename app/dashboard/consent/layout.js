import { SubNav } from '@/components/client';
import { Head } from '@/components/kit';

export default function ConsentLayout({ children }) {
  return (
    <>
      <Head title="Consent" lead="What you tell people, what they agree to, and the proof." />
      <SubNav label="Consent" items={[
        { href: '/dashboard/consent', text: 'Purposes', exact: true, also: ['/dashboard/consent/purpose'] },
        { href: '/dashboard/consent/languages', text: 'Languages' },
        { href: '/dashboard/consent/install', text: 'Install' },
        { href: '/dashboard/consent/log', text: 'Consent log' },
      ]} />
      {children}
    </>
  );
}
