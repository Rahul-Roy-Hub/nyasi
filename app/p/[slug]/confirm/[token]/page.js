import { notFound } from 'next/navigation';
import { Bare } from '@/components/bare';
import { ActionForm, Submit } from '@/components/client';
import { Id } from '@/components/kit';
import { getApp } from '@/lib/app.js';
import { byConfirmToken, typeOf } from '@/lib/requests.js';
import { day } from '@/lib/util.js';
import { confirmIt } from '../../actions.js';

export const metadata = { title: { absolute: 'Confirm your request' } };

// Opening the link only shows a button. Mail scanners open links too, and they must not
// be able to confirm a request for someone.
export default async function ConfirmPage({ params }) {
  const { slug, token } = await params;
  const { db } = getApp();
  const org = await db.get('select * from nyasi.orgs where slug = ?', slug);
  const r = org && await byConfirmToken(db, org, token);
  if (!r) notFound();
  if (r.status !== 'unverified') return <Bare top={org.name} title="Thank you, your request is confirmed" lead={<>{r.closed_at ? `We replied by email on ${day(r.closed_at)}.` : `We will reply by email before ${day(r.due_at)}.`} Your reference is <span className="whitespace-nowrap">{r.ref}</span>.</>} />;
  return (
    <Bare top={org.name} title="Is this request yours?" lead={`Someone asked ${org.name}: “${typeOf(r.type).label}”. Reference ${r.ref}.`}>
      <ActionForm action={confirmIt}><Id name="slug" value={slug} /><Id name="token" value={token} /><Submit className="h-10">Yes, this is my request</Submit></ActionForm>
      <p className="text-muted-foreground">If it was not you, close this page. Nothing will happen.</p>
    </Bare>
  );
}
