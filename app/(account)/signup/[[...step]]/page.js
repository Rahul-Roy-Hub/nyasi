import { SignUp } from '@clerk/nextjs';
import { notFound } from 'next/navigation';
import { LoginPage } from '@/components/clerk';
import { getApp } from '@/lib/app.js';

export const metadata = { title: 'Create an account' };

export default function Page() {
  if (!getApp().allowSignup) notFound();
  return <LoginPage><SignUp path="/signup" /></LoginPage>;
}
