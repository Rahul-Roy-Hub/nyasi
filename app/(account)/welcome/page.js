import { redirect } from 'next/navigation';
import { Bare } from '@/components/bare';
import { ActionForm, Submit } from '@/components/client';
import { Field } from '@/components/kit';
import { LogOut } from '@/components/log-out';
import { joinCompany } from '@/lib/accounts.js';
import { getApp } from '@/lib/app.js';
import { requirePerson } from '@/lib/session.js';
import { startCompany } from '../../account.js';

export const metadata = { title: 'Your company' };

export default async function WelcomePage() {
  const app = getApp();
  const person = await requirePerson();
  if (await joinCompany(app, person)) redirect('/dashboard');
  const leave = <p className="text-muted-foreground">Logged in as {person.email}. <LogOut className="link">Log out</LogOut></p>;
  if (!app.allowSignup) return <Bare top="Nyasi" brand title="No company yet" lead="New accounts are switched off on this server. Ask the person who runs it to switch them on.">{leave}</Bare>;
  return (
    <Bare top="Nyasi" brand title="Name your company" lead="You become the privacy contact to begin with. You can change that in Settings.">
      <ActionForm action={startCompany}>
        <Field label="Company" name="company" autoComplete="organization" maxLength={120} required />
        <Field label="Your name" name="name" autoComplete="name" maxLength={120} defaultValue={person.name} required />
        <Submit className="w-full">Open the dashboard</Submit>
      </ActionForm>
      {leave}
    </Bare>
  );
}
