import { SignIn } from '@clerk/nextjs';
import { redirect } from 'next/navigation';
import { LoginPage } from '@/components/clerk';
import { getApp } from '@/lib/app.js';
import { signedIn } from '@/lib/session.js';

export const metadata = { title: 'Log in' };

export default async function Page() {
  if (await signedIn()) redirect('/dashboard');
  return <LoginPage><SignIn path="/login" appearance={getApp().allowSignup ? undefined : { elements: { footerAction: { display: 'none' } } }} /></LoginPage>;
}
