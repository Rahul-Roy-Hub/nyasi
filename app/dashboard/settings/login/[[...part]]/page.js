import { UserProfile } from '@clerk/nextjs';

export const metadata = { title: 'Login' };

export default function LoginSettingsPage() {
  return <UserProfile path="/dashboard/settings/login" appearance={{ elements: { rootBox: 'w-full', cardBox: 'w-full max-w-none' } }} />;
}
