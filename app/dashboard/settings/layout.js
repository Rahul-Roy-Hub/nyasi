import { SubNav } from '@/components/client';
import { Head } from '@/components/kit';
import { stuck } from '@/lib/mail.js';
import { requireUser } from '@/lib/session.js';

export default async function SettingsLayout({ children }) {
  const { app, org } = await requireUser();
  return (
    <>
      <Head title="Settings" />
      <SubNav label="Settings" items={[
        { href: '/dashboard/settings', text: 'Company', exact: true },
        { href: '/dashboard/settings/keys', text: 'Keys' },
        { href: '/dashboard/settings/outbox', text: 'Outbox', count: await stuck(app, org.id) },
        { href: '/dashboard/settings/activity', text: 'Activity' },
        { href: '/dashboard/settings/login', text: 'Login' },
      ]} />
      {children}
    </>
  );
}
